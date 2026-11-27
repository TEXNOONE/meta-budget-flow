CREATE TABLE public.telegram_targets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key text NOT NULL, chat_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (key, chat_id));
GRANT ALL ON public.telegram_targets TO service_role;
ALTER TABLE public.telegram_targets ENABLE ROW LEVEL SECURITY;
INSERT INTO public.telegram_targets (key, chat_id) SELECT key, chat_id FROM public.telegram_channels ON CONFLICT DO NOTHING;
COMMENT ON TABLE public.telegram_channels IS 'DEPRECATED: replaced by telegram_targets';