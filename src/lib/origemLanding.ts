// Liga o cadastro à visita da página de vendas (agilizaprof.com.br).
// A landing manda `lp` (código anônimo do visitante) e os `utm_*` nos links
// para o app. Guardamos aqui e, quando a conta é criada, gravamos o evento
// "conta" na mesma tabela da medição da página (landing_eventos), com esse
// código. É assim que o painel (Admin > Vendas > Página de vendas) sabe de
// qual origem e campanha vieram as contas criadas de verdade.

import { trackEvent as avisarMeta } from "@/lib/tracking";

const CHAVE = "agp_origem_landing";
const CAMPOS = [
  "lp",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;
type Origem = Partial<Record<(typeof CAMPOS)[number], string>> & { em?: string };

export function guardarOrigemDaUrl() {
  if (typeof window === "undefined") return;
  try {
    const q = new URLSearchParams(window.location.search);
    if (!CAMPOS.some((c) => q.get(c))) return;
    const o: Origem = { em: new Date().toISOString() };
    for (const c of CAMPOS) {
      const v = q.get(c);
      if (v) o[c] = v.slice(0, 200);
    }
    localStorage.setItem(CHAVE, JSON.stringify(o));
  } catch {
    /* ignore */
  }
}

/** Origem guardada nos últimos 30 dias, ou {} se não houver. */
export function lerOrigem(): Origem {
  if (typeof window === "undefined") return {};
  try {
    const o = JSON.parse(localStorage.getItem(CHAVE) || "null") as Origem | null;
    if (!o || !o.em || Date.now() - new Date(o.em).getTime() > 30 * 864e5) return {};
    return o;
  } catch {
    return {};
  }
}

/** Robôs e navegadores automatizados (testes) não entram na medição. */
export function ehRobo(): boolean {
  if (typeof navigator === "undefined") return true;
  const ua = (navigator.userAgent || "").replace(/cubot/gi, "");
  return (
    navigator.webdriver === true ||
    /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|prerender|preview/i.test(
      ua,
    )
  );
}

/**
 * Aparelho, sistema e navegador, com os mesmos nomes que a página de vendas
 * grava (medicao.js). iPhone vem antes de Mac porque se anuncia "like Mac OS X";
 * os navegadores de dentro dos apps vêm antes do Chrome e do Safari.
 */
export function aparelho(ua: string): { dispositivo: string; sistema: string; navegador: string } {
  const tablet = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobi/i.test(ua));
  const dispositivo = tablet
    ? "tablet"
    : /Mobi|Android|iPhone/i.test(ua)
      ? "celular"
      : "computador";
  const sistema = /Windows/i.test(ua)
    ? "Windows"
    : /iPhone|iPad|iPod/i.test(ua)
      ? "iOS"
      : /Android/i.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Outro";
  const navegador = /Instagram/i.test(ua)
    ? "Instagram"
    : /FBAN|FBAV|FB_IAB/i.test(ua)
      ? "Facebook"
      : /TikTok|musical_ly|Bytedance/i.test(ua)
        ? "TikTok"
        : /Edg\//.test(ua)
          ? "Edge"
          : /OPR\//.test(ua)
            ? "Opera"
            : /SamsungBrowser/.test(ua)
              ? "Samsung"
              : /Chrome\/|CriOS/.test(ua)
                ? "Chrome"
                : /Safari\//.test(ua)
                  ? "Safari"
                  : /Firefox\/|FxiOS/.test(ua)
                    ? "Firefox"
                    : "Outro";
  return { dispositivo, sistema, navegador };
}

function novoId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
}

/**
 * Diz se é a primeira vez que este navegador registra `uid` na lista `nome`,
 * e já deixa marcado. Evita contar a mesma conta duas vezes quando a página
 * recarrega logo depois do cadastro.
 */
export function primeiraVez(nome: "conta" | "signup", uid: string): boolean {
  if (typeof window === "undefined") return false;
  const chave = `agp_${nome}_registrada`;
  try {
    const feitos = JSON.parse(localStorage.getItem(chave) || "[]") as string[];
    if (feitos.includes(uid)) return false;
    localStorage.setItem(chave, JSON.stringify([...feitos, uid].slice(-20)));
    return true;
  } catch {
    return true;
  }
}

async function gravarConta(provedor: string) {
  try {
    if (ehRobo()) return;
    const o = lerOrigem();
    const corta = (v: string | undefined, n: number) => (v ? v.slice(0, n) : null);
    const { supabase } = await import("@/integrations/supabase/client");
    // landing_eventos não está nos tipos gerados do banco.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).from("landing_eventos").insert({
      // Sem `lp` a pessoa não passou pela página de vendas: entra como "direto no app".
      visitante: (o.lp || `app-${novoId()}`).slice(0, 64),
      sessao: `conta-${novoId()}`.slice(0, 64),
      evento: "conta",
      detalhe: provedor.slice(0, 40),
      pagina: window.location.pathname.slice(0, 300),
      utm_source: corta(o.utm_source, 120),
      utm_medium: corta(o.utm_medium, 120),
      utm_campaign: corta(o.utm_campaign, 200),
      utm_content: corta(o.utm_content, 200),
      utm_term: corta(o.utm_term, 200),
      ...aparelho(navigator.userAgent || ""),
      largura: Math.max(0, Math.min(window.innerWidth || 0, 10000)),
    });
  } catch {
    /* a medição nunca atrapalha o cadastro */
  }
}

/**
 * Conta nova: avisa o Meta (CompleteRegistration) e grava o evento "conta" na
 * medição da página de vendas. Vale uma vez por conta neste navegador.
 *
 * Quem chama:
 *  - cadastro por e-mail: a tela de cadastro, quando o Supabase cria a conta
 *    (antes de a pessoa confirmar o e-mail, que pode acontecer em outro aparelho);
 *  - Google e outros: o primeiro login de uma conta recém-criada (__root.tsx).
 */
export function registrarContaNova(uid: string, provedor: string): void {
  if (ehRobo() || !primeiraVez("conta", uid)) return;
  avisarMeta("cadastro_concluido");
  void gravarConta(provedor);
}

/**
 * O que um aviso de sessão do Supabase significa para a medição:
 *  - "entrou": login feito agora (SIGNED_IN de quem não era o usuário desta aba;
 *    o mesmo aviso se repete quando a aba volta ao foco, e aí não conta);
 *  - "ja-estava": a sessão já estava pronta quando o app começou a ouvir
 *    (INITIAL_SESSION). Na volta do Google por redirecionamento e no link de
 *    confirmação de e-mail, o Supabase às vezes termina antes de a tela montar;
 *    o SIGNED_IN se perde, e sem esta leitura a conta nova ficava sem ser contada;
 *  - null: nada a contar (renovação de token, troca de dados, saída).
 */
export function leituraDaSessao(
  aviso: string,
  uid: string | null,
  uidAnterior: string | null,
): "entrou" | "ja-estava" | null {
  if (!uid) return null;
  if (aviso === "SIGNED_IN") return uid !== uidAnterior ? "entrou" : null;
  if (aviso === "INITIAL_SESSION") return "ja-estava";
  return null;
}

type UsuarioAuth = {
  created_at?: string;
  email_confirmed_at?: string | null;
  last_sign_in_at?: string | null;
};

/**
 * Diz se este login é o primeiro de uma conta que acabou de nascer.
 *
 * O "nascimento" é a criação da conta ou, no cadastro por e-mail, a confirmação
 * do e-mail (a pessoa só consegue entrar depois de abrir o link, às vezes horas
 * depois). A comparação usa os horários do servidor (criação e último login),
 * porque o relógio do aparelho pode estar errado; o relógio do aparelho só
 * serve de trava para conta antiga não virar "nova".
 */
export function contaRecemCriada(
  user: UsuarioAuth | null | undefined,
  agora = Date.now(),
): boolean {
  const ms = (v?: string | null) => (v ? new Date(v).getTime() || 0 : 0);
  const MIN = 60_000;
  const criada = ms(user?.created_at);
  if (!criada) return false;
  const confirmada = ms(user?.email_confirmed_at);
  const marco =
    confirmada > criada + 5 * MIN && confirmada - criada < 7 * 864e5 ? confirmada : criada;
  if (agora - marco > 864e5) return false;
  const login = ms(user?.last_sign_in_at);
  if (login) return Math.abs(login - marco) < 5 * MIN;
  return agora - marco < 5 * MIN;
}
