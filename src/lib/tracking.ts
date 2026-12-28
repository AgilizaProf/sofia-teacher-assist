// ====== AgilizaProf — Meta Pixel (só marketing) ======
//
// LGPD (auditoria A2): ao Meta só vão eventos de marketing de uma lista
// FECHADA, com parâmetros fixos. Nunca texto de botão, nome de aluno,
// diagnóstico, e-mail, rota com id ou parâmetros de busca.
//  - O Pixel só existe para quem aceitou os cookies de anúncio (`./cookies`).
//    Sem o aceite, nada do Meta é carregado. Se a pessoa recusar depois, o
//    Pixel para e os cookies dele são apagados.
//  - `trackEvent` com um nome fora da lista não envia nada ao Meta.
//  - O Pixel só dispara em páginas públicas/de funil (`META_ROTAS_PERMITIDAS`)
//    e nunca enquanto o endereço leva um código de acesso (link de confirmação
//    de e-mail ou de recuperação de senha).
//  - O Pixel é carregado aqui, e só aqui, na primeira vez que há o que enviar,
//    com a coleta automática (`autoConfig`) e o PageView automático em mudança
//    de rota desligados.
// Telemetria interna (uso do app) fica em `@/lib/admin/track` (Supabase).

import { aoMudarEscolha, lerEscolha } from "./cookies";

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    fbq?: ((...args: any[]) => void) & { disablePushState?: boolean };
    _fbq?: unknown;
  }
}

export const META_PIXEL_ID = "966501615841208";

/**
 * Páginas onde o Pixel pode disparar: entrada, cadastro, onboarding, planos,
 * indicações e confirmação de pagamento. Nenhuma tem dado de aluno.
 * Também vale o link curto de indicação (`/CODIGO`).
 */
export const META_ROTAS_PERMITIDAS_RE_SRC =
  "^/(|auth|auth/callback|reset-password|termos|privacidade|onboarding|configuracoes|indicacoes|pagamento-confirmado-mensal|pagamento-confirmado-anual|[A-Z0-9]{4,12})/?$";

const META_ROTAS_PERMITIDAS = new RegExp(META_ROTAS_PERMITIDAS_RE_SRC);

export function metaPermitidoNaRota(pathname: string): boolean {
  return META_ROTAS_PERMITIDAS.test(pathname || "/");
}

type TrackLocation =
  | "login_page"
  | "register_page"
  | "onboarding"
  | "dashboard"
  | "plan_page"
  | "nav"
  | "sidebar"
  | "modal"
  | "button"
  | string;

export interface TrackProps {
  location?: TrackLocation;
  value?: number;
  currency?: string;
  plan?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

/**
 * Endereço que leva um código de acesso: link de confirmação de e-mail, de
 * recuperação de senha ou volta do login. O Pixel lê o endereço da página, então
 * nada vai ao Meta enquanto o código estiver ali (o app o remove em instantes).
 */
export function enderecoComCredencial(search: string, hash: string): boolean {
  return /(^|[?&#])(access_token|refresh_token|code|token_hash|token)=/.test(`${search}&${hash}`);
}

let pixelCarregado = false;
let pixelParado = false;

/** Cria a fila do Pixel e baixa o arquivo do Meta. Uma vez só, e só depois do aceite. */
function carregarPixel() {
  if (pixelCarregado) return;
  pixelCarregado = true;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fila: any = (...args: unknown[]) => {
    if (fila.callMethod) fila.callMethod(...args);
    else fila.queue.push(args);
  };
  fila.push = fila;
  fila.loaded = true;
  fila.version = "2.0";
  fila.queue = [];
  fila.disablePushState = true;
  window.fbq = fila;
  if (!window._fbq) window._fbq = fila;
  fila("set", "autoConfig", false, META_PIXEL_ID);
  fila("init", META_PIXEL_ID);
  const arquivo = document.createElement("script");
  arquivo.async = true;
  arquivo.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(arquivo);
}

function fbqSafe(...args: unknown[]) {
  if (typeof window === "undefined") return;
  if (!metaPermitidoNaRota(window.location.pathname)) return;
  if (enderecoComCredencial(window.location.search, window.location.hash)) return;
  if (lerEscolha()?.aceitou !== true) return;
  try {
    carregarPixel();
    if (pixelParado) {
      // Tinha recusado nesta visita e voltou atrás.
      pixelParado = false;
      window.fbq?.("consent", "grant");
    }
    window.fbq?.(...args);
  } catch {
    /* noop */
  }
}

/** A pessoa recusou: o Pixel para de enviar e os cookies do Meta saem do navegador. */
function pararPixel() {
  if (typeof window === "undefined") return;
  try {
    if (pixelCarregado && !pixelParado) {
      pixelParado = true;
      window.fbq?.("consent", "revoke");
    }
    const apagar = "=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    const partes = window.location.hostname.split(".");
    for (const nome of ["_fbp", "_fbc"]) {
      document.cookie = nome + apagar;
      // O Meta grava no domínio todo (.agilizaprof.app.br), não só neste endereço.
      for (let i = 0; i < partes.length - 1; i++) {
        document.cookie = `${nome}${apagar}; domain=.${partes.slice(i).join(".")}`;
      }
    }
  } catch {
    /* noop */
  }
}

aoMudarEscolha(() => {
  if (lerEscolha()?.aceitou === false) pararPixel();
});

export function trackPageView() {
  fbqSafe("track", "PageView");
}

const PLANOS = new Set(["mensal", "anual"]);
const plano = (p: unknown) => (typeof p === "string" && PLANOS.has(p) ? p : "plano");
const valor = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/**
 * Lista fechada de eventos que chegam ao Meta. Os parâmetros são montados
 * aqui, nunca repassados de quem chama.
 */
const META_EVENTOS: Record<string, (props: TrackProps) => void> = {
  // Autenticação
  // Conta criada de verdade, por e-mail ou pelo Google. É a conversão dos
  // anúncios de captação e sai uma vez por conta, de registrarContaNova
  // (origemLanding.ts). Clique em aba ou em botão não é cadastro: quem clicou
  // para criar conta já é contado como Lead na página de vendas.
  cadastro_concluido: () =>
    fbqSafe("track", "CompleteRegistration", { content_name: "conta_criada" }),
  // Quem já é usuário e entrou. Evento próprio, e não Lead, para dar para
  // tirar quem já é cliente dos anúncios de captação.
  login_concluido: () => fbqSafe("trackCustom", "LoginConcluido"),
  // Planos
  click_fazer_plano: (p) =>
    fbqSafe("track", "InitiateCheckout", {
      content_name: plano(p.plan),
      value: valor(p.value),
      currency: "BRL",
    }),
  click_ver_planos: () => fbqSafe("track", "ViewContent", { content_name: "pagina_planos" }),
  plano_contratado: (p) =>
    fbqSafe(
      "track",
      "Purchase",
      { content_name: plano(p.plan), value: valor(p.value), currency: "BRL" },
      // eventID permite ao Meta descartar duplicatas do mesmo pagamento
      typeof p.event_id === "string" ? { eventID: p.event_id } : undefined,
    ),
  // Onboarding
  onboarding_iniciado: () => fbqSafe("track", "ViewContent", { content_name: "onboarding_start" }),
  onboarding_concluido: () => fbqSafe("trackCustom", "OnboardingConcluido"),
  // Indicação (só o que é funil de aquisição)
  ref_cadastro_via_link: () =>
    fbqSafe("track", "Lead", { content_name: "ref_link", content_category: "referral" }),
};

export function trackEvent(eventName: string, props: TrackProps = {}) {
  const enviar = Object.prototype.hasOwnProperty.call(META_EVENTOS, eventName)
    ? META_EVENTOS[eventName]
    : undefined;
  if (enviar) enviar(props);

  if (typeof process !== "undefined" && process.env?.NODE_ENV === "development") {
    // eslint-disable-next-line no-console
    console.log("[AgilizaProf Track]", eventName, enviar ? "(Meta)" : "(só local)");
  }
}

/**
 * Evento do funil de indicação: grava no backend (`referral_events`) para o
 * painel interno. Ao Meta só vai o que estiver em `META_EVENTOS` (sem o
 * código nem metadados). Pode ser chamado sem login (visita /CODIGO).
 */
export async function trackReferral(
  event:
    | "ref_visualizar_secao"
    | "ref_copiar_link"
    | "ref_compartilhar"
    | "ref_cadastro_via_link"
    | "ref_registrado"
    | "ref_registro_falhou"
    | "ref_conversao",
  opts: { code?: string | null; meta?: Record<string, unknown> } = {},
) {
  trackEvent(event);
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.rpc as any)("log_referral_event", {
      _event: event,
      _code: opts.code ?? null,
      _meta: opts.meta ?? null,
    });
  } catch {
    /* best-effort — não bloqueia UX */
  }
}
