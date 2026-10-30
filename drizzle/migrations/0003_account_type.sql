ALTER TABLE public.profiles ADD COLUMN account_type text CHECK (account_type IN ('targetolog','crm'));
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t text := new.raw_user_meta_data->>'account_type';
BEGIN
  IF t NOT IN ('targetolog','crm') THEN t := NULL; END IF;
  INSERT INTO public.profiles (id, email, full_name, account_type)
  VALUES (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), t);
  INSERT INTO public.user_roles (user_id, role) VALUES (new.id, 'user');
  IF lower(new.email) = 'umarovabdulatif@icloud.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (new.id, 'super_admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN new;
END; $$;