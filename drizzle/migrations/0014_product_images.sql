ALTER TABLE public.products ADD COLUMN IF NOT EXISTS images text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.products ADD CONSTRAINT products_images_max5 CHECK (cardinality(images) <= 5);
CREATE POLICY "product images read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'product-images' AND public.is_staff());
CREATE POLICY "product images upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'product-images' AND (public.is_owner() OR public.has_erp(ARRAY['warehouse'::erp_role])));
CREATE POLICY "product images delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'product-images' AND public.is_owner());