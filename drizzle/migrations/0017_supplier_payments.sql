ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS paid numeric;
UPDATE public.purchases SET paid = total WHERE paid IS NULL AND status = 'posted';
ALTER TABLE public.cash_docs ADD COLUMN IF NOT EXISTS supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL;
CREATE OR REPLACE FUNCTION public.post_purchase(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.purchases; it record; c uuid; old_q numeric; old_c numeric; unit_usd numeric; tot numeric := 0; pd numeric;
BEGIN
  IF NOT public.is_mgr() THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  SELECT * INTO p FROM public.purchases WHERE id=_id FOR UPDATE;
  IF p.id IS NULL OR p.status<>'draft' THEN RAISE EXCEPTION 'Hujjat topilmadi yoki allaqachon tasdiqlangan'; END IF;
  c := public.central_branch(); IF c IS NULL THEN RAISE EXCEPTION 'Markaziy ombor yaratilmagan'; END IF;
  FOR it IN SELECT * FROM public.purchase_items WHERE purchase_id=_id LOOP
    unit_usd := CASE WHEN p.currency='USD' THEN it.price ELSE it.price / p.rate END;
    SELECT coalesce(sum(qty),0) INTO old_q FROM public.stock WHERE product_id=it.product_id;
    SELECT coalesce(cost_usd,0) INTO old_c FROM public.product_costs WHERE product_id=it.product_id;
    old_c := coalesce(old_c,0);
    INSERT INTO public.product_costs(product_id,cost_usd) VALUES (it.product_id, unit_usd)
      ON CONFLICT (product_id) DO UPDATE SET cost_usd = CASE WHEN old_q + it.qty > 0 THEN (greatest(old_q,0)*old_c + it.qty*unit_usd)/(greatest(old_q,0)+it.qty) ELSE unit_usd END;
    PERFORM public.add_stock(c, it.product_id, it.qty);
    tot := tot + it.qty*it.price;
  END LOOP;
  IF tot = 0 THEN RAISE EXCEPTION 'Hujjatda tovar yo''q'; END IF;
  pd := least(greatest(coalesce(p.paid, tot), 0), tot);
  UPDATE public.purchases SET status='posted', total=tot, paid=pd WHERE id=_id;
  IF pd > 0 THEN
    INSERT INTO public.cash_docs(kind,category,currency,amount,note,created_by) VALUES ('out','xarid',p.currency,pd,'Xarid hujjati',auth.uid());
  END IF;
END $function$;
CREATE OR REPLACE FUNCTION public.supplier_balances()
 RETURNS TABLE(supplier_id uuid, currency text, purchased numeric, paid numeric, balance numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH p AS (SELECT supplier_id, currency, sum(total) t, sum(coalesce(paid,total)) pd FROM public.purchases WHERE status='posted' AND supplier_id IS NOT NULL GROUP BY 1,2),
       d AS (SELECT supplier_id, currency, sum(CASE WHEN kind='out' THEN amount ELSE -amount END) a FROM public.cash_docs WHERE supplier_id IS NOT NULL GROUP BY 1,2)
  SELECT coalesce(p.supplier_id,d.supplier_id), coalesce(p.currency,d.currency), coalesce(p.t,0), coalesce(p.pd,0)+coalesce(d.a,0), coalesce(p.t,0)-coalesce(p.pd,0)-coalesce(d.a,0)
  FROM p FULL JOIN d ON p.supplier_id=d.supplier_id AND p.currency=d.currency
  WHERE public.is_mgr()
$$;
GRANT EXECUTE ON FUNCTION public.supplier_balances() TO authenticated;