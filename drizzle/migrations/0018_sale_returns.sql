ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS return_of uuid REFERENCES public.sales(id);
CREATE INDEX IF NOT EXISTS sales_return_of_idx ON public.sales(return_of);

CREATE OR REPLACE FUNCTION public.return_sale(_sale uuid, _items jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.sales; sid uuid; shid uuid; it jsonb; q numeric; pid uuid; sold numeric; back numeric; pr numeric; tot numeric := 0; cst numeric := 0; ocost numeric; oqty numeric; r numeric := public.current_rate();
BEGIN
  SELECT * INTO o FROM public.sales WHERE id=_sale;
  IF o.id IS NULL OR o.return_of IS NOT NULL THEN RAISE EXCEPTION 'Chek topilmadi'; END IF;
  IF NOT (public.is_mgr() OR (public.my_branch()=o.branch_id AND public.my_role() IN ('cashier','branch_manager'))) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  SELECT id INTO shid FROM public.cash_shifts WHERE branch_id=o.branch_id AND status='open' LIMIT 1;
  IF shid IS NULL THEN RAISE EXCEPTION 'Avval smenani oching'; END IF;
  SELECT coalesce(sum(qty),0) INTO oqty FROM public.sale_items WHERE sale_id=_sale;
  SELECT coalesce(cogs_usd,0) INTO ocost FROM public.sale_costs WHERE sale_id=_sale;
  INSERT INTO public.sales(branch_id,shift_id,payment,return_of) VALUES (o.branch_id,shid,o.payment,_sale) RETURNING id INTO sid;
  FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    q := (it->>'qty')::numeric; pid := (it->>'product_id')::uuid;
    IF q IS NULL OR q<=0 THEN CONTINUE; END IF;
    SELECT coalesce(sum(qty),0), max(price_uzs) INTO sold, pr FROM public.sale_items WHERE sale_id=_sale AND product_id=pid;
    SELECT coalesce(sum(si.qty),0) INTO back FROM public.sale_items si JOIN public.sales s ON s.id=si.sale_id WHERE s.return_of=_sale AND si.product_id=pid;
    IF q > sold-back THEN RAISE EXCEPTION 'Qaytarish miqdori sotilganidan ko''p'; END IF;
    INSERT INTO public.sale_items(sale_id,product_id,qty,price_uzs) VALUES (sid,pid,q,-pr);
    PERFORM public.add_stock(o.branch_id,pid,q);
    tot := tot + q*pr;
  END LOOP;
  IF tot<=0 THEN RAISE EXCEPTION 'Qaytariladigan tovar tanlanmagan'; END IF;
  cst := CASE WHEN oqty>0 THEN coalesce(ocost,0) * (tot / NULLIF(o.total_uzs,0)) ELSE 0 END;
  UPDATE public.sales SET total_uzs=-tot WHERE id=sid;
  INSERT INTO public.sale_costs(sale_id,cogs_usd,cogs_uzs) VALUES (sid,-cst,-cst*r);
  RETURN sid;
END $$;
GRANT EXECUTE ON FUNCTION public.return_sale(uuid,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.close_shift(_id uuid, _closing numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.cash_shifts;
BEGIN
  SELECT * INTO s FROM public.cash_shifts WHERE id=_id FOR UPDATE;
  IF s.id IS NULL OR s.status<>'open' THEN RAISE EXCEPTION 'Smena topilmadi'; END IF;
  IF NOT (public.is_mgr() OR (public.my_branch()=s.branch_id AND public.my_role() IN ('cashier','branch_manager'))) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  UPDATE public.cash_shifts SET status='closed', closed_at=now(), closing_cash=_closing,
    cash_sales=(SELECT coalesce(sum(total_uzs),0) FROM public.sales WHERE shift_id=_id AND payment='cash'),
    card_sales=(SELECT coalesce(sum(total_uzs),0) FROM public.sales WHERE shift_id=_id AND payment='card'),
    sales_count=(SELECT count(*) FROM public.sales WHERE shift_id=_id AND return_of IS NULL),
    cash_out=(SELECT coalesce(sum(amount),0) FROM public.cash_docs WHERE branch_id=s.branch_id AND kind='out' AND currency='UZS' AND created_at>=s.opened_at)
  WHERE id=_id;
END $$;