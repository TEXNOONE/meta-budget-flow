-- Products and prices in one section: groups, minimum stock, archive, fixed prices, safe price changes.
ALTER TABLE public.products ADD COLUMN archived boolean NOT NULL DEFAULT false, ADD COLUMN group_name text, ADD COLUMN min_qty numeric NOT NULL DEFAULT 0 CHECK (min_qty >= 0);
ALTER TABLE public.product_costs DROP CONSTRAINT product_costs_markup_type_check;
ALTER TABLE public.product_costs ADD CONSTRAINT product_costs_markup_type_check CHECK (markup_type IN ('percent','amount','fixed'));

-- A markup needs a known cost: without one the price used to become 0 (or just the markup).
CREATE OR REPLACE FUNCTION public.apply_markup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c numeric := NEW.cost_usd * public.current_rate();
BEGIN
  IF NEW.markup_type IN ('percent','amount') AND NEW.markup_value > 0 AND NEW.cost_usd > 0 THEN
    UPDATE public.products SET sale_price_uzs = round(CASE WHEN NEW.markup_type='amount' THEN c + NEW.markup_value ELSE c * (1 + NEW.markup_value/100) END)
    WHERE id = NEW.product_id;
  END IF;
  RETURN NEW;
END $$;

-- Change prices of one or many products. Never touches the cost. Saving the same markup again recalculates it at today's rate.
CREATE FUNCTION public.set_product_prices(_items jsonb) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE x jsonb; pid uuid; t text; v numeric; n int := 0;
BEGIN
  IF NOT public.is_owner() THEN RAISE EXCEPTION 'Narxni faqat tashkilot egasi o''zgartiradi'; END IF;
  IF jsonb_typeof(_items) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Tovar tanlanmagan'; END IF;
  FOR x IN SELECT * FROM jsonb_array_elements(_items) LOOP
    pid := (x->>'product_id')::uuid; t := x->>'type'; v := (x->>'value')::numeric;
    IF t IS NULL OR t NOT IN ('percent','amount','fixed') THEN RAISE EXCEPTION 'Narx turi noto''g''ri'; END IF;
    IF v IS NULL OR v <= 0 OR v IN ('NaN'::numeric,'Infinity'::numeric) THEN RAISE EXCEPTION 'Narx yoki ustama noldan katta bo''lsin'; END IF;
    INSERT INTO public.product_costs(product_id,cost_usd,markup_type,markup_value) VALUES (pid,0,t,v)
      ON CONFLICT (product_id) DO UPDATE SET markup_type=t, markup_value=v;
    IF t='fixed' THEN UPDATE public.products SET sale_price_uzs=round(v) WHERE id=pid; END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END $fn$;
REVOKE ALL ON FUNCTION public.set_product_prices(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_product_prices(jsonb) TO authenticated;

CREATE FUNCTION public.protect_product() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF TG_OP='DELETE' THEN
    IF EXISTS (SELECT 1 FROM public.purchase_items WHERE product_id=OLD.id) OR EXISTS (SELECT 1 FROM public.sale_items WHERE product_id=OLD.id)
      OR EXISTS (SELECT 1 FROM public.transfer_items WHERE product_id=OLD.id) OR EXISTS (SELECT 1 FROM public.inventory_items WHERE product_id=OLD.id)
      OR EXISTS (SELECT 1 FROM public.web_order_items WHERE product_id=OLD.id) OR EXISTS (SELECT 1 FROM public.stock WHERE product_id=OLD.id AND qty<>0) THEN
      RAISE EXCEPTION 'Bu tovar hujjatlarda bor, o''chirib bo''lmaydi. Uni arxivga o''tkazing';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.archived AND NOT OLD.archived AND EXISTS (SELECT 1 FROM public.stock WHERE product_id=NEW.id AND qty<>0) THEN
    RAISE EXCEPTION '"%" hali omborda bor, qoldig''i tugagach arxivga o''tkazing', NEW.name;
  END IF;
  RETURN NEW;
END $fn$;
CREATE TRIGGER products_protect BEFORE DELETE OR UPDATE OF archived ON public.products FOR EACH ROW EXECUTE FUNCTION public.protect_product();
