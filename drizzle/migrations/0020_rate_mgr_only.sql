DROP POLICY IF EXISTS "w" ON public.exchange_rates;
CREATE POLICY "w" ON public.exchange_rates FOR INSERT TO authenticated WITH CHECK (public.is_mgr());