ALTER TABLE public.profiles ADD COLUMN phone text;
ALTER TABLE public.profiles ADD COLUMN activated boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX profiles_phone_key ON public.profiles(phone) WHERE phone IS NOT NULL;