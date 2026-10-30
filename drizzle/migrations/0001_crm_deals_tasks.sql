CREATE TYPE public.deal_stage AS ENUM ('new','contacted','proposal','negotiation','won','lost');
CREATE TYPE public.task_priority AS ENUM ('low','medium','high');
CREATE TYPE public.task_status AS ENUM ('pending','done');

CREATE TABLE public.deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  value numeric NOT NULL DEFAULT 0 CHECK (value >= 0),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  stage public.deal_stage NOT NULL DEFAULT 'new',
  expected_close_date date,
  assigned_to text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX deals_user_idx ON public.deals(user_id);
CREATE INDEX deals_lead_idx ON public.deals(lead_id);
CREATE INDEX deals_client_idx ON public.deals(client_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.deals TO authenticated;
GRANT ALL ON public.deals TO service_role;
ALTER TABLE public.deals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own deals" ON public.deals FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  description text,
  due_at timestamptz,
  priority public.task_priority NOT NULL DEFAULT 'medium',
  status public.task_status NOT NULL DEFAULT 'pending',
  assigned_to text,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  deal_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tasks_user_idx ON public.tasks(user_id);
CREATE INDEX tasks_due_idx ON public.tasks(user_id, due_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own tasks" ON public.tasks FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.crm_validate_relations()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.lead_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.leads WHERE id = NEW.lead_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'Tanlangan lid topilmadi';
  END IF;
  IF NEW.client_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.clients WHERE id = NEW.client_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'Tanlangan mijoz topilmadi';
  END IF;
  IF TG_TABLE_NAME = 'tasks' AND NEW.deal_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.deals WHERE id = NEW.deal_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'Tanlangan bitim topilmadi';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.crm_validate_relations() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER deals_validate BEFORE INSERT OR UPDATE ON public.deals FOR EACH ROW EXECUTE FUNCTION public.crm_validate_relations();
CREATE TRIGGER tasks_validate BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.crm_validate_relations();