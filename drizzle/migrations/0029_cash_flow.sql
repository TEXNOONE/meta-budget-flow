-- Cash flow as a payments journal: numbers, counterparty, transfers and exchange, planned payments, change log, safe edits.
ALTER TABLE public.cash_docs ADD COLUMN number bigint, ADD COLUMN party text, ADD COLUMN for_branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  ADD COLUMN transfer_id uuid, ADD COLUMN investment_id uuid REFERENCES public.investments(id) ON DELETE CASCADE;
UPDATE public.cash_docs d SET number=x.n FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) n FROM public.cash_docs) x WHERE x.id=d.id;
CREATE SEQUENCE public.cash_docs_number_seq OWNED BY public.cash_docs.number;
SELECT setval('public.cash_docs_number_seq', (SELECT coalesce(max(number),0)+1 FROM public.cash_docs), false);
ALTER TABLE public.cash_docs ALTER COLUMN number SET DEFAULT nextval('public.cash_docs_number_seq'), ALTER COLUMN number SET NOT NULL;
CREATE UNIQUE INDEX cash_docs_number_key ON public.cash_docs(number);
GRANT USAGE ON SEQUENCE public.cash_docs_number_seq TO authenticated, service_role;
ALTER TABLE public.cash_docs ADD CONSTRAINT cash_docs_payment_check CHECK (payment IN ('cash','card'));
CREATE INDEX cash_docs_transfer_idx ON public.cash_docs(transfer_id) WHERE transfer_id IS NOT NULL;
COMMENT ON COLUMN public.cash_docs.branch_id IS 'Whose till the money moved in. NULL = central deposit.';
COMMENT ON COLUMN public.cash_docs.for_branch_id IS 'Which place a central payment was made for (rent, utilities). Does not touch that branch''s till.';

-- Money invested and its cash document now live and die together. Both rows were made in one transaction, so created_at matches exactly.
UPDATE public.cash_docs d SET investment_id=i.id FROM public.investments i
  WHERE d.category='investitsiya' AND d.currency='USD' AND d.created_at=i.created_at AND d.amount=i.amount_usd AND d.kind=CASE WHEN i.kind='in' THEN 'in' ELSE 'out' END;
CREATE OR REPLACE FUNCTION public.investment_cash() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.cash_docs(kind,category,currency,amount,date,note,investment_id) VALUES (CASE WHEN NEW.kind='in' THEN 'in' ELSE 'out' END,'investitsiya','USD',NEW.amount_usd,NEW.date,NEW.note,NEW.id);
  RETURN NEW;
END $$;

CREATE TABLE public.cash_docs_log (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, number bigint NOT NULL, action text NOT NULL CHECK (action IN ('update','delete')), old jsonb NOT NULL, new jsonb, by_user uuid DEFAULT auth.uid(), at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.cash_docs_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cash_docs_log FROM anon, authenticated;
GRANT SELECT ON public.cash_docs_log TO authenticated;
GRANT ALL ON public.cash_docs_log TO service_role;
CREATE POLICY r ON public.cash_docs_log FOR SELECT TO authenticated USING (public.is_mgr());

CREATE FUNCTION public.cash_doc_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.receipt_id IS NOT NULL THEN RAISE EXCEPTION 'Bu pul filial kun yakunidan kelgan, o''chirilmaydi'; END IF;
    IF OLD.investment_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.investments WHERE id=OLD.investment_id) THEN RAISE EXCEPTION 'Sarmoyani "Investitsiya" bo''limidan o''chiring'; END IF;
    RETURN OLD;
  END IF;
  IF (NEW.kind,NEW.currency,NEW.amount,NEW.date,NEW.payment,NEW.branch_id,NEW.category) IS DISTINCT FROM (OLD.kind,OLD.currency,OLD.amount,OLD.date,OLD.payment,OLD.branch_id,OLD.category)
    AND (OLD.receipt_id IS NOT NULL OR OLD.investment_id IS NOT NULL OR OLD.transfer_id IS NOT NULL OR OLD.purchase_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Bu hujjat boshqa hujjatga bog''langan, summasi va sanasi o''zgartirilmaydi';
  END IF;
  RETURN NEW;
END $fn$;
CREATE TRIGGER cash_docs_guard BEFORE UPDATE OR DELETE ON public.cash_docs FOR EACH ROW EXECUTE FUNCTION public.cash_doc_guard();

CREATE FUNCTION public.cash_doc_log() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF TG_OP='DELETE' THEN
    INSERT INTO public.cash_docs_log(number,action,old) VALUES (OLD.number,'delete',to_jsonb(OLD));
    IF OLD.transfer_id IS NOT NULL THEN DELETE FROM public.cash_docs WHERE transfer_id=OLD.transfer_id; END IF; -- the other half
    UPDATE public.cash_plans SET done_at=NULL, doc_id=NULL WHERE doc_id=OLD.id AND repeat='none';
  ELSIF to_jsonb(OLD) IS DISTINCT FROM to_jsonb(NEW) THEN
    INSERT INTO public.cash_docs_log(number,action,old,new) VALUES (OLD.number,'update',to_jsonb(OLD),to_jsonb(NEW));
  END IF;
  RETURN NULL;
END $fn$;

-- Planned payments: they touch no balance until paid.
CREATE TABLE public.cash_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL DEFAULT 'out' CHECK (kind IN ('in','out')), category text NOT NULL, currency text NOT NULL CHECK (currency IN ('USD','UZS')),
  payment text NOT NULL DEFAULT 'cash' CHECK (payment IN ('cash','card')), amount numeric NOT NULL CHECK (amount>0), due_date date NOT NULL, repeat text NOT NULL DEFAULT 'none' CHECK (repeat IN ('none','month')),
  day int NOT NULL DEFAULT 1, party text, supplier_id uuid REFERENCES public.suppliers(id) ON DELETE CASCADE, employee_id uuid REFERENCES public.employees(id) ON DELETE CASCADE, for_branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  note text, created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), done_at timestamptz, doc_id uuid);
ALTER TABLE public.cash_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cash_plans FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cash_plans TO authenticated;
GRANT ALL ON public.cash_plans TO service_role;
CREATE POLICY a ON public.cash_plans FOR ALL TO authenticated USING (public.has_erp(ARRAY['accountant']::public.erp_role[])) WITH CHECK (public.has_erp(ARRAY['accountant']::public.erp_role[]));
CREATE TRIGGER cash_docs_log AFTER UPDATE OR DELETE ON public.cash_docs FOR EACH ROW EXECUTE FUNCTION public.cash_doc_log();

-- Pay (or receive) a planned payment. A monthly one moves on to the next month, keeping its day.
CREATE FUNCTION public.pay_plan(_id uuid, _amount numeric, _date date) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE p public.cash_plans; did uuid; nx date;
BEGIN
  IF NOT public.has_erp(ARRAY['accountant']::public.erp_role[]) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  SELECT * INTO p FROM public.cash_plans WHERE id=_id FOR UPDATE;
  IF p.id IS NULL OR p.done_at IS NOT NULL THEN RAISE EXCEPTION 'Bu to''lov allaqachon bajarilgan'; END IF;
  IF _amount IS NULL OR _amount<=0 OR _amount IN ('NaN'::numeric,'Infinity'::numeric) THEN RAISE EXCEPTION 'Summani kiriting'; END IF;
  IF _date IS NULL OR _date > (now() AT TIME ZONE 'Asia/Tashkent')::date THEN RAISE EXCEPTION 'Sana kelajakda bo''lmaydi'; END IF;
  INSERT INTO public.cash_docs(kind,category,currency,payment,amount,date,party,supplier_id,employee_id,for_branch_id,note,created_by)
    VALUES (p.kind,p.category,p.currency,p.payment,_amount,_date,p.party,p.supplier_id,p.employee_id,p.for_branch_id,p.note,auth.uid()) RETURNING id INTO did;
  IF p.repeat='month' THEN
    nx := (date_trunc('month',p.due_date) + interval '1 month')::date;
    nx := nx + least(p.day, extract(day FROM (nx + interval '1 month' - interval '1 day'))::int) - 1;
    UPDATE public.cash_plans SET due_date=nx, doc_id=did WHERE id=_id;
  ELSE
    UPDATE public.cash_plans SET done_at=now(), doc_id=did WHERE id=_id;
  END IF;
  RETURN did;
END $fn$;

-- Move money inside the central deposit: cash <-> card, or exchange so'm <-> dollar. Accounts: cash, card, usd.
CREATE FUNCTION public.transfer_money(_from text, _to text, _out numeric, _in numeric, _date date, _note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE t uuid := gen_random_uuid(); did uuid; have numeric;
BEGIN
  IF NOT public.has_erp(ARRAY['accountant']::public.erp_role[]) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF _from IS NULL OR _to IS NULL OR _from NOT IN ('cash','card','usd') OR _to NOT IN ('cash','card','usd') OR _from=_to THEN RAISE EXCEPTION 'Ikki xil hisobni tanlang'; END IF;
  IF _out IS NULL OR _in IS NULL OR _out<=0 OR _in<=0 OR _out IN ('NaN'::numeric,'Infinity'::numeric) OR _in IN ('NaN'::numeric,'Infinity'::numeric) THEN RAISE EXCEPTION 'Summani kiriting'; END IF;
  IF _from<>'usd' AND _to<>'usd' AND _out<>_in THEN RAISE EXCEPTION 'So''mdan so''mga summa bir xil bo''lsin'; END IF;
  IF _date IS NULL OR _date > (now() AT TIME ZONE 'Asia/Tashkent')::date THEN RAISE EXCEPTION 'Sana kelajakda bo''lmaydi'; END IF;
  SELECT CASE _from WHEN 'cash' THEN cash_uzs WHEN 'card' THEN card_uzs ELSE usd END INTO have FROM public.deposit_balance();
  IF coalesce(have,0) < _out THEN RAISE EXCEPTION 'Hisobda pul yetarli emas: % bor', trim_scale(round(coalesce(have,0),2)); END IF;
  INSERT INTO public.cash_docs(kind,category,currency,payment,amount,date,note,transfer_id,created_by)
    VALUES ('out','ko''chirish',CASE WHEN _from='usd' THEN 'USD' ELSE 'UZS' END,CASE WHEN _from='card' THEN 'card' ELSE 'cash' END,_out,_date,nullif(trim(_note),''),t,auth.uid()) RETURNING id INTO did;
  INSERT INTO public.cash_docs(kind,category,currency,payment,amount,date,note,transfer_id,created_by)
    VALUES ('in','ko''chirish',CASE WHEN _to='usd' THEN 'USD' ELSE 'UZS' END,CASE WHEN _to='card' THEN 'card' ELSE 'cash' END,_in,_date,nullif(trim(_note),''),t,auth.uid());
  RETURN did;
END $fn$;
REVOKE ALL ON FUNCTION public.pay_plan(uuid,numeric,date), public.transfer_money(text,text,numeric,numeric,date,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pay_plan(uuid,numeric,date), public.transfer_money(text,text,numeric,numeric,date,text) TO authenticated;
