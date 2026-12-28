-- Cadernos (e, depois, vídeos) só no plano PRO, a qualquer momento.
--
-- Regra do Pedro (27/12/2026): o app é grátis até 13/03/2027, mas os cadernos
-- e os vídeos ficam só no plano PRO, que pode ser comprado a qualquer momento.
--
-- Antes: o bucket "cadernos" abria só a partir de 13/03/2027 para quem tivesse
-- plano "pro" ativo, e no período grátis todo mundo aparece como "pro"
-- (admin_grant da promoção). Agora:
--   - não há mais data: quem tem PRO pago abre hoje;
--   - o período grátis (admin_grant com granted_by vazio) não abre;
--   - PRO dado por um admin (granted_by preenchido) abre;
--   - assinatura do Mercado Pago cancelada vale até o fim do período pago.
-- A mesma regra está em src/lib/plano/acessoPro.ts e nas funções abrir-ficha
-- e abrir-video. Mudou aqui, mude lá.

CREATE OR REPLACE FUNCTION public.tem_pro_pago(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.user_id = _user_id
      AND s.plano = 'pro'
      AND (s.current_period_end IS NULL OR s.current_period_end > now())
      AND (
        (s.source = 'mercadopago' AND s.status IN ('active', 'canceled'))
        OR (s.source = 'admin_grant' AND s.status = 'active' AND s.granted_by IS NOT NULL)
      )
  );
$$;

REVOKE ALL ON FUNCTION public.tem_pro_pago(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tem_pro_pago(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Cadernos: quem pode abrir" ON storage.objects;

CREATE POLICY "Cadernos: quem pode abrir"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'cadernos'
  AND (
    public.has_role(auth.uid(), 'admin')
    OR public.tem_pro_pago(auth.uid())
  )
);
