import { supabase } from "@/integrations/supabase/client";
import { ehRobo } from "@/lib/origemLanding";
// Catálogo central de eventos — use sempre estas constantes em vez de strings soltas.
// Isso garante consistência nos nomes e facilita buscas no Admin.
export const EVENTOS = {
  AUTH_SIGNUP: "auth_signup",
  AUTH_LOGIN: "auth_login",
  AUTH_LOGOUT: "auth_logout",

  TURMA_CRIADA: "turma_criada",
  ALUNO_CRIADO: "aluno_criado",

  TRILHA_GERADA: "trilha_gerada",
  PLANO_AULA_GERADO: "plano_aula_gerado",
  PLANO_AULA_SALVO: "plano_aula_salvo",
  ATIVIDADE_GERADA: "atividade_gerada",
  ATIVIDADE_PCD_GERADA: "atividade_pcd_gerada",
  ROTEIRO_EI_GERADO: "roteiro_ei_gerado",
  PEI_CRIADO: "pei_criado",
  PEI_ATUALIZADO: "pei_atualizado",
  PARECER_INCLUSAO_GERADO: "parecer_inclusao_gerado",
  RELATORIO_GERADO: "relatorio_gerado",
  CURRICULO_MUNICIPAL_UPLOAD: "curriculo_municipal_upload",
  AGENDA_EVENTO_CRIADO: "agenda_evento_criado",
  SOFIA_CHAT_MENSAGEM: "sofia_chat_mensagem",

  // Uso das telas (Admin > Uso e IA > Mapa de uso).
  IA_RESULTADO: "ia_resultado",
  USO_PARTE: "uso_parte",
  USO_CLIQUE: "uso_clique",
  AJUSTE: "ajuste",

  DOCUMENTO_EXPORTADO: "documento_exportado",
  DOCUMENTO_VISUALIZADO: "documento_visualizado",
  CREDITOS_INSUFICIENTES: "creditos_insuficientes",
  UPGRADE_CLICK: "upgrade_click",
  SOFIA_CARD_TOGGLED: "sofia_card_toggled",
  IA_FALHA: "ia_falha",
  SOFIA_FEEDBACK: "sofia_feedback",
  ONBOARDING_ETAPA: "onboarding_etapa",
  BUSCA_REALIZADA: "busca_realizada",
  FILTRO_APLICADO: "filtro_aplicado",
  FORM_ABANDONADO: "form_abandonado",
  SESSAO_INICIADA: "sessao_iniciada",
  COMPARTILHAMENTO: "compartilhamento",
  FIRST_VALUE_EVENT: "first_value_event",
} as const;

function uaInfo() {
  if (typeof navigator === "undefined") return { device_type: "desktop" as const, os: "", browser: "", ua: "" };
  const ua = navigator.userAgent || "";
  const mobile = /Mobi|Android|iPhone/i.test(ua);
  const tablet = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobi/i.test(ua));
  const device_type: "mobile" | "tablet" | "desktop" = tablet ? "tablet" : mobile ? "mobile" : "desktop";
  let os = "Other";
  if (/Windows/i.test(ua)) os = "Windows";
  // iPhone e iPad antes de Mac: eles se anunciam "like Mac OS X" e entravam como macOS.
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";
  let browser = "Other";
  // Navegador de dentro do Instagram e do Facebook: é onde o login mais dá problema.
  if (/Instagram/i.test(ua)) browser = "Instagram";
  else if (/FBAN|FBAV|FB_IAB/i.test(ua)) browser = "Facebook";
  else if (/Edg\//.test(ua)) browser = "Edge";
  else if (/OPR\//.test(ua)) browser = "Opera";
  else if (/Chrome\/|CriOS/.test(ua)) browser = "Chrome";
  else if (/Safari\//.test(ua)) browser = "Safari";
  else if (/Firefox\/|FxiOS/.test(ua)) browser = "Firefox";
  return { device_type, os, browser, ua };
}

function sessionId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    let id = sessionStorage.getItem("agp_session_id");
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem("agp_session_id", id);
    }
    return id;
  } catch { return "anon"; }
}

export async function trackPageVisit(route: string) {
  if (typeof window === "undefined") return;
  // Robôs e testes automáticos não são visita: inflavam "Quem virou cliente".
  if (ehRobo()) return;
  try {
    const { device_type, os, browser, ua } = uaInfo();
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("page_visits").insert({
      session_id: sessionId(),
      user_id: user?.id ?? null,
      route,
      referrer: document.referrer || null,
      device_type,
      os,
      browser,
      viewport_w: window.innerWidth,
      viewport_h: window.innerHeight,
      is_login_page: route.startsWith("/auth"),
      user_agent: ua,
    });
  } catch { /* ignore */ }
}

// ---- O que um evento pode levar ----
// O registro de uso guarda só o que é do próprio app: o nome do evento e, nos
// detalhes, código do catálogo (letras minúsculas, números e _ . : -), número
// ou sim/não. Texto digitado por quem usa (nome, turma, título, tema) não
// entra, nem resumido: quem chama manda a categoria, nunca o texto.
// Chave nova só entra em DETALHES se o valor dela for um desses três.
const CODIGO = /^[a-z0-9][a-z0-9_.:-]{0,59}$/;
const CODIGO_DE_CONTA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DETALHES = new Set([
  // entrada no app
  "provider",
  "origem",
  "origin",
  // o que foi criado ou gerado
  "modo",
  "tipo",
  "formato",
  "tem_pei",
  "num_registros",
  "semanas",
  "semana",
  "arquivo_bytes",
  "ordem",
  // créditos e planos
  "custo_acao",
  "saldo_atual",
  "faltam",
  "code",
  "motivo",
  // uso das telas
  "ferramenta",
  "ok",
  "erro",
  "ms",
  "parte",
  "alvo",
  "o_que",
]);

/** Etiquetas de campanha do link que trouxe a pessoa. Só a conta nova leva. */
const CAMPANHA = ["lp", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "em"];

/** O uso das telas só é anotado para quem está com a conta aberta. */
const SO_COM_CONTA = new Set<string>([
  EVENTOS.IA_RESULTADO,
  EVENTOS.USO_PARTE,
  EVENTOS.USO_CLIQUE,
  EVENTOS.DOCUMENTO_EXPORTADO,
  EVENTOS.AJUSTE,
]);

export type DetalheDoEvento = string | number | boolean | Record<string, string>;

function campanha(valor: unknown): Record<string, string> | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const o: Record<string, string> = {};
  for (const campo of CAMPANHA) {
    const v = (valor as Record<string, unknown>)[campo];
    if (typeof v === "string" && v) o[campo] = v.slice(0, 200);
  }
  return Object.keys(o).length ? o : null;
}

/** Os detalhes de um evento, só com o que o registro de uso pode guardar. */
export function limparDetalhes(
  evento: string,
  detalhes: Record<string, unknown> | null | undefined,
): Record<string, DetalheDoEvento> {
  const limpo: Record<string, DetalheDoEvento> = {};
  for (const [chave, valor] of Object.entries(detalhes ?? {})) {
    // A saída é gravada depois que a pessoa saiu: o evento leva quem foi.
    if (chave === "user_id") {
      if (evento === EVENTOS.AUTH_LOGOUT && typeof valor === "string" && CODIGO_DE_CONTA.test(valor))
        limpo[chave] = valor;
      continue;
    }
    if (chave === "origem" && evento === EVENTOS.AUTH_SIGNUP) {
      const o = campanha(valor);
      if (o) limpo[chave] = o;
      continue;
    }
    if (!DETALHES.has(chave)) continue;
    if (typeof valor === "boolean") limpo[chave] = valor;
    else if (typeof valor === "number" && Number.isFinite(valor)) limpo[chave] = valor;
    else if (typeof valor === "string" && CODIGO.test(valor)) limpo[chave] = valor;
  }
  return limpo;
}

/** A linha que vai para o banco, ou null quando o evento não deve ser anotado. */
export function eventoParaGravar(
  evento: string,
  detalhes: Record<string, unknown> | null | undefined,
  conta: string | null,
): { event_type: string; metadata: Record<string, DetalheDoEvento> } | null {
  if (!CODIGO.test(evento)) return null;
  if (!conta && SO_COM_CONTA.has(evento)) return null;
  return { event_type: evento, metadata: limparDetalhes(evento, detalhes) };
}

export async function trackEvent(event_type: string, metadata: Record<string, unknown> = {}) {
  // A tela é lida já: enquanto a conta é conferida, a pessoa pode ter ido para outra.
  const route = typeof window !== "undefined" ? window.location.pathname : null;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    const linha = eventoParaGravar(event_type, metadata, user?.id ?? null);
    if (!linha) return;
    await supabase.from("activity_events").insert({
      user_id: user?.id ?? null,
      event_type: linha.event_type,
      route,
      metadata: linha.metadata as never,
    });
  } catch { /* ignore */ }
}

export async function reportError(message: string, opts: { stack?: string; severity?: "info"|"warn"|"error"|"fatal"; metadata?: Record<string, unknown> } = {}) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("platform_errors").insert({
      user_id: user?.id ?? null,
      route: typeof window !== "undefined" ? window.location.pathname : null,
      message: String(message).slice(0, 2000),
      stack: opts.stack?.slice(0, 8000) ?? null,
      severity: opts.severity ?? "error",
      metadata: (opts.metadata ?? {}) as never,
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
    });
  } catch { /* ignore */ }
}

let installed = false;
export function installPlatformTelemetry() {
  if (typeof window === "undefined" || installed) return;
  installed = true;
  window.addEventListener("error", (e) => {
    reportError(e.message || "window.error", { stack: e.error?.stack, severity: "error" });
  });
  window.addEventListener("unhandledrejection", (e) => {
    const reason = e.reason;
    reportError(reason?.message || String(reason), { stack: reason?.stack, severity: "error" });
  });
}
