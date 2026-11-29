CREATE TABLE public.day_closures (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Tashkent')::date,
 closed_by uuid NOT NULL,
 closed_at timestamptz NOT NULL DEFAULT now(),
 expected_cash numeric NOT NULL DEFAULT 0,
 expected_card numeric NOT NULL DEFAULT 0,
 actual_cash numeric NOT NULL DEFAULT 0,
 actual_card numeric NOT NULL DEFAULT 0
);
GRANT SELECT ON public.day_closures TO authenticated;
GRANT ALL ON public.day_closures TO service_role;
ALTER TABLE public.day_closures ENABLE ROW LEVEL SECURITY;
CREATE POLICY day_closures_read ON public.day_closures FOR SELECT TO authenticated USING (public.is_mgr());

CREATE TABLE public.branch_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 closure_id uuid NOT NULL REFERENCES public.day_closures(id),
 shift_id uuid NOT NULL UNIQUE REFERENCES public.cash_shifts(id),
 branch_id uuid NOT NULL REFERENCES public.branches(id),
 expected_cash numeric NOT NULL,
 expected_card numeric NOT NULL,
 actual_cash numeric NOT NULL CHECK (actual_cash >= 0 AND actual_cash NOT IN ('NaN'::numeric, 'Infinity'::numeric)),
 actual_card numeric NOT NULL CHECK (actual_card >= 0 AND actual_card NOT IN ('NaN'::numeric, 'Infinity'::numeric)),
 difference numeric GENERATED ALWAYS AS (actual_cash + actual_card - expected_cash - expected_card) STORED
);
GRANT SELECT ON public.branch_receipts TO authenticated;
GRANT ALL ON public.branch_receipts TO service_role;
ALTER TABLE public.branch_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_receipts_read ON public.branch_receipts FOR SELECT TO authenticated USING (public.is_mgr());
CREATE INDEX branch_receipts_closure_idx ON public.branch_receipts(closure_id);
CREATE INDEX day_closures_date_idx ON public.day_closures(date DESC);
ALTER TABLE public.cash_docs ADD COLUMN payment text NOT NULL DEFAULT 'cash';
ALTER TABLE public.cash_docs ADD COLUMN receipt_id uuid REFERENCES public.branch_receipts(id);
CREATE UNIQUE INDEX cash_docs_receipt_payment_idx ON public.cash_docs(receipt_id,payment) WHERE receipt_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.settle_branch_shifts(_items jsonb, _date date)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE cid uuid; it jsonb; s public.cash_shifts; ac numeric; ar numeric; ec numeric; er numeric;
BEGIN
 IF NOT public.is_mgr() THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
 IF _date IS NULL OR _date > (now() AT TIME ZONE 'Asia/Tashkent')::date THEN RAISE EXCEPTION 'Sana noto''g''ri'; END IF;
 IF jsonb_typeof(_items) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Filial hisobotlarini tanlang'; END IF;
 IF jsonb_array_length(_items)=0 THEN RAISE EXCEPTION 'Filial hisobotlarini tanlang'; END IF;
 IF (SELECT count(DISTINCT x->>'shift_id') FROM jsonb_array_elements(_items) x) <> jsonb_array_length(_items) THEN RAISE EXCEPTION 'Smena takrorlangan'; END IF;
 INSERT INTO public.day_closures(date,closed_by) VALUES (_date,auth.uid()) RETURNING id INTO cid;
 FOR it IN SELECT x FROM jsonb_array_elements(_items) x ORDER BY x->>'shift_id' LOOP
  ac := (it->>'actual_cash')::numeric; ar := (it->>'actual_card')::numeric;
  IF ac IS NULL OR ar IS NULL OR ac < 0 OR ar < 0 OR ac IN ('NaN'::numeric,'Infinity'::numeric) OR ar IN ('NaN'::numeric,'Infinity'::numeric) THEN RAISE EXCEPTION 'Haqiqiy naqd va karta summalarini kiriting'; END IF;
  SELECT * INTO s FROM public.cash_shifts WHERE id=(it->>'shift_id')::uuid FOR UPDATE;
  IF s.id IS NULL OR s.status <> 'closed' OR EXISTS (SELECT 1 FROM public.branches WHERE id=s.branch_id AND is_central) THEN RAISE EXCEPTION 'Filial kassasi hali yopilmagan'; END IF;
  IF _date < (s.closed_at AT TIME ZONE 'Asia/Tashkent')::date THEN RAISE EXCEPTION 'Qabul sanasi filial yopilgan sanadan oldin bo''lmaydi'; END IF;
  IF EXISTS(SELECT 1 FROM public.branch_receipts WHERE shift_id=s.id) THEN RAISE EXCEPTION 'Bu smena puli allaqachon qabul qilingan'; END IF;
  ec := s.opening_cash + s.cash_sales - s.cash_out; er := s.card_sales;
  INSERT INTO public.branch_receipts(closure_id,shift_id,branch_id,expected_cash,expected_card,actual_cash,actual_card)
    VALUES(cid,s.id,s.branch_id,ec,er,ac,ar);
  IF ac>0 THEN
   INSERT INTO public.cash_docs(kind,category,currency,amount,date,created_by,payment,receipt_id,note)
    SELECT 'in','filial tushumi','UZS',ac,_date,auth.uid(),'cash',id,'Filialdan qabul — naqd' FROM public.branch_receipts WHERE shift_id=s.id;
  END IF;
  IF ar>0 THEN
   INSERT INTO public.cash_docs(kind,category,currency,amount,date,created_by,payment,receipt_id,note)
    SELECT 'in','filial tushumi','UZS',ar,_date,auth.uid(),'card',id,'Filialdan qabul — karta' FROM public.branch_receipts WHERE shift_id=s.id;
  END IF;
 END LOOP;
 UPDATE public.day_closures SET
  expected_cash=(SELECT sum(expected_cash) FROM public.branch_receipts WHERE closure_id=cid),
  expected_card=(SELECT sum(expected_card) FROM public.branch_receipts WHERE closure_id=cid),
  actual_cash=(SELECT sum(actual_cash) FROM public.branch_receipts WHERE closure_id=cid),
  actual_card=(SELECT sum(actual_card) FROM public.branch_receipts WHERE closure_id=cid)
 WHERE id=cid;
 RETURN cid;
END $fn$;
REVOKE ALL ON FUNCTION public.settle_branch_shifts(jsonb,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.settle_branch_shifts(jsonb,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.deposit_balance()
RETURNS TABLE(uzs numeric, usd numeric, cash_uzs numeric, card_uzs numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
 SELECT
 coalesce(sum(CASE WHEN d.currency='UZS' THEN d.amount * CASE WHEN d.kind='in' THEN 1 ELSE -1 END ELSE 0 END),0),
 coalesce(sum(CASE WHEN d.currency='USD' THEN d.amount * CASE WHEN d.kind='in' THEN 1 ELSE -1 END ELSE 0 END),0),
 coalesce(sum(CASE WHEN d.currency='UZS' AND d.payment='cash' THEN d.amount * CASE WHEN d.kind='in' THEN 1 ELSE -1 END ELSE 0 END),0),
 coalesce(sum(CASE WHEN d.currency='UZS' AND d.payment='card' THEN d.amount * CASE WHEN d.kind='in' THEN 1 ELSE -1 END ELSE 0 END),0)
 FROM public.cash_docs d LEFT JOIN public.branches b ON b.id=d.branch_id
 WHERE (d.branch_id IS NULL OR b.is_central) AND (public.is_mgr() OR public.my_role()='accountant')
 HAVING public.is_mgr() OR public.my_role()='accountant'
$fn$;
REVOKE ALL ON FUNCTION public.deposit_balance() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.deposit_balance() TO authenticated;
COMMENT ON TABLE public.day_closures IS 'Owner/SEO receipt of closed branch shifts; internal transfer, never new investment or additional sales revenue.';
COMMENT ON COLUMN public.cash_docs.receipt_id IS 'Internal branch-to-central receipt: include in central deposit, exclude from company-wide sales-plus-docs cash flow to avoid double counting.';