import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// O Pixel do Meta só pode existir para quem aceitou os cookies de anúncio.
// Estes testes rodam o código de verdade (cookies.ts e tracking.ts) num
// navegador de mentira: só a janela, o documento e o armazenamento são falsos.

const AGORA = Date.parse("2026-12-27T15:00:00Z");
const DIA = 864e5;
const PIXEL = "966501615841208";
const AUTH = "https://agilizaprof.app.br/auth?modo=cadastro";
const LANDING = "https://www.agilizaprof.com.br/";
const seg = (ms: number) => Math.floor(ms / 1000);

type Script = { tagName: string; src?: string; async?: boolean };

function abrirNavegador(
  endereco: string,
  opcoes: { referrer?: string; guardado?: string; semArmazenamento?: boolean } = {},
) {
  const u = new URL(endereco);
  const local = { pathname: u.pathname, search: u.search, hash: u.hash, hostname: u.hostname };
  const guardado = new Map<string, string>();
  if (opcoes.guardado) guardado.set("agp_cookies", opcoes.guardado);
  const bloqueado = (): never => {
    throw new Error("armazenamento bloqueado");
  };
  const armazenamento = opcoes.semArmazenamento
    ? { getItem: bloqueado, setItem: bloqueado, removeItem: bloqueado }
    : {
        getItem: (k: string) => guardado.get(k) ?? null,
        setItem: (k: string, v: string) => void guardado.set(k, String(v)),
        removeItem: (k: string) => void guardado.delete(k),
      };
  const scripts: Script[] = [];
  const cookiesEscritos: string[] = [];
  const documento = {
    referrer: opcoes.referrer ?? "",
    createElement: (tag: string): Script => ({ tagName: tag.toUpperCase() }),
    head: { appendChild: (el: Script) => (scripts.push(el), el) },
    get cookie() {
      return "";
    },
    set cookie(v: string) {
      cookiesEscritos.push(v);
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const janela: any = { location: local, localStorage: armazenamento, document: documento };
  vi.stubGlobal("window", janela);
  vi.stubGlobal("document", documento);
  vi.stubGlobal("localStorage", armazenamento);
  return {
    local,
    scripts,
    cookiesEscritos,
    guardado: () => guardado.get("agp_cookies") ?? null,
    temPixel: () => typeof janela.fbq === "function",
    /** O que foi pedido ao Pixel, na ordem. */
    fila: (): unknown[][] => (janela.fbq?.queue ?? []).map((a: unknown[]) => Array.from(a)),
    janela,
  };
}

const carregar = async () => ({
  ...(await import("./cookies")),
  ...(await import("./tracking")),
});

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(AGORA);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a escolha fica guardada no navegador", () => {
  it("sem nada guardado, a pessoa ainda não escolheu", async () => {
    abrirNavegador(AUTH);
    const { lerEscolha } = await carregar();
    expect(lerEscolha()).toBeNull();
  });
  it("aceitar guarda sim.<agora>, igual à página de vendas", async () => {
    const nav = abrirNavegador(AUTH);
    const { guardarEscolha, lerEscolha } = await carregar();
    guardarEscolha(true);
    expect(nav.guardado()).toBe(`sim.${AGORA}`);
    expect(lerEscolha()).toEqual({ aceitou: true, em: AGORA });
  });
  it("recusar guarda nao.<agora>", async () => {
    const nav = abrirNavegador(AUTH);
    const { guardarEscolha, lerEscolha } = await carregar();
    guardarEscolha(false);
    expect(nav.guardado()).toBe(`nao.${AGORA}`);
    expect(lerEscolha()).toEqual({ aceitou: false, em: AGORA });
  });
  it("escolha de mais de 6 meses atrás não vale mais (pergunta de novo)", async () => {
    abrirNavegador(AUTH, { guardado: `sim.${AGORA - 181 * DIA}` });
    const { lerEscolha } = await carregar();
    expect(lerEscolha()).toBeNull();
  });
  it("com o armazenamento bloqueado, a escolha vale enquanto a página está aberta", async () => {
    abrirNavegador(AUTH, { semArmazenamento: true });
    const { guardarEscolha, lerEscolha } = await carregar();
    expect(lerEscolha()).toBeNull();
    guardarEscolha(false);
    expect(lerEscolha()).toEqual({ aceitou: false, em: AGORA });
  });
  it("avisa quem pediu a cada mudança, até cancelar", async () => {
    abrirNavegador(AUTH);
    const { guardarEscolha, aoMudarEscolha } = await carregar();
    const avisos = vi.fn();
    const cancelar = aoMudarEscolha(avisos);
    guardarEscolha(true);
    guardarEscolha(false);
    expect(avisos).toHaveBeenCalledTimes(2);
    cancelar();
    guardarEscolha(true);
    expect(avisos).toHaveBeenCalledTimes(2);
  });
  it("no servidor (sem navegador) não há escolha e nada quebra", async () => {
    const { lerEscolha, receberEscolhaDaPaginaDeVendas, trackPageView, trackEvent } =
      await carregar();
    expect(lerEscolha()).toBeNull();
    expect(() => {
      receberEscolhaDaPaginaDeVendas();
      trackPageView();
      trackEvent("cadastro_concluido");
    }).not.toThrow();
  });
});

describe("quem já escolheu na página de vendas não é perguntado de novo", () => {
  const haUmMinuto = AGORA - 60_000;
  it("aceite que veio no link da página de vendas fica guardado", async () => {
    const nav = abrirNavegador(`${AUTH}&ck=1.${seg(haUmMinuto)}`, { referrer: LANDING });
    const { receberEscolhaDaPaginaDeVendas, lerEscolha } = await carregar();
    receberEscolhaDaPaginaDeVendas();
    expect(nav.guardado()).toBe(`sim.${seg(haUmMinuto) * 1000}`);
    expect(lerEscolha()?.aceitou).toBe(true);
  });
  it("recusa que veio no link fica guardada", async () => {
    const nav = abrirNavegador(`${AUTH}&ck=0.${seg(haUmMinuto)}`, { referrer: LANDING });
    const { receberEscolhaDaPaginaDeVendas, lerEscolha } = await carregar();
    receberEscolhaDaPaginaDeVendas();
    expect(nav.guardado()).toBe(`nao.${seg(haUmMinuto) * 1000}`);
    expect(lerEscolha()?.aceitou).toBe(false);
  });
  it("aceite num link copiado (não veio da página de vendas) não é guardado", async () => {
    const nav = abrirNavegador(`${AUTH}&ck=1.${seg(haUmMinuto)}`, { referrer: "" });
    const { receberEscolhaDaPaginaDeVendas, lerEscolha } = await carregar();
    receberEscolhaDaPaginaDeVendas();
    expect(nav.guardado()).toBeNull();
    expect(lerEscolha()).toBeNull();
  });
  it("escolha feita no app depois da do link continua valendo", async () => {
    const nav = abrirNavegador(`${AUTH}&ck=1.${seg(AGORA - 2 * DIA)}`, {
      referrer: LANDING,
      guardado: `nao.${AGORA - 3600_000}`,
    });
    const { receberEscolhaDaPaginaDeVendas, lerEscolha } = await carregar();
    receberEscolhaDaPaginaDeVendas();
    expect(nav.guardado()).toBe(`nao.${AGORA - 3600_000}`);
    expect(lerEscolha()?.aceitou).toBe(false);
  });
  it("escolha do link mais nova que a guardada no app passa a valer", async () => {
    const nav = abrirNavegador(`${AUTH}&ck=0.${seg(haUmMinuto)}`, {
      referrer: LANDING,
      guardado: `sim.${AGORA - 5 * DIA}`,
    });
    const { receberEscolhaDaPaginaDeVendas, lerEscolha } = await carregar();
    receberEscolhaDaPaginaDeVendas();
    expect(nav.guardado()).toBe(`nao.${seg(haUmMinuto) * 1000}`);
    expect(lerEscolha()?.aceitou).toBe(false);
  });
});

describe("o Pixel do Meta só existe para quem aceitou", () => {
  const INICIO = [
    ["set", "autoConfig", false, PIXEL],
    ["init", PIXEL],
  ];
  const PAGEVIEW = ["track", "PageView"];
  const CADASTRO = ["track", "CompleteRegistration", { content_name: "conta_criada" }];

  it("sem escolha: nenhum evento sai e nada do Meta é carregado", async () => {
    const nav = abrirNavegador(AUTH);
    const { trackPageView, trackEvent } = await carregar();
    trackPageView();
    trackEvent("cadastro_concluido");
    expect(nav.temPixel()).toBe(false);
    expect(nav.scripts).toEqual([]);
  });
  it("recusou: nenhum evento sai e nada do Meta é carregado", async () => {
    const nav = abrirNavegador(AUTH, { guardado: `nao.${AGORA - DIA}` });
    const { trackPageView, trackEvent } = await carregar();
    trackPageView();
    trackEvent("cadastro_concluido");
    expect(nav.temPixel()).toBe(false);
    expect(nav.scripts).toEqual([]);
  });
  it("aceitou: carrega o Pixel uma vez só, sem coleta automática, e envia os eventos", async () => {
    const nav = abrirNavegador(AUTH, { guardado: `sim.${AGORA - DIA}` });
    const { trackPageView, trackEvent } = await carregar();
    trackPageView();
    expect(nav.scripts).toEqual([
      { tagName: "SCRIPT", src: "https://connect.facebook.net/en_US/fbevents.js", async: true },
    ]);
    expect(nav.fila()).toEqual([...INICIO, PAGEVIEW]);
    // Sem isto o Meta mandaria um PageView por conta própria a cada troca de tela.
    expect(nav.janela.fbq.disablePushState).toBe(true);
    trackEvent("cadastro_concluido");
    expect(nav.fila()).toEqual([...INICIO, PAGEVIEW, CADASTRO]);
    expect(nav.scripts).toHaveLength(1);
  });
  it("depois que o arquivo do Meta carrega, os eventos vão direto para ele", async () => {
    const nav = abrirNavegador(AUTH, { guardado: `sim.${AGORA - DIA}` });
    const { trackPageView, trackEvent } = await carregar();
    trackPageView();
    const doMeta = vi.fn();
    nav.janela.fbq.callMethod = doMeta;
    trackEvent("cadastro_concluido");
    expect(doMeta).toHaveBeenCalledWith(...CADASTRO);
    expect(nav.fila()).toEqual([...INICIO, PAGEVIEW]);
  });
  it("aceitou durante a visita: o evento seguinte já carrega o Pixel", async () => {
    const nav = abrirNavegador(AUTH);
    const { guardarEscolha, trackPageView } = await carregar();
    trackPageView();
    expect(nav.temPixel()).toBe(false);
    guardarEscolha(true);
    trackPageView();
    expect(nav.scripts).toHaveLength(1);
    expect(nav.fila()).toEqual([...INICIO, PAGEVIEW]);
  });
  it("aceitou, mas a tela não é do funil (tem dado de aluno): nada do Meta", async () => {
    const nav = abrirNavegador("https://agilizaprof.app.br/alunos", {
      guardado: `sim.${AGORA - DIA}`,
    });
    const { trackPageView, trackEvent } = await carregar();
    trackPageView();
    trackEvent("cadastro_concluido");
    expect(nav.temPixel()).toBe(false);
    expect(nav.scripts).toEqual([]);
  });
  it("aceitou, mas o endereço leva um código de acesso: espera o código sair", async () => {
    const nav = abrirNavegador(
      "https://agilizaprof.app.br/reset-password#access_token=abc&refresh_token=def&type=recovery",
      { guardado: `sim.${AGORA - DIA}` },
    );
    const { trackPageView } = await carregar();
    trackPageView();
    expect(nav.temPixel()).toBe(false);
    expect(nav.scripts).toEqual([]);
    nav.local.hash = ""; // o app tira o código do endereço
    trackPageView();
    expect(nav.fila()).toEqual([...INICIO, PAGEVIEW]);
  });
  it("recusou depois de ter aceitado: o Pixel para e os cookies do Meta são apagados", async () => {
    const nav = abrirNavegador(AUTH, { guardado: `sim.${AGORA - DIA}` });
    const { guardarEscolha, trackPageView, trackEvent } = await carregar();
    trackPageView();
    guardarEscolha(false);
    expect(nav.fila()).toEqual([...INICIO, PAGEVIEW, ["consent", "revoke"]]);
    for (const nome of ["_fbp", "_fbc"]) {
      const apagados = nav.cookiesEscritos.filter((c) => c.startsWith(`${nome}=;`));
      expect(apagados.every((c) => /Max-Age=0/.test(c) && /path=\//.test(c))).toBe(true);
      // No endereço do app e no domínio todo, que é onde o Meta grava.
      expect(apagados.some((c) => !/domain=/.test(c))).toBe(true);
      expect(apagados.some((c) => /domain=\.agilizaprof\.app\.br\b/.test(c))).toBe(true);
    }
    trackPageView();
    trackEvent("cadastro_concluido");
    expect(nav.fila()).toHaveLength(4);
    expect(nav.scripts).toHaveLength(1);
  });
  it("voltou a aceitar na mesma visita: o Pixel volta a enviar, sem carregar de novo", async () => {
    const nav = abrirNavegador(AUTH, { guardado: `sim.${AGORA - DIA}` });
    const { guardarEscolha, trackPageView } = await carregar();
    trackPageView();
    guardarEscolha(false);
    guardarEscolha(true);
    trackPageView();
    expect(nav.fila()).toEqual([
      ...INICIO,
      PAGEVIEW,
      ["consent", "revoke"],
      ["consent", "grant"],
      PAGEVIEW,
    ]);
    expect(nav.scripts).toHaveLength(1);
  });
  it("recusar sem o Pixel carregado só apaga os cookies do Meta que tiverem ficado", async () => {
    const nav = abrirNavegador(AUTH);
    const { guardarEscolha } = await carregar();
    guardarEscolha(false);
    expect(nav.temPixel()).toBe(false);
    expect(nav.scripts).toEqual([]);
    expect(nav.cookiesEscritos.some((c) => c.startsWith("_fbp=;"))).toBe(true);
    expect(nav.cookiesEscritos.some((c) => c.startsWith("_fbc=;"))).toBe(true);
  });
  it("recusa que veio no link apaga os cookies do Meta de um aceite antigo", async () => {
    const nav = abrirNavegador(`${AUTH}&ck=0.${seg(AGORA - 60_000)}`, {
      referrer: LANDING,
      guardado: `sim.${AGORA - 5 * DIA}`,
    });
    const { receberEscolhaDaPaginaDeVendas, trackPageView } = await carregar();
    receberEscolhaDaPaginaDeVendas();
    trackPageView();
    expect(nav.temPixel()).toBe(false);
    expect(nav.cookiesEscritos.some((c) => c.startsWith("_fbp=;"))).toBe(true);
  });
});

describe("ninguém carrega o Pixel por fora da trava do aceite", () => {
  const RAIZ = join(__dirname, "..");
  const arquivos = (pasta: string): string[] =>
    readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? arquivos(join(pasta, e.name))
        : /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)
          ? [join(pasta, e.name)]
          : [],
    );
  it("só tracking.ts cita o arquivo do Meta ou chama o Pixel", () => {
    const citam = arquivos(RAIZ)
      .filter((f) =>
        /connect\.facebook\.net|fbevents|facebook\.com\/tr|\bfbq\s*\(/.test(
          readFileSync(f, "utf8"),
        ),
      )
      .map((f) => relative(RAIZ, f));
    expect(citam).toEqual(["lib/tracking.ts"]);
  });
});
