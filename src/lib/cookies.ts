// Escolha da pessoa sobre os cookies de anúncio (Pixel do Meta).
//
// Vale a mesma regra da página de vendas (medicao.js, em agilizaprof.com.br):
// a escolha fica guardada no navegador como "sim.<quando>" ou "nao.<quando>" e
// vale por 6 meses. Sem uma escolha válida, o Pixel não carrega. Quem escolheu
// na página de vendas chega com a escolha no link (ck) e não é perguntado de novo.

export type Escolha = { aceitou: boolean; em: number };

const CHAVE = "agp_cookies";
const DIA = 864e5;
const VALIDADE = 180 * DIA;

/** Dentro dos 6 meses. Um dia de folga para o futuro cobre relógio adiantado. */
const naValidade = (em: number, agora: number) => agora - em > -DIA && agora - em < VALIDADE;

/** Lê o valor guardado. Devolve null se não for uma escolha válida. */
export function interpretarEscolha(
  valor: string | null | undefined,
  agora: number,
): Escolha | null {
  const m = /^(sim|nao)\.(\d{13})$/.exec(valor ?? "");
  if (!m) return null;
  const em = Number(m[2]);
  return naValidade(em, agora) ? { aceitou: m[1] === "sim", em } : null;
}

function veioDaPaginaDeVendas(referrer: string): boolean {
  try {
    return /^(www\.)?agilizaprof\.com\.br$/.test(new URL(referrer).hostname);
  } catch {
    return false;
  }
}

/**
 * Escolha feita na página de vendas, que vem no link: ck=1.<segundos> (aceitou)
 * ou ck=0.<segundos> (recusou).
 *
 * Um aceite só vale para quem acabou de sair da página de vendas. Assim, um
 * link copiado e mandado para outra pessoa não aceita os cookies por ela.
 * Uma recusa vale de qualquer lugar.
 */
export function escolhaDoLink(search: string, referrer: string, agora: number): Escolha | null {
  const m = /^([01])\.(\d{10})$/.exec(new URLSearchParams(search).get("ck") ?? "");
  if (!m) return null;
  const em = Number(m[2]) * 1000;
  if (!naValidade(em, agora)) return null;
  const aceitou = m[1] === "1";
  if (aceitou && !veioDaPaginaDeVendas(referrer)) return null;
  return { aceitou, em };
}

/** Entre duas escolhas, vale a mais recente. */
export function maisRecente(a: Escolha | null, b: Escolha | null): Escolha | null {
  if (!a || !b) return a ?? b;
  return b.em > a.em ? b : a;
}

// Sem armazenamento (navegação privada em alguns navegadores), a escolha vale
// só enquanto a página está aberta.
let naMemoria: Escolha | null = null;
const ouvintes = new Set<() => void>();

/** A escolha que vale neste navegador, ou null se a pessoa ainda não escolheu. */
export function lerEscolha(): Escolha | null {
  if (typeof window === "undefined") return null;
  try {
    return maisRecente(interpretarEscolha(localStorage.getItem(CHAVE), Date.now()), naMemoria);
  } catch {
    return naMemoria;
  }
}

function gravar(escolha: Escolha) {
  naMemoria = escolha;
  try {
    localStorage.setItem(CHAVE, (escolha.aceitou ? "sim." : "nao.") + escolha.em);
  } catch {
    /* fica só na memória */
  }
  ouvintes.forEach((avisar) => avisar());
}

export function guardarEscolha(aceitou: boolean): void {
  gravar({ aceitou, em: Date.now() });
}

/** Ao abrir o app: aproveita a escolha que veio no link, se for mais nova que a guardada. */
export function receberEscolhaDaPaginaDeVendas(): void {
  if (typeof window === "undefined") return;
  const doLink = escolhaDoLink(window.location.search, document.referrer, Date.now());
  if (doLink && maisRecente(lerEscolha(), doLink) === doLink) gravar(doLink);
}

/** Avisa a cada mudança da escolha. Devolve a função que cancela o aviso. */
export function aoMudarEscolha(avisar: () => void): () => void {
  ouvintes.add(avisar);
  return () => {
    ouvintes.delete(avisar);
  };
}

/**
 * Telas do app onde o aviso aparece: as de entrada, que qualquer pessoa abre
 * sem login. Dentro do app não se pergunta: lá vale a escolha já feita.
 */
export function avisoNaRota(pathname: string): boolean {
  return /^\/(auth|reset-password|termos|privacidade)\/?$/.test(pathname);
}

// O botão "Preferências de cookies" (na Política de Privacidade) pede; o aviso abre.
const pedidos = new Set<() => void>();

export function pedirPreferencias(): void {
  pedidos.forEach((abrir) => abrir());
}

export function aoPedirPreferencias(abrir: () => void): () => void {
  pedidos.add(abrir);
  return () => {
    pedidos.delete(abrir);
  };
}
