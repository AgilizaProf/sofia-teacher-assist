-- Só quem paga é PRO (regra do Pedro, 27/12/2026). O PRO concedido pelo
-- painel (admin_grant com granted_by) passa a valer como período grátis:
-- não abre cadernos nem vídeos, e termina em 13/03/2027 como o dos outros.
-- Mesma regra de src/lib/plano/acessoPro.ts e das funções abrir-ficha e
-- abrir-video.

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
      AND s.source = 'mercadopago'
      AND s.status IN ('active', 'canceled')
      AND (s.current_period_end IS NULL OR s.current_period_end > now())
  );
$$;

-- PRO concedido que passava de 13/03/2027 volta para a data da promoção.
UPDATE public.subscriptions
   SET current_period_end = '2027-03-13 23:59:59-03'::timestamptz, updated_at = now()
 WHERE source = 'admin_grant'
   AND granted_by IS NOT NULL
   AND current_period_end > '2027-03-13 23:59:59-03'::timestamptz;
