-- Período grátis (cortesia) vence sozinho e vira Plano Free.
--
-- Regra do Pedro (27/12/2026): o app é grátis até 13/03/2027; depois disso,
-- quem não assinar o PRO continua no Plano Free (75 créditos por semana, sem
-- cadernos nem vídeos).
--
-- Antes, nada encerrava a cortesia (source = 'admin_grant'): só as assinaturas
-- do Mercado Pago e os bônus de indicação venciam. Como a conta dos créditos
-- (garantir_creditos_usuario) olha só o plano, quem não assinasse seguiria
-- com os créditos do PRO para sempre. Esta tarefa roda de hora em hora e
-- passa para Free toda cortesia vencida, inclusive os 14 dias de quem se
-- cadastra depois de 13/03 e o bônus de indicação.

CREATE OR REPLACE FUNCTION public.expirar_cortesias()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE n integer;
BEGIN
  UPDATE public.subscriptions
     SET plano = 'free', ciclo = NULL, status = 'expired', updated_at = now()
   WHERE source IN ('admin_grant', 'referral_bonus')
     AND current_period_end IS NOT NULL
     AND current_period_end < now()
     AND plano <> 'free';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.expirar_cortesias() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('expirar_cortesias_hourly')
 WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'expirar_cortesias_hourly');
SELECT cron.schedule('expirar_cortesias_hourly', '5 * * * *', $$ SELECT public.expirar_cortesias(); $$);
