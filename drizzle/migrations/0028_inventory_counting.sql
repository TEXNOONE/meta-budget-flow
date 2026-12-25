-- Stock count as a saved document: counting -> review -> posted / cancelled. Stock changes by the difference found, so sales made during the count are kept.
ALTER TABLE public.inventories ADD COLUMN status text NOT NULL DEFAULT 'posted' CHECK (status IN ('counting','review','posted','cancelled')),
  ADD COLUMN number bigint, ADD COLUMN group_name text, ADD COLUMN blind boolean NOT NULL DEFAULT false, ADD COLUMN posted_at timestamptz, ADD COLUMN posted_by uuid;
UPDATE public.inventories i SET number=x.n, posted_at=i.created_at, posted_by=i.created_by FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) n FROM public.inventories) x WHERE x.id=i.id;
CREATE SEQUENCE public.inventories_number_seq OWNED BY public.inventories.number;
SELECT setval('public.inventories_number_seq', (SELECT coalesce(max(number),0)+1 FROM public.inventories), false);
ALTER TABLE public.inventories ALTER COLUMN number SET DEFAULT nextval('public.inventories_number_seq'), ALTER COLUMN number SET NOT NULL;
-- Two open counts of one place would book the same difference twice.
CREATE UNIQUE INDEX inventories_one_open ON public.inventories(branch_id) WHERE status IN ('counting','review');
ALTER TABLE public.inventory_items ADD COLUMN counted_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN counted_by uuid DEFAULT auth.uid();
CREATE UNIQUE INDEX inventory_items_product_key ON public.inventory_items(inventory_id, product_id);
COMMENT ON COLUMN public.inventory_items.system_qty IS 'Stock in the system at the moment this product was counted.';

-- Cost is visible to owner/SEO only, so it lives apart from the items (same idea as sale_costs).
CREATE TABLE public.inventory_item_costs (item_id uuid PRIMARY KEY REFERENCES public.inventory_items(id) ON DELETE CASCADE, cost_uzs numeric NOT NULL);
ALTER TABLE public.inventory_item_costs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inventory_item_costs FROM anon, authenticated;
GRANT SELECT ON public.inventory_item_costs TO authenticated;
GRANT ALL ON public.inventory_item_costs TO service_role;
CREATE POLICY r ON public.inventory_item_costs FOR SELECT TO authenticated USING (public.is_mgr());

CREATE FUNCTION public.can_count(_b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.has_erp(ARRAY['warehouse']::public.erp_role[]) OR coalesce(public.my_branch()=_b AND public.my_role()='branch_manager', false) $$;

CREATE FUNCTION public.start_inventory(_b uuid, _group text, _blind boolean, _note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE iid uuid;
BEGIN
  IF NOT public.can_count(_b) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  INSERT INTO public.inventories(branch_id,group_name,blind,note,status,date,created_by)
    VALUES (_b,nullif(trim(_group),''),coalesce(_blind,false) AND public.is_mgr(),nullif(trim(_note),''),'counting',(now() AT TIME ZONE 'Asia/Tashkent')::date,auth.uid()) RETURNING id INTO iid;
  RETURN iid;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Bu joyda tugallanmagan inventarizatsiya bor. Avval uni yakunlang yoki bekor qiling';
END $fn$;

-- _add: scanned pieces are added to what is already counted; otherwise _qty replaces it. NULL clears the count.
CREATE FUNCTION public.count_inventory(_id uuid, _product uuid, _qty numeric, _add boolean) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v public.inventories; sq numeric; r numeric;
BEGIN
  SELECT * INTO v FROM public.inventories WHERE id=_id FOR SHARE;
  IF v.id IS NULL OR NOT public.can_count(v.branch_id) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF v.status<>'counting' AND NOT (v.status='review' AND public.is_mgr()) THEN RAISE EXCEPTION 'Sanoq yopilgan, o''zgartirib bo''lmaydi'; END IF;
  IF _qty IS NULL THEN DELETE FROM public.inventory_items WHERE inventory_id=_id AND product_id=_product; RETURN NULL; END IF;
  IF _qty<0 OR _qty IN ('NaN'::numeric,'Infinity'::numeric) THEN RAISE EXCEPTION 'Son manfiy bo''lmaydi'; END IF;
  sq := coalesce((SELECT qty FROM public.stock WHERE branch_id=v.branch_id AND product_id=_product),0);
  INSERT INTO public.inventory_items(inventory_id,product_id,system_qty,counted_qty,counted_by) VALUES (_id,_product,sq,_qty,auth.uid())
    ON CONFLICT (inventory_id,product_id) DO UPDATE SET counted_qty=CASE WHEN _add THEN public.inventory_items.counted_qty+_qty ELSE _qty END, system_qty=sq, counted_at=now(), counted_by=auth.uid()
    RETURNING counted_qty INTO r;
  RETURN r;
END $fn$;

CREATE FUNCTION public.submit_inventory(_id uuid, _back boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v public.inventories;
BEGIN
  SELECT * INTO v FROM public.inventories WHERE id=_id FOR UPDATE;
  IF v.id IS NULL OR NOT public.can_count(v.branch_id) OR (_back AND NOT public.is_mgr()) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF v.status <> (CASE WHEN _back THEN 'review' ELSE 'counting' END) THEN RAISE EXCEPTION 'Hujjat holati o''zgargan, sahifani yangilang'; END IF;
  IF NOT _back AND NOT EXISTS (SELECT 1 FROM public.inventory_items WHERE inventory_id=_id) THEN RAISE EXCEPTION 'Hali hech narsa sanalmagan'; END IF;
  UPDATE public.inventories SET status=CASE WHEN _back THEN 'counting' ELSE 'review' END WHERE id=_id;
END $fn$;

-- _zero_rest: products in stock that nobody counted are treated as missing.
CREATE FUNCTION public.finish_inventory(_id uuid, _zero_rest boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v public.inventories; it record; have numeric; rt numeric := public.current_rate();
BEGIN
  IF NOT public.is_mgr() THEN RAISE EXCEPTION 'Inventarizatsiyani egasi yoki SEO tasdiqlaydi'; END IF;
  SELECT * INTO v FROM public.inventories WHERE id=_id FOR UPDATE;
  IF v.id IS NULL OR v.status NOT IN ('counting','review') THEN RAISE EXCEPTION 'Hujjat topilmadi yoki allaqachon yopilgan'; END IF;
  IF _zero_rest THEN
    INSERT INTO public.inventory_items(inventory_id,product_id,system_qty,counted_qty,counted_by)
      SELECT _id, s.product_id, s.qty, 0, auth.uid() FROM public.stock s JOIN public.products p ON p.id=s.product_id
      WHERE s.branch_id=v.branch_id AND s.qty<>0 AND (v.group_name IS NULL OR p.group_name=v.group_name)
      ON CONFLICT (inventory_id,product_id) DO NOTHING;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.inventory_items WHERE inventory_id=_id) THEN RAISE EXCEPTION 'Hali hech narsa sanalmagan'; END IF;
  FOR it IN SELECT i.*, p.name, coalesce(c.cost_usd,0)*rt AS cost FROM public.inventory_items i JOIN public.products p ON p.id=i.product_id LEFT JOIN public.product_costs c ON c.product_id=i.product_id WHERE i.inventory_id=_id ORDER BY i.product_id LOOP
    IF it.counted_qty<>it.system_qty THEN
      SELECT qty INTO have FROM public.stock WHERE branch_id=v.branch_id AND product_id=it.product_id FOR UPDATE;
      IF coalesce(have,0) + it.counted_qty - it.system_qty < 0 THEN RAISE EXCEPTION '"%" sanoqdan keyin sotilgan yoki jo''natilgan. Uni qayta sanang', it.name; END IF;
      PERFORM public.add_stock(v.branch_id, it.product_id, it.counted_qty - it.system_qty);
    END IF;
    INSERT INTO public.inventory_item_costs(item_id,cost_uzs) VALUES (it.id,it.cost);
  END LOOP;
  UPDATE public.inventories SET status='posted', posted_at=now(), posted_by=auth.uid(), date=(now() AT TIME ZONE 'Asia/Tashkent')::date WHERE id=_id;
END $fn$;

-- An open count is simply dropped; a posted one is undone by reversing its differences (owner only).
CREATE FUNCTION public.cancel_inventory(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v public.inventories; it record; have numeric;
BEGIN
  SELECT * INTO v FROM public.inventories WHERE id=_id FOR UPDATE;
  IF v.id IS NULL OR v.status='cancelled' THEN RAISE EXCEPTION 'Hujjat topilmadi yoki bekor qilingan'; END IF;
  IF v.status='posted' THEN
    IF NOT public.is_owner() THEN RAISE EXCEPTION 'Tasdiqlangan inventarizatsiyani faqat egasi bekor qiladi'; END IF;
    FOR it IN SELECT i.*, p.name FROM public.inventory_items i JOIN public.products p ON p.id=i.product_id WHERE i.inventory_id=_id AND i.counted_qty<>i.system_qty ORDER BY i.product_id LOOP
      SELECT qty INTO have FROM public.stock WHERE branch_id=v.branch_id AND product_id=it.product_id FOR UPDATE;
      IF coalesce(have,0) - it.counted_qty + it.system_qty < 0 THEN RAISE EXCEPTION 'Bekor qilib bo''lmaydi: "%" qoldig''i yetmaydi', it.name; END IF;
      PERFORM public.add_stock(v.branch_id, it.product_id, it.system_qty - it.counted_qty);
    END LOOP;
  ELSIF NOT (public.is_mgr() OR (v.created_by=auth.uid() AND v.status='counting')) THEN RAISE EXCEPTION 'Ruxsat yo''q';
  END IF;
  UPDATE public.inventories SET status='cancelled' WHERE id=_id;
END $fn$;

-- The old one-step posting overwrote stock and let the counter approve their own shortage.
DROP FUNCTION public.post_inventory(uuid,jsonb,text);

CREATE FUNCTION public.protect_inventory() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
BEGIN
  IF OLD.status='posted' THEN RAISE EXCEPTION 'Tasdiqlangan inventarizatsiya o''chirilmaydi, uni bekor qiling'; END IF;
  RETURN OLD;
END $fn$;
CREATE TRIGGER inventories_protect BEFORE DELETE ON public.inventories FOR EACH ROW EXECUTE FUNCTION public.protect_inventory();

REVOKE ALL ON FUNCTION public.start_inventory(uuid,text,boolean,text), public.count_inventory(uuid,uuid,numeric,boolean), public.submit_inventory(uuid,boolean), public.finish_inventory(uuid,boolean), public.cancel_inventory(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_inventory(uuid,text,boolean,text), public.count_inventory(uuid,uuid,numeric,boolean), public.submit_inventory(uuid,boolean), public.finish_inventory(uuid,boolean), public.cancel_inventory(uuid) TO authenticated;
