-- Suppliers: groups, archive instead of delete, reconciliation statement, and payments that stay in step with purchases.
ALTER TABLE public.suppliers ADD COLUMN archived boolean NOT NULL DEFAULT false, ADD COLUMN group_name text;

DROP FUNCTION public.supplier_names();
CREATE FUNCTION public.supplier_names() RETURNS TABLE(id uuid, name text, archived boolean, group_name text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT id, name, archived, group_name FROM public.suppliers WHERE public.is_mgr() ORDER BY name $$;
GRANT EXECUTE ON FUNCTION public.supplier_names() TO authenticated;

-- Deleting a supplier used to null supplier_id on its documents, so the debt vanished from every report.
CREATE FUNCTION public.protect_supplier() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF EXISTS (SELECT 1 FROM public.purchases WHERE supplier_id=OLD.id) OR EXISTS (SELECT 1 FROM public.cash_docs WHERE supplier_id=OLD.id) THEN
    RAISE EXCEPTION 'Bu ta''minotchida hujjatlar bor, o''chirib bo''lmaydi. Uni arxivga o''tkazing';
  END IF;
  RETURN OLD;
END $fn$;
CREATE TRIGGER suppliers_protect BEFORE DELETE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.protect_supplier();

-- purchases.paid mirrors the cash document made on receipt; deleting that document must undo it.
CREATE FUNCTION public.cash_doc_deleted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  UPDATE public.purchases SET paid = CASE WHEN OLD.kind='out' THEN greatest(0, coalesce(paid,total) - OLD.amount) ELSE coalesce(paid,0) + OLD.amount END
    WHERE id = OLD.purchase_id;
  RETURN OLD;
END $fn$;
CREATE TRIGGER cash_docs_purchase_paid AFTER DELETE ON public.cash_docs FOR EACH ROW
  WHEN (OLD.purchase_id IS NOT NULL AND OLD.supplier_id IS NULL) EXECUTE FUNCTION public.cash_doc_deleted();

-- Everything that changes the balance with a supplier. Sum of delta = supplier_balances().balance (>0 we owe).
CREATE FUNCTION public.supplier_statement(_supplier uuid)
 RETURNS TABLE(date date, created_at timestamptz, kind text, number bigint, purchase_id uuid, currency text, delta numeric, note text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT * FROM (
    SELECT p.date, coalesce(p.posted_at,p.created_at) AS created_at, 'purchase'::text AS kind, p.number, p.id, p.currency, p.total, p.note FROM public.purchases p WHERE p.supplier_id=_supplier AND p.status='posted'
    UNION ALL
    SELECT p.date, coalesce(p.posted_at,p.created_at) + interval '1 millisecond', CASE WHEN p.status='posted' THEN 'payment' ELSE 'credit' END, p.number, p.id, p.currency, -coalesce(p.paid,p.total), NULL
      FROM public.purchases p WHERE p.supplier_id=_supplier AND p.status IN ('posted','cancelled') AND coalesce(p.paid,p.total)<>0
    UNION ALL
    SELECT d.date, d.created_at, CASE WHEN d.kind='out' THEN 'payment' ELSE 'refund' END, p.number, d.purchase_id, d.currency, CASE WHEN d.kind='out' THEN -d.amount ELSE d.amount END, d.note
      FROM public.cash_docs d LEFT JOIN public.purchases p ON p.id=d.purchase_id WHERE d.supplier_id=_supplier
  ) x WHERE public.is_mgr() ORDER BY 1, 2
$$;
REVOKE ALL ON FUNCTION public.supplier_statement(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supplier_statement(uuid) TO authenticated;
