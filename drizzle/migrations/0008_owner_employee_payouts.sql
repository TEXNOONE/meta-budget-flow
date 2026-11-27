ALTER TABLE public.employees ADD COLUMN user_id uuid;
ALTER TABLE public.employees ADD COLUMN is_owner boolean NOT NULL DEFAULT false;
ALTER TABLE public.cash_docs ADD COLUMN employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL;
INSERT INTO public.employees(name, position, user_id, is_owner)
SELECT coalesce(p.full_name, 'Tashkilot egasi'), 'Tashkilot egasi', r.user_id, true
FROM public.user_roles r LEFT JOIN public.profiles p ON p.id = r.user_id
JOIN auth.users u ON u.id = r.user_id
WHERE r.role = 'super_admin' AND lower(u.email) = 'umarovabdulatif@icloud.com';
CREATE OR REPLACE FUNCTION public.protect_owner_employee() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF OLD.is_owner THEN RAISE EXCEPTION 'Tashkilot egasini o''chirib bo''lmaydi'; END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER employees_protect_owner BEFORE DELETE ON public.employees FOR EACH ROW EXECUTE FUNCTION public.protect_owner_employee();