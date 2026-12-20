-- Structured delivery address (viloyat / shahar-tuman / uy manzili) and an optional second phone number.
ALTER TABLE public.web_orders ADD COLUMN region text, ADD COLUMN district text, ADD COLUMN phone2 text;
DROP FUNCTION public.place_web_order(jsonb, text, text, text);
CREATE OR REPLACE FUNCTION public.place_web_order(_items jsonb, _delivery text, _region text, _district text, _address text, _phone2 text, _note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cid uuid := auth.uid(); b uuid; r record; pr numeric; av numeric; nm text; tot numeric := 0; oid uuid; num bigint;
BEGIN
  IF cid IS NULL OR NOT EXISTS (SELECT 1 FROM public.customers WHERE user_id = cid) THEN RAISE EXCEPTION 'Avval ro''yxatdan o''ting'; END IF;
  IF _delivery NOT IN ('delivery','pickup') THEN RAISE EXCEPTION 'Yetkazish turini tanlang'; END IF;
  IF _delivery = 'delivery' AND (length(btrim(coalesce(_region, ''))) < 3 OR length(btrim(coalesce(_district, ''))) < 3) THEN RAISE EXCEPTION 'Viloyat va shahar yoki tumanni tanlang'; END IF;
  IF _delivery = 'delivery' AND length(btrim(coalesce(_address, ''))) < 5 THEN RAISE EXCEPTION 'Uy manzilini kiriting (ko''cha, uy)'; END IF;
  IF _phone2 IS NOT NULL AND _phone2 <> '' AND _phone2 !~ '^\+998[0-9]{9}$' THEN RAISE EXCEPTION 'Qo''shimcha raqam noto''g''ri (+998XXXXXXXXX)'; END IF;
  IF length(coalesce(_region, '')) > 60 OR length(coalesce(_district, '')) > 80 OR length(coalesce(_address, '')) > 300 OR length(coalesce(_note, '')) > 500 THEN RAISE EXCEPTION 'Matn juda uzun'; END IF;
  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 OR jsonb_array_length(_items) > 60 THEN RAISE EXCEPTION 'Savat bo''sh'; END IF;
  IF (SELECT count(*) FROM public.web_orders WHERE customer_id = cid AND status = 'new') >= 5 THEN RAISE EXCEPTION 'Tasdiqlanmagan buyurtmalar ko''p. Avval ular tasdiqlanishini kuting'; END IF;
  b := public.zinnur_branch();
  IF b IS NULL THEN RAISE EXCEPTION 'Do''kon vaqtincha ishlamayapti'; END IF;
  INSERT INTO public.web_orders(customer_id, branch_id, delivery, region, district, address, phone2, note)
    VALUES (cid, b, _delivery, CASE WHEN _delivery = 'delivery' THEN btrim(_region) END, CASE WHEN _delivery = 'delivery' THEN btrim(_district) END,
            CASE WHEN _delivery = 'delivery' THEN nullif(btrim(_address), '') END, nullif(_phone2, ''), nullif(btrim(_note), '')) RETURNING id, number INTO oid, num;
  FOR r IN SELECT (x->>'product_id')::uuid AS pid, sum((x->>'qty')::numeric) AS q FROM jsonb_array_elements(_items) x GROUP BY 1 LOOP
    IF r.q <= 0 OR r.q > 1000 THEN RAISE EXCEPTION 'Noto''g''ri miqdor'; END IF;
    SELECT p.sale_price_uzs, coalesce(s.qty, 0), p.name INTO pr, av, nm FROM public.products p LEFT JOIN public.stock s ON s.product_id = p.id AND s.branch_id = b WHERE p.id = r.pid;
    IF NOT FOUND OR pr <= 0 THEN RAISE EXCEPTION 'Tovar topilmadi'; END IF;
    IF av < r.q THEN RAISE EXCEPTION '"%" yetarli emas (omborda % ta)', nm, trunc(av); END IF;
    INSERT INTO public.web_order_items(order_id, product_id, qty, price_uzs) VALUES (oid, r.pid, r.q, pr);
    tot := tot + r.q * pr;
  END LOOP;
  UPDATE public.web_orders SET total_uzs = tot WHERE id = oid;
  RETURN jsonb_build_object('id', oid, 'number', num, 'total', tot);
END $$;
REVOKE ALL ON FUNCTION public.place_web_order(jsonb, text, text, text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.place_web_order(jsonb, text, text, text, text, text, text) TO authenticated;
