CREATE TABLE public.telegram_settings (id int PRIMARY KEY DEFAULT 1 CHECK (id=1), bot_token text, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.telegram_settings TO service_role;
ALTER TABLE public.telegram_settings ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.telegram_channels (key text PRIMARY KEY, chat_id text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.telegram_channels TO service_role;
ALTER TABLE public.telegram_channels ENABLE ROW LEVEL SECURITY;