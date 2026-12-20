-- Zinnur online shop: customers, web orders and the functions that place / confirm / cancel them.
CREATE TABLE public.customers (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text NOT NULL UNIQUE,
  address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.web_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number bigint GENERATED ALWAYS AS IDENTITY,
  customer_id uuid NOT NULL REFERENCES public.customers(user_id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','confirmed','delivered','cancelled')),
  delivery text NOT NULL CHECK (delivery IN ('delivery','pickup')),
  address text,
  note text,
  total_uzs numeric NOT NULL DEFAULT 0,
  sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.web_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.web_orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  qty numeric NOT NULL CHECK (qty > 0),
  price_uzs numeric NOT NULL CHECK (price_uzs >= 0)
);
CREATE INDEX web_orders_customer_idx ON public.web_orders(customer_id, created_at DESC);
CREATE INDEX web_orders_branch_idx ON public.web_orders(branch_id, status, created_at DESC);
CREATE INDEX web_order_items_order_idx ON public.web_order_items(order_id);

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.web_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.web_order_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.customers, public.web_orders, public.web_order_items TO authenticated;
GRANT ALL ON public.customers, public.web_orders, public.web_order_items TO service_role;

-- Customers read only their own rows; staff read what their branch role already allows (no customer writes via the API).
CREATE POLICY own_read ON public.customers FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_staff());
CREATE POLICY own_read ON public.web_orders FOR SELECT TO authenticated USING (customer_id = auth.uid() OR public.can_branch(branch_id));
CREATE POLICY own_read ON public.web_order_items FOR SELECT TO authenticated USING (EXISTS (
  SELECT 1 FROM public.web_orders o WHERE o.id = order_id AND (o.customer_id = auth.uid() OR public.can_branch(o.branch_id))));

-- The branch whose stock is sold online: first non-central branch whose name starts with "Zinnur".
CREATE OR REPLACE FUNCTION public.zinnur_branch() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.branches WHERE NOT is_central AND lower(name) LIKE 'zinnur%' ORDER BY created_at LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.zinnur_branch() FROM public;
GRANT EXECUTE ON FUNCTION public.zinnur_branch() TO authenticated, service_role;

-- Customer places an order. Prices and availability are read from the database, never from the client.
CREATE OR REPLACE FUNCTION public.place_web_order(_items jsonb, _delivery text, _address text, _note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cid uuid := auth.uid(); b uuid; r record; pr numeric; av numeric; nm text; tot numeric := 0; oid uuid; num bigint;
BEGIN
  IF cid IS NULL OR NOT EXISTS (SELECT 1 FROM public.customers WHERE user_id = cid) THEN RAISE EXCEPTION 'Avval ro''yxatdan o''ting'; END IF;
  IF _delivery NOT IN ('delivery','pickup') THEN RAISE EXCEPTION 'Yetkazish turini tanlang'; END IF;
  IF _delivery = 'delivery' AND length(btrim(coalesce(_address, ''))) < 5 THEN RAISE EXCEPTION 'Yetkazish manzilini kiriting'; END IF;
  IF length(coalesce(_address, '')) > 300 OR length(coalesce(_note, '')) > 500 THEN RAISE EXCEPTION 'Matn juda uzun'; END IF;
  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 OR jsonb_array_length(_items) > 60 THEN RAISE EXCEPTION 'Savat bo''sh'; END IF;
  IF (SELECT count(*) FROM public.web_orders WHERE customer_id = cid AND status = 'new') >= 5 THEN RAISE EXCEPTION 'Tasdiqlanmagan buyurtmalar ko''p. Avval ular tasdiqlanishini kuting'; END IF;
  b := public.zinnur_branch();
  IF b IS NULL THEN RAISE EXCEPTION 'Do''kon vaqtincha ishlamayapti'; END IF;
  INSERT INTO public.web_orders(customer_id, branch_id, delivery, address, note)
    VALUES (cid, b, _delivery, nullif(btrim(_address), ''), nullif(btrim(_note), '')) RETURNING id, number INTO oid, num;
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
REVOKE ALL ON FUNCTION public.place_web_order(jsonb, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.place_web_order(jsonb, text, text, text) TO authenticated;

-- Staff confirms: books the order as a cash sale in the branch's open shift (stock drops atomically).
CREATE OR REPLACE FUNCTION public.confirm_web_order(_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.web_orders; sid uuid; items jsonb;
BEGIN
  SELECT * INTO o FROM public.web_orders WHERE id = _id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Buyurtma topilmadi'; END IF;
  IF NOT (public.is_mgr() OR (public.my_branch() = o.branch_id AND public.my_role() IN ('cashier','branch_manager'))) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF o.status <> 'new' THEN RAISE EXCEPTION 'Buyurtma allaqachon ko''rilgan'; END IF;
  SELECT jsonb_agg(jsonb_build_object('product_id', product_id, 'qty', qty, 'price', price_uzs)) INTO items FROM public.web_order_items WHERE order_id = _id;
  sid := public.create_sale(o.branch_id, items, 'cash');
  UPDATE public.web_orders SET status = 'confirmed', sale_id = sid, updated_at = now() WHERE id = _id;
  RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.confirm_web_order(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.confirm_web_order(uuid) TO authenticated;

-- Staff marks a confirmed order as handed over to the customer.
CREATE OR REPLACE FUNCTION public.deliver_web_order(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.web_orders;
BEGIN
  SELECT * INTO o FROM public.web_orders WHERE id = _id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Buyurtma topilmadi'; END IF;
  IF NOT (public.is_mgr() OR (public.my_branch() = o.branch_id AND public.my_role() IN ('cashier','branch_manager'))) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF o.status <> 'confirmed' THEN RAISE EXCEPTION 'Avval buyurtmani tasdiqlang'; END IF;
  UPDATE public.web_orders SET status = 'delivered', updated_at = now() WHERE id = _id;
END $$;
REVOKE ALL ON FUNCTION public.deliver_web_order(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.deliver_web_order(uuid) TO authenticated;

-- Cancel: staff may cancel a new order; a customer may cancel their own order while it is still new.
-- A confirmed order is already a sale; it is undone through the POS "Tovar qaytarish" tab.
CREATE OR REPLACE FUNCTION public.cancel_web_order(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.web_orders;
BEGIN
  SELECT * INTO o FROM public.web_orders WHERE id = _id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Buyurtma topilmadi'; END IF;
  IF NOT (o.customer_id = auth.uid() OR public.is_mgr() OR (public.my_branch() = o.branch_id AND public.my_role() IN ('cashier','branch_manager'))) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF o.status <> 'new' THEN RAISE EXCEPTION 'Tasdiqlangan buyurtmani bekor qilib bo''lmaydi. Do''konga murojaat qiling'; END IF;
  UPDATE public.web_orders SET status = 'cancelled', updated_at = now() WHERE id = _id;
END $$;
REVOKE ALL ON FUNCTION public.cancel_web_order(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.cancel_web_order(uuid) TO authenticated;
