-- Full audit fixes: online-order permissions, till money of online orders, payroll rates, tighter rights.

-- 1) Stock errors name the product.
CREATE OR REPLACE FUNCTION public.add_stock(_b uuid,_p uuid,_q numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE left_qty numeric;
BEGIN
  INSERT INTO public.stock(branch_id,product_id,qty) VALUES (_b,_p,_q) ON CONFLICT (branch_id,product_id) DO UPDATE SET qty = public.stock.qty + _q RETURNING qty INTO left_qty;
  IF left_qty < 0 THEN
    RAISE EXCEPTION 'Qoldiq yetarli emas: "%" — omborda % ta bor', (SELECT name FROM public.products WHERE id=_p), trim_scale(left_qty-_q);
  END IF;
END $$;

-- 2) Transfers: checked input, one row per product, always locked in the same order.
CREATE OR REPLACE FUNCTION public.make_transfer(_from uuid,_to uuid,_items jsonb,_note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tid uuid; it record; n int := 0;
BEGIN
  IF NOT public.has_erp(ARRAY['warehouse']::public.erp_role[]) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF (SELECT count(*) FROM public.branches WHERE id IN (_from,_to))<>2 THEN RAISE EXCEPTION 'Qayerdan va qayerga jo''natishni tanlang (ikkita har xil ombor)'; END IF;
  INSERT INTO public.transfers(from_branch,to_branch,note) VALUES (_from,_to,_note) RETURNING id INTO tid;
  FOR it IN SELECT (x->>'product_id')::uuid pid, sum((x->>'qty')::numeric) q, bool_or(coalesce((x->>'qty')::numeric,0)<=0 OR (x->>'qty')::numeric='NaN'::numeric) bad FROM jsonb_array_elements(_items) x GROUP BY 1 ORDER BY 1 LOOP
    IF it.bad OR it.pid IS NULL THEN RAISE EXCEPTION 'Tovar soni noto''g''ri'; END IF;
    INSERT INTO public.transfer_items(transfer_id,product_id,qty) VALUES (tid,it.pid,it.q);
    PERFORM public.add_stock(_from,it.pid,-it.q);
    PERFORM public.add_stock(_to,it.pid,it.q);
    n := n+1;
  END LOOP;
  IF n=0 THEN RAISE EXCEPTION 'Tovar tanlanmagan'; END IF;
  RETURN tid;
END $$;

-- 3) Online orders. For a shop customer my_branch()/my_role() are NULL, so the old "IF NOT (...)" was NULL and let them through.
CREATE OR REPLACE FUNCTION public.can_sell(_b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT coalesce(public.is_mgr(),false) OR coalesce(public.my_branch()=_b AND public.my_role() IN ('cashier','branch_manager'),false) $$;

CREATE OR REPLACE FUNCTION public.confirm_web_order(_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.web_orders; sid uuid; it record; cost numeric := 0; r numeric := public.current_rate();
BEGIN
  SELECT * INTO o FROM public.web_orders WHERE id=_id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Buyurtma topilmadi'; END IF;
  IF NOT public.can_sell(o.branch_id) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF o.status<>'new' THEN RAISE EXCEPTION 'Buyurtma allaqachon ko''rilgan'; END IF;
  INSERT INTO public.sales(branch_id,shift_id,payment,total_uzs,created_by,cashier_name) VALUES (o.branch_id,NULL,'cash',o.total_uzs,auth.uid(),(SELECT full_name FROM public.profiles WHERE id=auth.uid())) RETURNING id INTO sid;
  FOR it IN SELECT product_id,qty,price_uzs FROM public.web_order_items WHERE order_id=_id ORDER BY product_id LOOP
    INSERT INTO public.sale_items(sale_id,product_id,qty,price_uzs,list_price) VALUES (sid,it.product_id,it.qty,it.price_uzs,it.price_uzs);
    PERFORM public.add_stock(o.branch_id,it.product_id,-it.qty);
    cost := cost + it.qty*coalesce((SELECT cost_usd FROM public.product_costs WHERE product_id=it.product_id),0);
  END LOOP;
  INSERT INTO public.sale_costs(sale_id,cogs_usd,cogs_uzs) VALUES (sid,cost,cost*r);
  UPDATE public.web_orders SET status='confirmed', sale_id=sid, updated_at=now() WHERE id=_id;
  RETURN sid;
END $$;

-- The customer pays on delivery: only then does the money enter the open till (before, it entered no till at all).
CREATE OR REPLACE FUNCTION public.deliver_web_order(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.web_orders; shid uuid;
BEGIN
  SELECT * INTO o FROM public.web_orders WHERE id=_id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Buyurtma topilmadi'; END IF;
  IF NOT public.can_sell(o.branch_id) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF o.status<>'confirmed' THEN RAISE EXCEPTION 'Avval buyurtmani tasdiqlang'; END IF;
  SELECT id INTO shid FROM public.cash_shifts WHERE branch_id=o.branch_id AND status='open' FOR SHARE;
  IF shid IS NULL THEN RAISE EXCEPTION 'Avval POS kassada smenani oching: mijoz to''lagan pul shu kassaga yoziladi'; END IF;
  UPDATE public.sales SET shift_id=shid WHERE id=o.sale_id AND shift_id IS NULL;
  UPDATE public.web_orders SET status='delivered', updated_at=now() WHERE id=_id;
END $$;

-- Staff may also cancel a confirmed order that was never handed over: goods return to stock, the sale is undone.
CREATE OR REPLACE FUNCTION public.cancel_web_order(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.web_orders; it record; seller boolean;
BEGIN
  SELECT * INTO o FROM public.web_orders WHERE id=_id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Buyurtma topilmadi'; END IF;
  seller := public.can_sell(o.branch_id);
  IF NOT (seller OR coalesce(o.customer_id=auth.uid(),false)) THEN RAISE EXCEPTION 'Ruxsat yo''q'; END IF;
  IF o.status='confirmed' AND seller THEN
    IF EXISTS (SELECT 1 FROM public.sales WHERE return_of=o.sale_id) THEN RAISE EXCEPTION 'Bu buyurtma bo''yicha tovar qaytarilgan, uni bekor qilib bo''lmaydi'; END IF;
    FOR it IN SELECT product_id,qty FROM public.sale_items WHERE sale_id=o.sale_id ORDER BY product_id LOOP PERFORM public.add_stock(o.branch_id,it.product_id,it.qty); END LOOP;
    DELETE FROM public.sales WHERE id=o.sale_id;
  ELSIF o.status<>'new' THEN RAISE EXCEPTION 'Tasdiqlangan buyurtmani bekor qilib bo''lmaydi. Do''konga murojaat qiling';
  END IF;
  UPDATE public.web_orders SET status='cancelled', updated_at=now() WHERE id=_id;
END $$;

-- An order still on its way has no money in the till, so it cannot be refunded from it.
CREATE OR REPLACE FUNCTION public.guard_web_return() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.web_orders WHERE sale_id=NEW.return_of AND status='confirmed') THEN RAISE EXCEPTION 'Bu onlayn buyurtma hali topshirilmagan. Uni «Onlayn zakaz» bo''limida bekor qiling'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sales_web_return ON public.sales;
CREATE TRIGGER sales_web_return BEFORE INSERT ON public.sales FOR EACH ROW WHEN (NEW.return_of IS NOT NULL) EXECUTE FUNCTION public.guard_web_return();

-- 4) Till staff write only their own simple till documents: no supplier, purchase, salary or central links, no back-dating.
DROP POLICY IF EXISTS "w" ON public.cash_docs;
CREATE POLICY "w" ON public.cash_docs FOR INSERT TO authenticated WITH CHECK (
  public.has_erp(ARRAY['accountant']::public.erp_role[]) OR (
    branch_id=public.my_branch() AND public.my_role() IN ('branch_manager','cashier') AND created_by=auth.uid() AND created_at>now()-interval '1 minute'
    AND supplier_id IS NULL AND purchase_id IS NULL AND employee_id IS NULL AND receipt_id IS NULL AND investment_id IS NULL AND transfer_id IS NULL
    AND category NOT IN ('xarid','ish haqi','investitsiya','ko''chirish')));

-- 5) People may edit only their own name and email, not phone/activation (those decide who can sign in).
REVOKE UPDATE ON public.profiles FROM anon, authenticated;
GRANT UPDATE(full_name,email) ON public.profiles TO authenticated;

-- 6) Payroll. The rate is remembered per month, so a raise does not change the profit of past months.
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;
ALTER TABLE public.timesheets ADD COLUMN IF NOT EXISTS daily_rate numeric;
UPDATE public.timesheets t SET daily_rate=e.daily_rate FROM public.employees e WHERE e.id=t.employee_id AND t.daily_rate IS NULL;
ALTER TABLE public.employees DROP CONSTRAINT IF EXISTS employees_rate_ok;
ALTER TABLE public.employees ADD CONSTRAINT employees_rate_ok CHECK (daily_rate>=0 AND daily_rate<'Infinity'::numeric) NOT VALID;
ALTER TABLE public.timesheets DROP CONSTRAINT IF EXISTS timesheets_ok;
ALTER TABLE public.timesheets ADD CONSTRAINT timesheets_ok CHECK (days_worked BETWEEN 0 AND 31 AND bonus>=0 AND deduction>=0 AND bonus<'Infinity'::numeric AND deduction<'Infinity'::numeric AND coalesce(daily_rate,0)>=0) NOT VALID;

CREATE OR REPLACE FUNCTION public.timesheet_rate() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.daily_rate IS NULL OR NOT public.is_owner() THEN NEW.daily_rate := (SELECT daily_rate FROM public.employees WHERE id=NEW.employee_id); END IF;
  ELSIF NEW.daily_rate IS DISTINCT FROM OLD.daily_rate AND NOT public.is_owner() THEN NEW.daily_rate := OLD.daily_rate;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS timesheets_rate ON public.timesheets;
CREATE TRIGGER timesheets_rate BEFORE INSERT OR UPDATE ON public.timesheets FOR EACH ROW EXECUTE FUNCTION public.timesheet_rate();

-- Deleting an employee used to wipe their past salaries and so raise the profit of closed months.
CREATE OR REPLACE FUNCTION public.protect_owner_employee() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF OLD.is_owner THEN RAISE EXCEPTION 'Tashkilot egasini o''chirib bo''lmaydi'; END IF;
  IF EXISTS (SELECT 1 FROM public.timesheets WHERE employee_id=OLD.id) OR EXISTS (SELECT 1 FROM public.cash_docs WHERE employee_id=OLD.id) THEN RAISE EXCEPTION 'Bu xodimning ish haqi tarixi bor, uni faqat arxivga olish mumkin'; END IF;
  RETURN OLD;
END $$;

-- 7) "Today" of a document is the Tashkent day (the server clock is 5 hours behind).
DO $$ DECLARE c record; BEGIN
  FOR c IN SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND data_type='date' AND upper(column_default) LIKE '%CURRENT_DATE%' AND table_name IN ('transfers','cash_docs','exchange_rates','investments','inventories','purchases') LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT ((now() AT TIME ZONE ''Asia/Tashkent'')::date)',c.table_name,c.column_name);
  END LOOP;
END $$;

-- 8) Visitors who are not signed in may call none of our functions.
DO $$ DECLARE f record; BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, has_function_privilege('authenticated',p.oid,'EXECUTE') AS usr, p.prorettype='trigger'::regtype AS trg
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f' AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid=p.oid AND d.deptype='e') LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon',f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.sig);
    IF f.usr AND NOT f.trg THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.sig); END IF;
  END LOOP;
END $$;
