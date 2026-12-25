-- Purchases as in a trade system: order (draft) -> received (posted) -> cancelled, with number, linked payments and safe cancel.
ALTER TABLE public.purchases DROP CONSTRAINT purchases_status_check;
ALTER TABLE public.purchases ADD CONSTRAINT purchases_status_check CHECK (status IN ('draft','posted','cancelled'));
ALTER TABLE public.purchases ADD COLUMN number bigint, ADD COLUMN expected_date date, ADD COLUMN posted_at timestamptz, ADD COLUMN posted_by uuid;
UPDATE public.purchases p SET number = x.n FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) n FROM public.purchases) x WHERE x.id = p.id;
UPDATE public.purchases SET posted_at = created_at, posted_by = created_by WHERE status = 'posted';
CREATE SEQUENCE public.purchases_number_seq OWNED BY public.purchases.number;
SELECT setval('public.purchases_number_seq', (SELECT coalesce(max(number),0) + 1 FROM public.purchases), false);
ALTER TABLE public.purchases ALTER COLUMN number SET DEFAULT nextval('public.purchases_number_seq'), ALTER COLUMN number SET NOT NULL;
CREATE UNIQUE INDEX purchases_number_key ON public.purchases(number);
GRANT USAGE ON SEQUENCE public.purchases_number_seq TO authenticated, service_role;

ALTER TABLE public.cash_docs ADD COLUMN purchase_id uuid REFERENCES public.purchases(id) ON DELETE SET NULL;
CREATE INDEX cash_docs_purchase_idx ON public.cash_docs(purchase_id) WHERE purchase_id IS NOT NULL;
COMMENT ON COLUMN public.cash_docs.purchase_id IS 'Purchase this money belongs to. supplier_id NULL = the payment made on receipt (already in purchases.paid); supplier_id set = later payment/refund.';

-- Receive goods: stock, average cost, payment. All or nothing.
CREATE OR REPLACE FUNCTION public.receive_purchase(_id uuid, _date date, _paid numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE p public.purchases; it record; c uuid; old_q numeric; old_c numeric; unit_usd numeric; tot numeric := 0; n int := 0; pd numeric;
BEGIN
  IF NOT public.is_mgr() THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  SELECT * INTO p FROM public.purchases WHERE id=_id FOR UPDATE;
  IF p.id IS NULL OR p.status<>'draft' THEN RAISE EXCEPTION 'Hujjat topilmadi yoki allaqachon tasdiqlangan'; END IF;
  IF p.supplier_id IS NULL THEN RAISE EXCEPTION 'Ta''minotchini tanlang'; END IF;
  IF p.rate IS NULL OR p.rate<=0 THEN RAISE EXCEPTION 'Kurs noldan katta bo''lsin'; END IF;
  IF _date IS NULL OR _date > (now() AT TIME ZONE 'Asia/Tashkent')::date THEN RAISE EXCEPTION 'Qabul sanasi kelajakda bo''lmaydi'; END IF;
  c := public.central_branch(); IF c IS NULL THEN RAISE EXCEPTION 'Markaziy ombor yaratilmagan'; END IF;
  FOR it IN SELECT * FROM public.purchase_items WHERE purchase_id=_id LOOP
    unit_usd := CASE WHEN p.currency='USD' THEN it.price ELSE it.price / p.rate END;
    SELECT coalesce(sum(qty),0) INTO old_q FROM public.stock WHERE product_id=it.product_id;
    SELECT cost_usd INTO old_c FROM public.product_costs WHERE product_id=it.product_id;
    old_c := coalesce(old_c,0);
    INSERT INTO public.product_costs(product_id,cost_usd) VALUES (it.product_id, unit_usd)
      ON CONFLICT (product_id) DO UPDATE SET cost_usd = (greatest(old_q,0)*old_c + it.qty*unit_usd)/(greatest(old_q,0)+it.qty);
    PERFORM public.add_stock(c, it.product_id, it.qty);
    tot := tot + it.qty*it.price; n := n + 1;
  END LOOP;
  IF n = 0 THEN RAISE EXCEPTION 'Hujjatda tovar yo''q'; END IF;
  pd := coalesce(_paid, tot);
  IF pd < 0 THEN RAISE EXCEPTION 'To''lov manfiy bo''lmaydi'; END IF;
  IF pd > tot THEN RAISE EXCEPTION 'To''lov hujjat summasidan katta'; END IF;
  UPDATE public.purchases SET status='posted', total=tot, paid=pd, date=_date, posted_at=now(), posted_by=auth.uid() WHERE id=_id;
  IF pd > 0 THEN
    INSERT INTO public.cash_docs(kind,category,currency,amount,date,note,created_by,purchase_id)
      VALUES ('out','xarid',p.currency,pd,_date,'Xarid №'||p.number||' — '||coalesce((SELECT name FROM public.suppliers WHERE id=p.supplier_id),''),auth.uid(),_id);
  END IF;
END $fn$;

-- Kept for the previous app version.
CREATE OR REPLACE FUNCTION public.post_purchase(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE p public.purchases;
BEGIN
  IF NOT public.is_mgr() THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  SELECT * INTO p FROM public.purchases WHERE id=_id;
  PERFORM public.receive_purchase(_id, p.date, p.paid);
END $fn$;

-- Create or edit an order and, if asked, receive it in the same transaction.
CREATE OR REPLACE FUNCTION public.save_purchase(_id uuid, _doc jsonb, _items jsonb, _receive boolean, _paid numeric)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE p public.purchases; pid uuid := _id; r numeric := (_doc->>'rate')::numeric;
BEGIN
  IF NOT public.is_mgr() THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF nullif(_doc->>'supplier_id','') IS NULL THEN RAISE EXCEPTION 'Ta''minotchini tanlang'; END IF;
  IF r IS NULL OR r<=0 THEN RAISE EXCEPTION 'Kurs noldan katta bo''lsin'; END IF;
  IF jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items)=0 THEN RAISE EXCEPTION 'Kamida bitta tovar kiriting'; END IF;
  IF pid IS NULL THEN
    INSERT INTO public.purchases(supplier_id,currency,rate,date,created_by)
      VALUES ((_doc->>'supplier_id')::uuid,_doc->>'currency',r,(_doc->>'date')::date,auth.uid()) RETURNING id INTO pid;
  ELSE
    SELECT * INTO p FROM public.purchases WHERE id=pid FOR UPDATE;
    IF p.id IS NULL OR p.status<>'draft' THEN RAISE EXCEPTION 'Faqat buyurtmani tahrirlash mumkin'; END IF;
    IF NOT (public.is_owner() OR p.created_by=auth.uid()) THEN RAISE EXCEPTION 'Bu buyurtmani faqat egasi yoki uni yaratgan xodim tahrirlaydi'; END IF;
    DELETE FROM public.purchase_items WHERE purchase_id=pid;
  END IF;
  INSERT INTO public.purchase_items(purchase_id,product_id,qty,price)
    SELECT pid,(x->>'product_id')::uuid,(x->>'qty')::numeric,(x->>'price')::numeric FROM jsonb_array_elements(_items) x;
  UPDATE public.purchases SET supplier_id=(_doc->>'supplier_id')::uuid, currency=_doc->>'currency', rate=r, date=(_doc->>'date')::date,
    expected_date=nullif(_doc->>'expected_date','')::date, note=nullif(trim(_doc->>'note'),''),
    total=(SELECT sum(qty*price) FROM public.purchase_items WHERE purchase_id=pid) WHERE id=pid;
  IF _receive THEN PERFORM public.receive_purchase(pid,(_doc->>'date')::date,_paid); END IF;
  RETURN pid;
END $fn$;

-- Cancel a received purchase: goods leave the central warehouse, average cost is rolled back.
-- _refund=true: money returned to the till; false: it stays with the supplier as our credit.
CREATE OR REPLACE FUNCTION public.cancel_purchase(_id uuid, _refund boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE p public.purchases; it record; c uuid; have numeric; q numeric; cst numeric; unit_usd numeric; later numeric; d date := (now() AT TIME ZONE 'Asia/Tashkent')::date;
BEGIN
  IF NOT public.is_owner() THEN RAISE EXCEPTION 'Faqat egasi bekor qila oladi'; END IF;
  SELECT * INTO p FROM public.purchases WHERE id=_id FOR UPDATE;
  IF p.id IS NULL OR p.status<>'posted' THEN RAISE EXCEPTION 'Faqat qabul qilingan xarid bekor qilinadi'; END IF;
  c := public.central_branch();
  FOR it IN SELECT i.product_id, i.qty, i.price, pr.name FROM public.purchase_items i JOIN public.products pr ON pr.id=i.product_id WHERE i.purchase_id=_id LOOP
    SELECT qty INTO have FROM public.stock WHERE branch_id=c AND product_id=it.product_id FOR UPDATE;
    IF coalesce(have,0) < it.qty THEN
      RAISE EXCEPTION 'Bekor qilib bo''lmaydi: "%" markaziy omborda % ta, kerak % ta', it.name, trim_scale(coalesce(have,0)), trim_scale(it.qty);
    END IF;
    unit_usd := CASE WHEN p.currency='USD' THEN it.price ELSE it.price / p.rate END;
    SELECT sum(qty) INTO q FROM public.stock WHERE product_id=it.product_id;
    SELECT cost_usd INTO cst FROM public.product_costs WHERE product_id=it.product_id;
    IF q - it.qty > 0 AND q*cst - it.qty*unit_usd > 0 THEN
      UPDATE public.product_costs SET cost_usd=(q*cst - it.qty*unit_usd)/(q - it.qty) WHERE product_id=it.product_id;
    END IF;
    PERFORM public.add_stock(c, it.product_id, -it.qty);
  END LOOP;
  IF _refund THEN
    IF coalesce(p.paid,0) > 0 THEN
      INSERT INTO public.cash_docs(kind,category,currency,amount,date,note,created_by,purchase_id)
        VALUES ('in','xarid',p.currency,p.paid,d,'Xarid №'||p.number||' bekor qilindi',auth.uid(),_id);
    END IF;
    SELECT coalesce(sum(CASE WHEN kind='out' THEN amount ELSE -amount END),0) INTO later FROM public.cash_docs WHERE purchase_id=_id AND supplier_id IS NOT NULL;
    IF later > 0 THEN
      INSERT INTO public.cash_docs(kind,category,currency,amount,date,note,created_by,purchase_id,supplier_id)
        VALUES ('in','xarid',p.currency,later,d,'Xarid №'||p.number||' bekor qilindi',auth.uid(),_id,p.supplier_id);
    END IF;
  END IF;
  UPDATE public.purchases SET status='cancelled', paid=CASE WHEN _refund THEN 0 ELSE paid END WHERE id=_id;
END $fn$;

-- Only orders can be deleted; anything that moved stock or money must be cancelled.
CREATE OR REPLACE FUNCTION public.protect_purchase() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
BEGIN
  IF OLD.status<>'draft' THEN RAISE EXCEPTION 'Bu xarid o''chirilmaydi. Uni "Bekor qilish" tugmasi bilan bekor qiling'; END IF;
  RETURN OLD;
END $fn$;
CREATE TRIGGER purchases_protect BEFORE DELETE ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.protect_purchase();

-- Money left with the supplier after a cancel counts as paid, so the supplier shows as owing us.
CREATE OR REPLACE FUNCTION public.supplier_balances()
 RETURNS TABLE(supplier_id uuid, currency text, purchased numeric, paid numeric, balance numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH p AS (SELECT supplier_id, currency, sum(CASE WHEN status='posted' THEN total ELSE 0 END) t, sum(coalesce(paid,total)) pd FROM public.purchases WHERE status IN ('posted','cancelled') AND supplier_id IS NOT NULL GROUP BY 1,2),
       d AS (SELECT supplier_id, currency, sum(CASE WHEN kind='out' THEN amount ELSE -amount END) a FROM public.cash_docs WHERE supplier_id IS NOT NULL GROUP BY 1,2)
  SELECT coalesce(p.supplier_id,d.supplier_id), coalesce(p.currency,d.currency), coalesce(p.t,0), coalesce(p.pd,0)+coalesce(d.a,0), coalesce(p.t,0)-coalesce(p.pd,0)-coalesce(d.a,0)
  FROM p FULL JOIN d ON p.supplier_id=d.supplier_id AND p.currency=d.currency
  WHERE public.is_mgr()
$$;

-- Real debt of each received purchase: payment on receipt + payments linked to it + general supplier payments applied to the oldest debts first.
CREATE OR REPLACE FUNCTION public.purchase_debts()
 RETURNS TABLE(purchase_id uuid, debt numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH own AS (
    SELECT p.id, p.supplier_id, p.currency, p.date, p.number,
      p.total - coalesce(p.paid,p.total) - coalesce((SELECT sum(CASE WHEN d.kind='out' THEN d.amount ELSE -d.amount END) FROM public.cash_docs d WHERE d.purchase_id=p.id AND d.supplier_id IS NOT NULL),0) AS raw
    FROM public.purchases p WHERE p.status='posted'),
  bal AS (SELECT * FROM public.supplier_balances()),
  pos AS (
    SELECT o.*, greatest(o.raw,0) r,
      sum(greatest(o.raw,0)) OVER w - greatest(o.raw,0) AS before,
      sum(greatest(o.raw,0)) OVER (PARTITION BY o.supplier_id,o.currency) - coalesce(b.balance,0) AS pool
    FROM own o LEFT JOIN bal b ON b.supplier_id=o.supplier_id AND b.currency=o.currency
    WINDOW w AS (PARTITION BY o.supplier_id,o.currency ORDER BY o.date,o.number))
  SELECT id, CASE WHEN supplier_id IS NULL THEN r ELSE r - least(r, greatest(0, pool - before)) END
  FROM pos WHERE public.is_mgr()
$$;

REVOKE ALL ON FUNCTION public.receive_purchase(uuid,date,numeric), public.save_purchase(uuid,jsonb,jsonb,boolean,numeric), public.cancel_purchase(uuid,boolean), public.purchase_debts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.receive_purchase(uuid,date,numeric), public.save_purchase(uuid,jsonb,jsonb,boolean,numeric), public.cancel_purchase(uuid,boolean), public.purchase_debts() TO authenticated;
