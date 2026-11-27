CREATE TABLE public.telegram_sections (key text PRIMARY KEY DEFAULT ('s_' || replace(gen_random_uuid()::text,'-','')), label text NOT NULL, report text, sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.telegram_sections TO service_role;
ALTER TABLE public.telegram_sections ENABLE ROW LEVEL SECURITY;
INSERT INTO public.telegram_sections (key,label,report,sort) VALUES
('kun_yakuni','Kun yakuni (barcha filiallar)','kun_yakuni',1),('today','Bugungi savdo','today',2),('month','Oylik hisobot','month',3),
('cash','Kassa balansi','cash',4),('branches','Filial kassalari','branches',5),('purchases','Xarid hujjatlari','purchases',6),
('payroll','Ish haqi tabeli','payroll',7),('stock','Ombor qoldig''i','stock',8);