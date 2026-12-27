// Quem abre o conteúdo do plano PRO (cadernos prontos e vídeos).
//
// Regra do Pedro (27/12/2026): o app é grátis até 13/03/2027, mas os cadernos
// e os vídeos ficam só no plano PRO, que pode ser comprado a qualquer momento.
//
// No banco, quem está no período grátis aparece como plano "pro" com source
// "admin_grant" (a promoção do cadastro e também o PRO concedido pelo painel,
// que o Pedro trata como período grátis). Isso NÃO abre o conteúdo PRO. Abre:
//   - quem pagou pelo Mercado Pago (ativo, ou cancelado ainda dentro do
//     período pago);
//   - admin, sempre (fora daqui: has_role).
//
// A mesma regra está na função SQL public.tem_pro_pago (migração
// 20261227170000_pro_pago_cadernos_videos.sql), que vale para o bucket dos
// cadernos, e nas funções abrir-ficha e abrir-video. Mudou aqui, mude lá.

export type AssinaturaParaAcesso = {
  plano?: string | null;
  source?: string | null;
  status?: string | null;
  current_period_end?: string | null;
  granted_by?: string | null;
} | null;

export function temProPago(sub: AssinaturaParaAcesso, agora: Date = new Date()): boolean {
  if (!sub || sub.plano !== "pro") return false;
  if (sub.current_period_end) {
    const fim = new Date(sub.current_period_end).getTime();
    if (isNaN(fim) || fim <= agora.getTime()) return false;
  }
  if (sub.source === "mercadopago") {
    // Cancelada continua valendo até o fim do período já pago.
    return sub.status === "active" || sub.status === "canceled";
  }
  return false;
}
