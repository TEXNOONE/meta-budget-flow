-- Online orders are confirmed 24/7: the sale is booked without a cashier shift (shift_id NULL), so it never mixes with a cashier's till.
CREATE OR REPLACE FUNCTION public.confirm_web_order(_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.web_orders; sid uuid; it record; cost numeric := 0; r numeric := public.current_rate();
BEGIN
  SELECT * INTO o FROM public.web_orders WHERE id = _id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Buyurtma topilmadi'; END IF;
  IF NOT (public.is_mgr() OR (public.my_branch() = o.branch_id AND public.my_role() IN ('cashier','branch_manager'))) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF o.status <> 'new' THEN RAISE EXCEPTION 'Buyurtma allaqachon ko''rilgan'; END IF;
  INSERT INTO public.sales(branch_id, shift_id, payment, total_uzs) VALUES (o.branch_id, NULL, 'cash', o.total_uzs) RETURNING id INTO sid;
  FOR it IN SELECT product_id, qty, price_uzs FROM public.web_order_items WHERE order_id = _id LOOP
    INSERT INTO public.sale_items(sale_id, product_id, qty, price_uzs) VALUES (sid, it.product_id, it.qty, it.price_uzs);
    PERFORM public.add_stock(o.branch_id, it.product_id, -it.qty);
    cost := cost + it.qty * coalesce((SELECT cost_usd FROM public.product_costs WHERE product_id = it.product_id), 0);
  END LOOP;
  INSERT INTO public.sale_costs(sale_id, cogs_usd, cogs_uzs) VALUES (sid, cost, cost * r);
  UPDATE public.web_orders SET status = 'confirmed', sale_id = sid, updated_at = now() WHERE id = _id;
  RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.confirm_web_order(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.confirm_web_order(uuid) TO authenticated;
