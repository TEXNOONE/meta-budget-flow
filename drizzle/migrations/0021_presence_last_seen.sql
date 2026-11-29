ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
CREATE OR REPLACE FUNCTION public.touch_presence() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.profiles SET last_seen_at = now() WHERE id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.touch_presence() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.touch_presence() TO authenticated;