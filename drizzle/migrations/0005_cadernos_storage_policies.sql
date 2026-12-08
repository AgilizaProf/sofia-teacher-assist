DROP POLICY IF EXISTS "Cadernos: admin envia" ON storage.objects;
DROP POLICY IF EXISTS "Cadernos: admin troca" ON storage.objects;
DROP POLICY IF EXISTS "Cadernos: admin apaga" ON storage.objects;
DROP POLICY IF EXISTS "Cadernos: quem pode abrir" ON storage.objects;

CREATE POLICY "Cadernos: admin envia"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'cadernos' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Cadernos: admin troca"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'cadernos' AND public.has_role(auth.uid(), 'admin'))
WITH CHECK (bucket_id = 'cadernos' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Cadernos: admin apaga"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'cadernos' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Cadernos: quem pode abrir"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'cadernos'
  AND (
    public.has_role(auth.uid(), 'admin')
    OR (
      now() >= '2027-03-13 00:00:00-03'::timestamptz
      AND EXISTS (
        SELECT 1 FROM public.subscriptions s
        WHERE s.user_id = auth.uid()
          AND s.plano = 'pro'
          AND s.status = 'active'
          AND (s.current_period_end IS NULL OR s.current_period_end > now())
      )
    )
  )
);
