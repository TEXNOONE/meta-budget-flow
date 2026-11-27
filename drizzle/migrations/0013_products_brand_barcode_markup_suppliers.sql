ALTER TABLE public.products ADD COLUMN brand text, ADD COLUMN barcode text;
CREATE UNIQUE INDEX products_barcode_key ON public.products (barcode) WHERE barcode IS NOT NULL;

CREATE OR REPLACE FUNCTION public.gen_barcode() RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b text; s int; i int;
BEGIN
  LOOP
    b := '200' || lpad((floor(random()*1e9))::bigint::text, 9, '0');
    s := 0;
    FOR i IN 1..12 LOOP s := s + substr(b,i,1)::int * CASE WHEN i % 2 = 0 THEN 3 ELSE 1 END; END LOOP;
    b := b || ((10 - s % 10) % 10)::text;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.products WHERE barcode=b);
  END LOOP;
  RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.product_barcode() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  NEW.barcode := nullif(trim(NEW.barcode),'');
  IF NEW.barcode IS NULL THEN NEW.barcode := public.gen_barcode(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER products_barcode BEFORE INSERT OR UPDATE OF barcode ON public.products FOR EACH ROW EXECUTE FUNCTION public.product_barcode();

ALTER TABLE public.product_costs ADD COLUMN markup_type text NOT NULL DEFAULT 'percent' CHECK (markup_type IN ('percent','amount')), ADD COLUMN markup_value numeric NOT NULL DEFAULT 0 CHECK (markup_value >= 0);

CREATE OR REPLACE FUNCTION public.apply_markup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c numeric := NEW.cost_usd * public.current_rate();
BEGIN
  IF NEW.markup_value > 0 OR NEW.markup_type IS DISTINCT FROM 'percent' THEN
    UPDATE public.products SET sale_price_uzs = round(CASE WHEN NEW.markup_type='amount' THEN c + NEW.markup_value ELSE c * (1 + NEW.markup_value/100) END)
    WHERE id = NEW.product_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER product_costs_markup AFTER INSERT OR UPDATE ON public.product_costs FOR EACH ROW EXECUTE FUNCTION public.apply_markup();

ALTER TABLE public.suppliers ADD COLUMN contact_person text, ADD COLUMN email text, ADD COLUMN address text, ADD COLUMN inn text, ADD COLUMN bank_account text, ADD COLUMN payment_terms text;