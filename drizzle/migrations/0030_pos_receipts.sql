-- POS: receipt numbers, server-side prices, discounts, cash given, safe retries, correct till maths.
ALTER TABLE public.sales ADD COLUMN number bigint, ADD COLUMN discount_uzs numeric NOT NULL DEFAULT 0 CHECK (discount_uzs>=0), ADD COLUMN cash_given numeric, ADD COLUMN cashier_name text, ADD COLUMN client_key uuid;
ALTER TABLE public.sale_items ADD COLUMN list_price numeric;
UPDATE public.sales s SET number=x.n FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) n FROM public.sales) x WHERE x.id=s.id;
CREATE SEQUENCE public.sales_number_seq OWNED BY public.sales.number;
SELECT setval('public.sales_number_seq', (SELECT coalesce(max(number),0)+1 FROM public.sales), false);
ALTER TABLE public.sales ALTER COLUMN number SET DEFAULT nextval('public.sales_number_seq'), ALTER COLUMN number SET NOT NULL;
CREATE UNIQUE INDEX sales_number_key ON public.sales(number);
CREATE UNIQUE INDEX sales_client_key ON public.sales(client_key) WHERE client_key IS NOT NULL;
CREATE UNIQUE INDEX cash_shifts_one_open ON public.cash_shifts(branch_id) WHERE status='open';
COMMENT ON COLUMN public.sale_items.price_uzs IS 'Price actually paid per unit (after the receipt discount); list_price is the shelf price.';

-- _items: [{product_id, qty, price}] where price is what the cashier saw. _key makes a repeated request return the first sale.
CREATE FUNCTION public.pos_sale(_b uuid, _payment text, _items jsonb, _discount numeric, _given numeric, _key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE sid uuid; shid uuid; it record; p record; have numeric; gross numeric := 0; d numeric := coalesce(_discount,0); k numeric; tot numeric; cost numeric := 0; r numeric := public.current_rate();
BEGIN
  IF NOT (public.is_mgr() OR coalesce(public.my_branch()=_b AND public.my_role() IN ('cashier','branch_manager'),false)) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF _key IS NOT NULL THEN SELECT id INTO sid FROM public.sales WHERE client_key=_key AND branch_id=_b; IF sid IS NOT NULL THEN RETURN sid; END IF; END IF;
  IF _payment IS NULL OR _payment NOT IN ('cash','card') THEN RAISE EXCEPTION 'To''lov turini tanlang'; END IF;
  -- Held until commit, so the shift cannot be closed between counting its sales and adding this one.
  SELECT id INTO shid FROM public.cash_shifts WHERE branch_id=_b AND status='open' FOR SHARE;
  IF shid IS NULL THEN RAISE EXCEPTION 'Avval smenani oching'; END IF;
  IF jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items)=0 THEN RAISE EXCEPTION 'Chek bo''sh'; END IF;
  FOR it IN SELECT (x->>'product_id')::uuid pid, (x->>'qty')::numeric q, (x->>'price')::numeric pr FROM jsonb_array_elements(_items) x LOOP
    SELECT name, sale_price_uzs INTO p FROM public.products WHERE id=it.pid;
    IF p.name IS NULL THEN RAISE EXCEPTION 'Tovar topilmadi'; END IF;
    IF it.q IS NULL OR it.q<=0 OR it.q IN ('NaN'::numeric,'Infinity'::numeric) THEN RAISE EXCEPTION '"%": soni noto''g''ri', p.name; END IF;
    IF p.sale_price_uzs<=0 THEN RAISE EXCEPTION '"%" narxi qo''yilmagan', p.name; END IF;
    IF it.pr IS DISTINCT FROM p.sale_price_uzs THEN RAISE EXCEPTION '"%" narxi o''zgardi: endi % so''m. Chekni tekshiring', p.name, trim_scale(p.sale_price_uzs); END IF;
    gross := gross + round(it.q*p.sale_price_uzs);
  END LOOP;
  IF d<0 OR d>=gross OR d='NaN'::numeric THEN RAISE EXCEPTION 'Chegirma noto''g''ri'; END IF;
  IF d>0 AND NOT (public.is_mgr() OR public.my_role()='branch_manager') THEN RAISE EXCEPTION 'Chegirmani filial menejeri yoki rahbar beradi'; END IF;
  d := round(d); tot := gross-d; k := tot/gross;
  IF _payment='cash' AND _given IS NOT NULL AND _given<tot THEN RAISE EXCEPTION 'Berilgan pul yetarli emas'; END IF;
  INSERT INTO public.sales(branch_id,shift_id,payment,total_uzs,discount_uzs,cash_given,client_key,created_by,cashier_name)
    VALUES (_b,shid,_payment,tot,d,CASE WHEN _payment='cash' THEN _given END,_key,auth.uid(),(SELECT full_name FROM public.profiles WHERE id=auth.uid())) RETURNING id INTO sid;
  FOR it IN SELECT (x->>'product_id')::uuid pid, sum((x->>'qty')::numeric) q, max((x->>'price')::numeric) pr FROM jsonb_array_elements(_items) x GROUP BY 1 ORDER BY 1 LOOP
    SELECT qty INTO have FROM public.stock WHERE branch_id=_b AND product_id=it.pid FOR UPDATE;
    IF coalesce(have,0)<it.q THEN RAISE EXCEPTION '"%" yetarli emas: filialda % qoldi', (SELECT name FROM public.products WHERE id=it.pid), trim_scale(coalesce(have,0)); END IF;
    INSERT INTO public.sale_items(sale_id,product_id,qty,price_uzs,list_price) VALUES (sid,it.pid,it.q,round(it.pr*k,4),it.pr);
    PERFORM public.add_stock(_b,it.pid,-it.q);
    cost := cost + it.q*coalesce((SELECT cost_usd FROM public.product_costs WHERE product_id=it.pid),0);
  END LOOP;
  INSERT INTO public.sale_costs(sale_id,cogs_usd,cogs_uzs) VALUES (sid,cost,cost*r);
  RETURN sid;
EXCEPTION WHEN unique_violation THEN
  SELECT id INTO sid FROM public.sales WHERE client_key=_key AND branch_id=_b;
  IF sid IS NULL THEN RAISE; END IF;
  RETURN sid;
END $fn$;

-- Kept for the previous app version; prices now come from the server.
CREATE OR REPLACE FUNCTION public.create_sale(_b uuid, _items jsonb, _payment text) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.pos_sale(_b,_payment,_items,0,NULL,NULL) $$;

CREATE OR REPLACE FUNCTION public.return_sale(_sale uuid, _items jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE o public.sales; sid uuid; shid uuid; it record; sold numeric; back numeric; pr numeric; lp numeric; tot numeric := 0; ocost numeric; r numeric := public.current_rate();
BEGIN
  SELECT * INTO o FROM public.sales WHERE id=_sale FOR UPDATE; -- two returns of one receipt cannot run at once
  IF o.id IS NULL OR o.return_of IS NOT NULL THEN RAISE EXCEPTION 'Chek topilmadi'; END IF;
  IF NOT (public.is_mgr() OR coalesce(public.my_branch()=o.branch_id AND public.my_role() IN ('cashier','branch_manager'),false)) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  SELECT id INTO shid FROM public.cash_shifts WHERE branch_id=o.branch_id AND status='open' FOR SHARE;
  IF shid IS NULL THEN RAISE EXCEPTION 'Avval smenani oching'; END IF;
  INSERT INTO public.sales(branch_id,shift_id,payment,return_of,created_by,cashier_name) VALUES (o.branch_id,shid,o.payment,_sale,auth.uid(),(SELECT full_name FROM public.profiles WHERE id=auth.uid())) RETURNING id INTO sid;
  FOR it IN SELECT (x->>'product_id')::uuid pid, sum((x->>'qty')::numeric) q FROM jsonb_array_elements(_items) x GROUP BY 1 ORDER BY 1 LOOP
    CONTINUE WHEN it.q IS NULL OR it.q=0;
    IF it.q<0 OR it.q='NaN'::numeric THEN RAISE EXCEPTION 'Soni noto''g''ri'; END IF;
    SELECT coalesce(sum(qty),0), max(price_uzs), max(list_price) INTO sold, pr, lp FROM public.sale_items WHERE sale_id=_sale AND product_id=it.pid;
    SELECT coalesce(sum(si.qty),0) INTO back FROM public.sale_items si JOIN public.sales s ON s.id=si.sale_id WHERE s.return_of=_sale AND si.product_id=it.pid;
    IF it.q > sold-back THEN RAISE EXCEPTION 'Qaytarish miqdori sotilganidan ko''p'; END IF;
    INSERT INTO public.sale_items(sale_id,product_id,qty,price_uzs,list_price) VALUES (sid,it.pid,it.q,-pr,-lp);
    PERFORM public.add_stock(o.branch_id,it.pid,it.q);
    tot := tot + it.q*pr;
  END LOOP;
  tot := round(tot);
  IF tot<=0 THEN RAISE EXCEPTION 'Qaytariladigan tovar tanlanmagan'; END IF;
  SELECT coalesce(cogs_usd,0) INTO ocost FROM public.sale_costs WHERE sale_id=_sale;
  UPDATE public.sales SET total_uzs=-tot WHERE id=sid;
  INSERT INTO public.sale_costs(sale_id,cogs_usd,cogs_uzs) VALUES (sid,-coalesce(ocost,0)*tot/nullif(o.total_uzs,0),-coalesce(ocost,0)*tot/nullif(o.total_uzs,0)*r);
  RETURN sid;
END $fn$;

CREATE OR REPLACE FUNCTION public.open_shift(_b uuid, _opening numeric) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE sid uuid;
BEGIN
  IF NOT (public.is_mgr() OR coalesce(public.my_branch()=_b AND public.my_role() IN ('cashier','branch_manager'),false)) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF _opening<0 OR _opening='NaN'::numeric THEN RAISE EXCEPTION 'Boshlang''ich pul manfiy bo''lmaydi'; END IF;
  INSERT INTO public.cash_shifts(branch_id,opening_cash) VALUES (_b,coalesce(_opening,0)) RETURNING id INTO sid;
  RETURN sid;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Smena allaqachon ochiq';
END $fn$;

-- cash_out is net: money put into the till during the shift lowers it, so "opening + cash sales - cash_out" stays the expected cash everywhere.
CREATE OR REPLACE FUNCTION public.close_shift(_id uuid, _closing numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE s public.cash_shifts;
BEGIN
  SELECT * INTO s FROM public.cash_shifts WHERE id=_id FOR UPDATE;
  IF s.id IS NULL OR s.status<>'open' THEN RAISE EXCEPTION 'Smena topilmadi'; END IF;
  IF NOT (public.is_mgr() OR coalesce(public.my_branch()=s.branch_id AND public.my_role() IN ('cashier','branch_manager'),false)) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF _closing IS NULL OR _closing<0 OR _closing='NaN'::numeric THEN RAISE EXCEPTION 'Kassadagi haqiqiy naqd pulni kiriting'; END IF;
  UPDATE public.cash_shifts SET status='closed', closed_at=now(), closing_cash=_closing,
    cash_sales=(SELECT coalesce(sum(total_uzs),0) FROM public.sales WHERE shift_id=_id AND payment='cash'),
    card_sales=(SELECT coalesce(sum(total_uzs),0) FROM public.sales WHERE shift_id=_id AND payment='card'),
    sales_count=(SELECT count(*) FROM public.sales WHERE shift_id=_id AND return_of IS NULL),
    cash_out=(SELECT coalesce(sum(CASE WHEN kind='out' THEN amount ELSE -amount END),0) FROM public.cash_docs WHERE branch_id=s.branch_id AND currency='UZS' AND payment='cash' AND created_at>=s.opened_at)
  WHERE id=_id;
END $fn$;

REVOKE ALL ON FUNCTION public.pos_sale(uuid,text,jsonb,numeric,numeric,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pos_sale(uuid,text,jsonb,numeric,numeric,uuid) TO authenticated;
