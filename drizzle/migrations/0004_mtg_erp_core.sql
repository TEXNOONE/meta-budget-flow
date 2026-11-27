CREATE TYPE public.erp_role AS ENUM ('seo','warehouse','cashier','branch_manager','accountant');

CREATE TABLE public.branches (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, is_central boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.staff (user_id uuid PRIMARY KEY, role public.erp_role NOT NULL, branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now());

CREATE OR REPLACE FUNCTION public.is_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.has_role(auth.uid(),'super_admin') $$;
CREATE OR REPLACE FUNCTION public.my_role() RETURNS public.erp_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT role FROM public.staff WHERE user_id=auth.uid() $$;
CREATE OR REPLACE FUNCTION public.my_branch() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT branch_id FROM public.staff WHERE user_id=auth.uid() $$;
CREATE OR REPLACE FUNCTION public.is_mgr() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_owner() OR coalesce(public.my_role()='seo',false) $$;
CREATE OR REPLACE FUNCTION public.is_staff() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_owner() OR public.my_role() IS NOT NULL $$;
CREATE OR REPLACE FUNCTION public.has_erp(_r public.erp_role[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_mgr() OR coalesce(public.my_role() = ANY(_r),false) $$;
CREATE OR REPLACE FUNCTION public.can_branch(_b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_mgr() OR public.my_role() IN ('warehouse','accountant') OR public.my_branch()=_b $$;

CREATE TABLE public.exchange_rates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), rate numeric NOT NULL CHECK (rate>0), date date NOT NULL DEFAULT current_date, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, sku text, unit text NOT NULL DEFAULT 'dona', sale_price_uzs numeric NOT NULL DEFAULT 0 CHECK (sale_price_uzs>=0), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.product_costs (product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE, cost_usd numeric NOT NULL DEFAULT 0);
CREATE TABLE public.suppliers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, phone text, notes text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.stock (branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE, product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE, qty numeric NOT NULL DEFAULT 0, PRIMARY KEY (branch_id, product_id));
CREATE TABLE public.purchases (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL, currency text NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD','UZS')), rate numeric NOT NULL DEFAULT 1, total numeric NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted')), date date NOT NULL DEFAULT current_date, note text, created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.purchase_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), purchase_id uuid NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE, product_id uuid NOT NULL REFERENCES public.products(id), qty numeric NOT NULL CHECK (qty>0), price numeric NOT NULL CHECK (price>=0));
CREATE TABLE public.transfers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), from_branch uuid NOT NULL REFERENCES public.branches(id), to_branch uuid NOT NULL REFERENCES public.branches(id), status text NOT NULL DEFAULT 'posted', date date NOT NULL DEFAULT current_date, note text, created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.transfer_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), transfer_id uuid NOT NULL REFERENCES public.transfers(id) ON DELETE CASCADE, product_id uuid NOT NULL REFERENCES public.products(id), qty numeric NOT NULL CHECK (qty>0));
CREATE TABLE public.cash_shifts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), branch_id uuid NOT NULL REFERENCES public.branches(id), opened_by uuid DEFAULT auth.uid(), opened_at timestamptz NOT NULL DEFAULT now(), opening_cash numeric NOT NULL DEFAULT 0, closed_at timestamptz, cash_sales numeric NOT NULL DEFAULT 0, card_sales numeric NOT NULL DEFAULT 0, sales_count int NOT NULL DEFAULT 0, cash_out numeric NOT NULL DEFAULT 0, closing_cash numeric, status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')));
CREATE TABLE public.sales (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), branch_id uuid NOT NULL REFERENCES public.branches(id), shift_id uuid REFERENCES public.cash_shifts(id), total_uzs numeric NOT NULL DEFAULT 0, payment text NOT NULL DEFAULT 'cash' CHECK (payment IN ('cash','card')), created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.sale_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE, product_id uuid NOT NULL REFERENCES public.products(id), qty numeric NOT NULL CHECK (qty>0), price_uzs numeric NOT NULL);
CREATE TABLE public.sale_costs (sale_id uuid PRIMARY KEY REFERENCES public.sales(id) ON DELETE CASCADE, cogs_uzs numeric NOT NULL DEFAULT 0, cogs_usd numeric NOT NULL DEFAULT 0);
CREATE TABLE public.cash_docs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK (kind IN ('in','out')), category text NOT NULL DEFAULT 'boshqa', currency text NOT NULL DEFAULT 'UZS' CHECK (currency IN ('USD','UZS')), amount numeric NOT NULL CHECK (amount>0), branch_id uuid REFERENCES public.branches(id), date date NOT NULL DEFAULT current_date, note text, created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.inventories (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), branch_id uuid NOT NULL REFERENCES public.branches(id), date date NOT NULL DEFAULT current_date, note text, created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.inventory_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), inventory_id uuid NOT NULL REFERENCES public.inventories(id) ON DELETE CASCADE, product_id uuid NOT NULL REFERENCES public.products(id), system_qty numeric NOT NULL, counted_qty numeric NOT NULL);
CREATE TABLE public.employees (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, position text, branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL, daily_rate numeric NOT NULL DEFAULT 0, currency text NOT NULL DEFAULT 'UZS' CHECK (currency IN ('USD','UZS')), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.timesheets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE, month text NOT NULL CHECK (month ~ '^\d{4}-\d{2}$'), days_worked numeric NOT NULL DEFAULT 0, bonus numeric NOT NULL DEFAULT 0, deduction numeric NOT NULL DEFAULT 0, UNIQUE (employee_id, month));
CREATE TABLE public.investments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK (kind IN ('in','spend')), amount_usd numeric NOT NULL CHECK (amount_usd>0), note text, date date NOT NULL DEFAULT current_date, created_at timestamptz NOT NULL DEFAULT now());

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['branches','staff','exchange_rates','products','product_costs','suppliers','stock','purchases','purchase_items','transfers','transfer_items','cash_shifts','sales','sale_items','sale_costs','cash_docs','inventories','inventory_items','employees','timesheets','investments'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "owner update" ON public.%I FOR UPDATE TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner())', t);
    EXECUTE format('CREATE POLICY "owner delete" ON public.%I FOR DELETE TO authenticated USING (public.is_owner())', t);
  END LOOP; END $$;

CREATE POLICY r ON public.branches FOR SELECT TO authenticated USING (public.is_staff());
CREATE POLICY w ON public.branches FOR INSERT TO authenticated WITH CHECK (public.is_mgr());
CREATE POLICY r ON public.staff FOR SELECT TO authenticated USING (user_id=auth.uid() OR public.is_mgr());
CREATE POLICY w ON public.staff FOR INSERT TO authenticated WITH CHECK (public.is_owner());
CREATE POLICY r ON public.exchange_rates FOR SELECT TO authenticated USING (public.is_staff());
CREATE POLICY w ON public.exchange_rates FOR INSERT TO authenticated WITH CHECK (public.has_erp(ARRAY['accountant']::public.erp_role[]));
CREATE POLICY r ON public.products FOR SELECT TO authenticated USING (public.is_staff());
CREATE POLICY w ON public.products FOR INSERT TO authenticated WITH CHECK (public.has_erp(ARRAY['warehouse']::public.erp_role[]));
CREATE POLICY r ON public.product_costs FOR SELECT TO authenticated USING (public.is_mgr());
CREATE POLICY w ON public.product_costs FOR INSERT TO authenticated WITH CHECK (public.is_mgr());
CREATE POLICY r ON public.suppliers FOR SELECT TO authenticated USING (public.is_owner());
CREATE POLICY w ON public.suppliers FOR INSERT TO authenticated WITH CHECK (public.is_mgr());
CREATE POLICY r ON public.stock FOR SELECT TO authenticated USING (public.is_staff());
CREATE POLICY r ON public.purchases FOR SELECT TO authenticated USING (public.is_mgr());
CREATE POLICY w ON public.purchases FOR INSERT TO authenticated WITH CHECK (public.is_mgr());
CREATE POLICY r ON public.purchase_items FOR SELECT TO authenticated USING (public.is_mgr());
CREATE POLICY w ON public.purchase_items FOR INSERT TO authenticated WITH CHECK (public.is_mgr() AND EXISTS (SELECT 1 FROM public.purchases p WHERE p.id=purchase_id AND p.status='draft'));
CREATE POLICY r ON public.transfers FOR SELECT TO authenticated USING (public.can_branch(to_branch) OR public.can_branch(from_branch));
CREATE POLICY r ON public.transfer_items FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.transfers x WHERE x.id=transfer_id AND (public.can_branch(x.to_branch) OR public.can_branch(x.from_branch))));
CREATE POLICY r ON public.cash_shifts FOR SELECT TO authenticated USING (public.can_branch(branch_id));
CREATE POLICY r ON public.sales FOR SELECT TO authenticated USING (public.can_branch(branch_id));
CREATE POLICY r ON public.sale_items FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.sales s WHERE s.id=sale_id AND public.can_branch(s.branch_id)));
CREATE POLICY r ON public.sale_costs FOR SELECT TO authenticated USING (public.is_mgr());
CREATE POLICY r ON public.cash_docs FOR SELECT TO authenticated USING (public.has_erp(ARRAY['accountant']::public.erp_role[]) OR (branch_id IS NOT NULL AND branch_id=public.my_branch() AND public.my_role() IN ('branch_manager','cashier')));
CREATE POLICY w ON public.cash_docs FOR INSERT TO authenticated WITH CHECK (public.has_erp(ARRAY['accountant']::public.erp_role[]) OR (branch_id=public.my_branch() AND public.my_role() IN ('branch_manager','cashier')));
CREATE POLICY r ON public.inventories FOR SELECT TO authenticated USING (public.can_branch(branch_id));
CREATE POLICY r ON public.inventory_items FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.inventories i WHERE i.id=inventory_id AND public.can_branch(i.branch_id)));
CREATE POLICY r ON public.employees FOR SELECT TO authenticated USING (public.has_erp(ARRAY['accountant']::public.erp_role[]));
CREATE POLICY w ON public.employees FOR INSERT TO authenticated WITH CHECK (public.has_erp(ARRAY['accountant']::public.erp_role[]));
CREATE POLICY r ON public.timesheets FOR SELECT TO authenticated USING (public.has_erp(ARRAY['accountant']::public.erp_role[]));
CREATE POLICY w ON public.timesheets FOR INSERT TO authenticated WITH CHECK (public.has_erp(ARRAY['accountant']::public.erp_role[]));
CREATE POLICY r ON public.investments FOR SELECT TO authenticated USING (public.is_mgr());
CREATE POLICY w ON public.investments FOR INSERT TO authenticated WITH CHECK (public.is_mgr());

-- SEO sees supplier names only
CREATE OR REPLACE FUNCTION public.supplier_names() RETURNS TABLE(id uuid, name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT id, name FROM public.suppliers WHERE public.is_mgr() ORDER BY name $$;

CREATE OR REPLACE FUNCTION public.current_rate() RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT coalesce((SELECT rate FROM public.exchange_rates ORDER BY date DESC, created_at DESC LIMIT 1), 12800) $$;

CREATE OR REPLACE FUNCTION public.central_branch() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT id FROM public.branches WHERE is_central ORDER BY created_at LIMIT 1 $$;

CREATE OR REPLACE FUNCTION public.add_stock(_b uuid, _p uuid, _q numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.stock(branch_id,product_id,qty) VALUES (_b,_p,_q) ON CONFLICT (branch_id,product_id) DO UPDATE SET qty = public.stock.qty + _q;
  IF (SELECT qty FROM public.stock WHERE branch_id=_b AND product_id=_p) < 0 THEN RAISE EXCEPTION 'Qoldiq yetarli emas'; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.add_stock(uuid,uuid,numeric) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.post_purchase(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.purchases; it record; c uuid; old_q numeric; old_c numeric; unit_usd numeric; tot numeric := 0;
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
  UPDATE public.purchases SET status='posted', total=tot WHERE id=_id;
  INSERT INTO public.cash_docs(kind,category,currency,amount,note) VALUES ('out','xarid',p.currency,tot,'Xarid hujjati');
END $$;

CREATE OR REPLACE FUNCTION public.make_transfer(_from uuid, _to uuid, _items jsonb, _note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tid uuid; it jsonb;
BEGIN
  IF NOT public.has_erp(ARRAY['warehouse']::public.erp_role[]) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF _from=_to THEN RAISE EXCEPTION 'Bir xil ombor'; END IF;
  INSERT INTO public.transfers(from_branch,to_branch,note) VALUES (_from,_to,_note) RETURNING id INTO tid;
  FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    INSERT INTO public.transfer_items(transfer_id,product_id,qty) VALUES (tid,(it->>'product_id')::uuid,(it->>'qty')::numeric);
    PERFORM public.add_stock(_from,(it->>'product_id')::uuid,-(it->>'qty')::numeric);
    PERFORM public.add_stock(_to,(it->>'product_id')::uuid,(it->>'qty')::numeric);
  END LOOP;
  RETURN tid;
END $$;

CREATE OR REPLACE FUNCTION public.open_shift(_b uuid, _opening numeric) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sid uuid;
BEGIN
  IF NOT (public.is_mgr() OR (public.my_branch()=_b AND public.my_role() IN ('cashier','branch_manager'))) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF EXISTS (SELECT 1 FROM public.cash_shifts WHERE branch_id=_b AND status='open') THEN RAISE EXCEPTION 'Smena allaqachon ochiq'; END IF;
  INSERT INTO public.cash_shifts(branch_id,opening_cash) VALUES (_b,coalesce(_opening,0)) RETURNING id INTO sid;
  RETURN sid;
END $$;

CREATE OR REPLACE FUNCTION public.create_sale(_b uuid, _items jsonb, _payment text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sid uuid; shid uuid; it jsonb; tot numeric := 0; cost numeric := 0; r numeric := public.current_rate(); pr numeric; q numeric;
BEGIN
  IF NOT (public.is_mgr() OR (public.my_branch()=_b AND public.my_role() IN ('cashier','branch_manager'))) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  SELECT id INTO shid FROM public.cash_shifts WHERE branch_id=_b AND status='open' LIMIT 1;
  IF shid IS NULL THEN RAISE EXCEPTION 'Avval smenani oching'; END IF;
  INSERT INTO public.sales(branch_id,shift_id,payment) VALUES (_b,shid,_payment) RETURNING id INTO sid;
  FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    q := (it->>'qty')::numeric; pr := (it->>'price')::numeric;
    IF q<=0 OR pr<0 THEN RAISE EXCEPTION 'Noto''g''ri miqdor'; END IF;
    INSERT INTO public.sale_items(sale_id,product_id,qty,price_uzs) VALUES (sid,(it->>'product_id')::uuid,q,pr);
    PERFORM public.add_stock(_b,(it->>'product_id')::uuid,-q);
    tot := tot + q*pr;
    cost := cost + q*coalesce((SELECT cost_usd FROM public.product_costs WHERE product_id=(it->>'product_id')::uuid),0);
  END LOOP;
  IF tot<=0 THEN RAISE EXCEPTION 'Chek bo''sh'; END IF;
  UPDATE public.sales SET total_uzs=tot WHERE id=sid;
  INSERT INTO public.sale_costs(sale_id,cogs_usd,cogs_uzs) VALUES (sid,cost,cost*r);
  RETURN sid;
END $$;

CREATE OR REPLACE FUNCTION public.close_shift(_id uuid, _closing numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.cash_shifts;
BEGIN
  SELECT * INTO s FROM public.cash_shifts WHERE id=_id FOR UPDATE;
  IF s.id IS NULL OR s.status<>'open' THEN RAISE EXCEPTION 'Smena topilmadi'; END IF;
  IF NOT (public.is_mgr() OR (public.my_branch()=s.branch_id AND public.my_role() IN ('cashier','branch_manager'))) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  UPDATE public.cash_shifts SET status='closed', closed_at=now(), closing_cash=_closing,
    cash_sales=(SELECT coalesce(sum(total_uzs),0) FROM public.sales WHERE shift_id=_id AND payment='cash'),
    card_sales=(SELECT coalesce(sum(total_uzs),0) FROM public.sales WHERE shift_id=_id AND payment='card'),
    sales_count=(SELECT count(*) FROM public.sales WHERE shift_id=_id),
    cash_out=(SELECT coalesce(sum(amount),0) FROM public.cash_docs WHERE branch_id=s.branch_id AND kind='out' AND currency='UZS' AND created_at>=s.opened_at)
  WHERE id=_id;
END $$;

CREATE OR REPLACE FUNCTION public.post_inventory(_b uuid, _items jsonb, _note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE iid uuid; it jsonb; sq numeric;
BEGIN
  IF NOT (public.has_erp(ARRAY['warehouse']::public.erp_role[]) OR (public.my_branch()=_b AND public.my_role()='branch_manager')) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  INSERT INTO public.inventories(branch_id,note) VALUES (_b,_note) RETURNING id INTO iid;
  FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    SELECT coalesce((SELECT qty FROM public.stock WHERE branch_id=_b AND product_id=(it->>'product_id')::uuid),0) INTO sq;
    INSERT INTO public.inventory_items(inventory_id,product_id,system_qty,counted_qty) VALUES (iid,(it->>'product_id')::uuid,sq,(it->>'counted')::numeric);
    INSERT INTO public.stock(branch_id,product_id,qty) VALUES (_b,(it->>'product_id')::uuid,(it->>'counted')::numeric)
      ON CONFLICT (branch_id,product_id) DO UPDATE SET qty=EXCLUDED.qty;
  END LOOP;
  RETURN iid;
END $$;

-- Investments mirror into cash flow (USD)
CREATE OR REPLACE FUNCTION public.investment_cash() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.cash_docs(kind,category,currency,amount,date,note) VALUES (CASE WHEN NEW.kind='in' THEN 'in' ELSE 'out' END,'investitsiya','USD',NEW.amount_usd,NEW.date,NEW.note);
  RETURN NEW;
END $$;
CREATE TRIGGER investments_cash AFTER INSERT ON public.investments FOR EACH ROW EXECUTE FUNCTION public.investment_cash();

-- Owner can read all profiles to assign roles (existing policy covers super_admin)
INSERT INTO public.branches(name,is_central) VALUES ('Markaziy ombor', true);

COMMENT ON TABLE public.leads IS 'DEPRECATED: targetolog/CRM removed, replaced by MTG ERP';
COMMENT ON TABLE public.clients IS 'DEPRECATED: targetolog/CRM removed, replaced by MTG ERP';
COMMENT ON TABLE public.deals IS 'DEPRECATED: targetolog/CRM removed, replaced by MTG ERP';
COMMENT ON TABLE public.tasks IS 'DEPRECATED: targetolog/CRM removed, replaced by MTG ERP';
COMMENT ON TABLE public.team_members IS 'DEPRECATED: targetolog/CRM removed, replaced by MTG ERP';
COMMENT ON TABLE public.meta_connections IS 'DEPRECATED: Meta integration removed';
COMMENT ON TABLE public.meta_oauth_states IS 'DEPRECATED: Meta integration removed';
COMMENT ON COLUMN public.profiles.account_type IS 'DEPRECATED: targetolog/CRM account type no longer used';