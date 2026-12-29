import { test, expect, type BrowserContext, type Page } from "@playwright/test";

/**
 * E2E — aviso de cookies e Pixel do Meta nas telas de entrada do app.
 *
 * A regra: nada do Meta é carregado antes de a pessoa aceitar. Quem já
 * escolheu na página de vendas (agilizaprof.com.br) chega com a escolha no
 * link e não é perguntado de novo.
 *
 * O teste não fala com ninguém de fora: toda chamada ao banco (Supabase) e
 * ao Meta é respondida aqui mesmo. O que o app pediria ao Meta fica anotado.
 */

// O navegador do teste se apresenta como "HeadlessChrome", que o app trata como
// robô (sem aviso e sem Pixel). Aqui ele se apresenta como o de uma pessoa.
const COMPUTADOR =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const CELULAR =
  "Mozilla/5.0 (Linux; Android 13; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const ROBO = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
test.use({ userAgent: COMPUTADOR });

const CADASTRO = "/auth?modo=cadastro";
const PAGINA_DE_VENDAS = "https://www.agilizaprof.com.br/";
const PIXEL = "966501615841208";
const DIA = 864e5;
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

type Anotado = { meta: string[]; banco: { tabela: string; linha: Record<string, unknown> }[] };

/** Prepara o navegador: banco e Meta de mentira, e a escolha já guardada, se houver. */
async function preparar(
  context: BrowserContext,
  opcoes: { guardado?: string; robo?: boolean } = {},
): Promise<Anotado> {
  const anotado: Anotado = { meta: [], banco: [] };
  // Navegador automatizado também conta como robô.
  if (!opcoes.robo) {
    await context.addInitScript(() =>
      Object.defineProperty(navigator, "webdriver", { get: () => false }),
    );
  }
  if (opcoes.guardado) {
    await context.addInitScript((valor) => {
      if (!sessionStorage.getItem("teste-ja-guardou")) {
        sessionStorage.setItem("teste-ja-guardou", "1");
        localStorage.setItem("agp_cookies", valor);
      }
    }, opcoes.guardado);
  }
  await context.route(/\/(rest|auth|functions|storage)\/v1\//, (rota) => {
    const pedido = rota.request();
    if (pedido.method() === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    const caminho = new URL(pedido.url()).pathname;
    const tabela = /^\/rest\/v1\/([a-z_]+)$/.exec(caminho)?.[1];
    if (tabela && pedido.method() === "POST") {
      try {
        anotado.banco.push({ tabela, linha: JSON.parse(pedido.postData() ?? "{}") });
      } catch {
        /* corpo que não é JSON não interessa aos testes */
      }
    }
    const semSessao = caminho.startsWith("/auth/v1/");
    return rota.fulfill({
      status: semSessao ? 401 : 200,
      headers: { ...CORS, "content-type": "application/json" },
      body: semSessao ? JSON.stringify({ msg: "sem sessão" }) : "[]",
    });
  });
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(facebook\.(com|net)|fbcdn\.net)\//, (rota) => {
    anotado.meta.push(rota.request().url());
    return rota.fulfill({ status: 200, contentType: "application/javascript", body: "" });
  });
  return anotado;
}

/** Contraste entre duas cores "rgb(r, g, b)", como o WCAG calcula (de 1 a 21). */
function contraste(cor1: string, cor2: string): number {
  const luz = (cor: string) => {
    const [r, g, b] = (cor.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((texto) => {
      const v = Number(texto) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = luz(cor1);
  const b = luz(cor2);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
const aviso = (page: Page) => page.getByRole("region", { name: "Aviso de cookies" });
const guardado = (page: Page) => page.evaluate(() => localStorage.getItem("agp_cookies"));
/** O que o app pediu ao Pixel, na ordem. null = o Pixel não existe na página. */
const pedidosAoPixel = (page: Page) =>
  page.evaluate(() => {
    const fbq = (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq;
    return fbq?.queue ? fbq.queue.map((a) => Array.from(a)) : null;
  });
const PIXEL_LIGADO = [
  ["set", "autoConfig", false, PIXEL],
  ["init", PIXEL],
  ["track", "PageView"],
];
/**
 * Espera o app assumir a tela. O sinal é a chamada que o app faz ao banco no
 * mesmo instante em que mandaria o PageView (RouteTracker, em __root.tsx).
 */
const appAssumiu = (page: Page) =>
  page.waitForRequest(/\/rest\/v1\/rpc\/touch_last_seen/, { timeout: 30_000 });
async function abrir(page: Page, caminho: string, opcoes: { referer?: string } = {}) {
  const assumiu = appAssumiu(page);
  await page.goto(caminho, opcoes);
  await assumiu;
}
async function recarregar(page: Page) {
  const assumiu = appAssumiu(page);
  await page.reload();
  await assumiu;
}
/** Dá tempo de qualquer chamada atrasada sair antes de afirmar que nada saiu. */
const assentar = (page: Page) => page.waitForTimeout(1200);

/** Anota o endereço da página no instante em que o Pixel é criado. */
async function anotarEnderecosDoPixel(context: BrowserContext) {
  await context.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    let pixel: unknown;
    w.__enderecosDoPixel = [];
    Object.defineProperty(window, "fbq", {
      configurable: true,
      get: () => pixel,
      set: (v) => {
        (w.__enderecosDoPixel as string[]).push(location.href);
        pixel = v;
      },
    });
  });
}
const enderecosDoPixel = (page: Page) =>
  page.evaluate(() => (window as unknown as { __enderecosDoPixel: string[] }).__enderecosDoPixel);

/**
 * Faz o banco de mentira reconhecer uma conta e devolve o código de acesso com
 * que ela volta ao app agora (do Google ou do link de confirmação do e-mail).
 * `criadaHaMin`: há quantos minutos a conta nasceu (padrão: agora, conta nova).
 * `segurar` atrasa a primeira resposta do login até a promessa resolver.
 */
async function contaQueVolta(
  context: BrowserContext,
  opcoes: { provedor: "google" | "email"; criadaHaMin?: number; segurar?: Promise<void> },
): Promise<string> {
  const ha = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const criada = ha(opcoes.criadaHaMin ?? 0);
  const usuario = {
    id: "11111111-2222-4333-8444-555555555555",
    aud: "authenticated",
    role: "authenticated",
    email: "professora@example.com",
    created_at: criada,
    // No Google o e-mail já chega confirmado; por e-mail, a pessoa confirma agora.
    email_confirmed_at: opcoes.provedor === "email" ? ha(0) : criada,
    last_sign_in_at: ha(0),
    app_metadata: { provider: opcoes.provedor, providers: [opcoes.provedor] },
    user_metadata: { name: "Professora de Teste" },
    identities: [],
  };
  let primeira = true;
  await context.route(/\/auth\/v1\/user(\?|$)/, async (rota) => {
    if (rota.request().method() === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    if (primeira) {
      primeira = false;
      await opcoes.segurar;
    }
    return rota.fulfill({
      status: 200,
      headers: { ...CORS, "content-type": "application/json" },
      body: JSON.stringify(usuario),
    });
  });
  const parte = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const validade = Math.floor(Date.now() / 1000) + 3600;
  const codigo = [
    parte({ alg: "HS256", typ: "JWT" }),
    parte({ sub: usuario.id, aud: "authenticated", role: "authenticated", exp: validade }),
    "assinatura-de-teste",
  ].join(".");
  return `access_token=${codigo}&refresh_token=ddd&expires_in=3600&token_type=bearer`;
}
const CADASTRO_NO_PIXEL = ["track", "CompleteRegistration", { content_name: "conta_criada" }];
const cadastrosNoPixel = async (page: Page) =>
  ((await pedidosAoPixel(page)) ?? []).filter((pedido) => pedido[1] === "CompleteRegistration");
/** O que o app gravou no banco sobre a conta: no painel de vendas e no registro interno. */
const contasGravadas = (anotado: Anotado) => ({
  painelDeVendas: anotado.banco
    .filter((g) => g.tabela === "landing_eventos" && g.linha.evento === "conta")
    .map((g) => g.linha.detalhe),
  registroInterno: anotado.banco
    .filter((g) => g.tabela === "activity_events" && /^auth_/.test(String(g.linha.event_type)))
    .map((g) => g.linha.event_type),
});

test.describe("Aviso de cookies — quem ainda não escolheu", () => {
  test("a página que o servidor entrega não traz nada do Meta", async ({ request }) => {
    const html = await (await request.get(CADASTRO)).text();
    expect(html).not.toContain("connect.facebook.net");
    expect(html).not.toContain("fbq(");
  });

  test("o aviso aparece e nada do Meta é carregado", async ({ page, context }) => {
    const anotado = await preparar(context);
    await abrir(page, CADASTRO);
    await expect(aviso(page)).toBeVisible();
    // A pergunta é em tom de conversa e diz para que servem os cookies do Meta.
    await expect(aviso(page).locator("p").first()).toHaveText(
      "Tudo bem se usarmos cookies do Meta? Eles nos ajudam a medir nossos anúncios e a mostrá-los a você no Facebook e no Instagram.",
    );
    await expect(aviso(page).getByRole("button")).toHaveText(["Prefiro não", "Tudo bem"]);
    await assentar(page);
    expect(anotado.meta).toEqual([]);
    expect(await pedidosAoPixel(page)).toBeNull();
    expect(await page.evaluate(() => document.cookie)).not.toMatch(/_fb[pc]=/);
    expect(await guardado(page)).toBeNull();
  });

  test("Tudo bem é verde e Prefiro não é branco, do mesmo tamanho; Saiba mais abre a política em outra aba", async ({
    page,
    context,
  }) => {
    await preparar(context);
    await abrir(page, CADASTRO);
    const botao = (nome: string) => aviso(page).getByRole("button", { name: nome, exact: true });
    const aparencia = (nome: string) =>
      botao(nome).evaluate((b) => {
        const c = getComputedStyle(b);
        const r = b.getBoundingClientRect();
        return {
          forma: {
            largura: Math.round(r.width),
            altura: Math.round(r.height),
            borda: c.border,
            canto: c.borderRadius,
            letra: `${c.fontWeight} ${c.fontSize}`,
          },
          cores: { fundo: c.backgroundColor, letra: c.color },
        };
      });
    const recusar = await aparencia("Prefiro não");
    const aceitar = await aparencia("Tudo bem");
    // Os dois têm a mesma forma: mesmo tamanho, mesma borda e mesma letra.
    expect(aceitar.forma).toEqual(recusar.forma);
    expect(recusar.forma.altura).toBeGreaterThanOrEqual(44);
    // "Tudo bem" é verde (o verde da marca), com letra branca. "Prefiro não" continua branco.
    expect(aceitar.cores).toEqual({ fundo: "rgb(11, 122, 85)", letra: "rgb(255, 255, 255)" });
    expect(recusar.cores).toEqual({ fundo: "rgb(255, 255, 255)", letra: "rgb(20, 22, 31)" });
    // A letra dos dois é legível: contraste de 4,5 para 1 ou mais.
    expect(contraste(aceitar.cores.letra, aceitar.cores.fundo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(recusar.cores.letra, recusar.cores.fundo)).toBeGreaterThanOrEqual(4.5);
    // Com o mouse em cima, "Tudo bem" escurece e a letra continua legível.
    await botao("Tudo bem").hover();
    const comMouse = (await aparencia("Tudo bem")).cores;
    expect(comMouse).toEqual({ fundo: "rgb(9, 102, 71)", letra: "rgb(255, 255, 255)" });
    expect(contraste(comMouse.letra, comMouse.fundo)).toBeGreaterThanOrEqual(4.5);
    const saibaMais = aviso(page).getByRole("link", { name: "Saiba mais" });
    await expect(saibaMais).toHaveAttribute("href", "/privacidade#cookies");
    await expect(saibaMais).toHaveAttribute("target", "_blank");
  });

  test("pelo teclado, o aviso é a primeira parada da página", async ({ page, context }) => {
    await preparar(context);
    await abrir(page, CADASTRO);
    await expect(aviso(page)).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(aviso(page).getByRole("link", { name: "Saiba mais" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      aviso(page).getByRole("button", { name: "Prefiro não", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(aviso(page).getByRole("button", { name: "Tudo bem", exact: true })).toBeFocused();
  });

  test("no computador, o aviso continua à vista enquanto a pessoa digita", async ({
    page,
    context,
  }) => {
    await preparar(context);
    await abrir(page, CADASTRO);
    await expect(aviso(page)).toBeVisible();
    await page.locator("#email").focus();
    await page.waitForTimeout(300);
    await expect(aviso(page)).toBeVisible();
  });

  test("Tudo bem guarda o aceite, fecha o aviso e liga o Pixel", async ({ page, context }) => {
    const anotado = await preparar(context);
    await abrir(page, CADASTRO);
    await aviso(page).getByRole("button", { name: "Tudo bem", exact: true }).click();
    await expect(aviso(page)).toBeHidden();
    expect(await guardado(page)).toMatch(/^sim\.\d{13}$/);
    await expect.poll(() => pedidosAoPixel(page)).toEqual(PIXEL_LIGADO);
    await expect
      .poll(() => anotado.meta)
      .toEqual(["https://connect.facebook.net/en_US/fbevents.js"]);
    await recarregar(page);
    await expect.poll(() => pedidosAoPixel(page)).toEqual(PIXEL_LIGADO);
    await expect(aviso(page)).toBeHidden();
  });

  test("Prefiro não guarda a recusa, fecha o aviso e nada do Meta é carregado", async ({
    page,
    context,
  }) => {
    const anotado = await preparar(context);
    await abrir(page, CADASTRO);
    await aviso(page).getByRole("button", { name: "Prefiro não", exact: true }).click();
    await expect(aviso(page)).toBeHidden();
    expect(await guardado(page)).toMatch(/^nao\.\d{13}$/);
    await recarregar(page);
    await assentar(page);
    await expect(aviso(page)).toBeHidden();
    expect(anotado.meta).toEqual([]);
    expect(await pedidosAoPixel(page)).toBeNull();
  });

  test("escolha de mais de 6 meses atrás: pergunta de novo, com o Pixel desligado", async ({
    page,
    context,
  }) => {
    const anotado = await preparar(context, { guardado: `sim.${Date.now() - 181 * DIA}` });
    await abrir(page, CADASTRO);
    await expect(aviso(page)).toBeVisible();
    await assentar(page);
    expect(anotado.meta).toEqual([]);
  });

  test("navegador automatizado não vê aviso nem Pixel", async ({ page, context }) => {
    const anotado = await preparar(context, { robo: true });
    await abrir(page, CADASTRO);
    await assentar(page);
    await expect(aviso(page)).toBeHidden();
    expect(anotado.meta).toEqual([]);
  });

  test.describe("robô de busca", () => {
    test.use({ userAgent: ROBO });
    test("não vê aviso nem Pixel", async ({ page, context }) => {
      const anotado = await preparar(context);
      await abrir(page, CADASTRO);
      await assentar(page);
      await expect(aviso(page)).toBeHidden();
      expect(anotado.meta).toEqual([]);
    });
  });
});

test.describe("Aviso de cookies — no celular", () => {
  test.use({
    userAgent: CELULAR,
    viewport: { width: 360, height: 640 },
    hasTouch: true,
    isMobile: true,
  });

  test("o aviso é baixo e não esconde o botão de criar conta", async ({ page, context }) => {
    await preparar(context);
    await abrir(page, CADASTRO);
    await expect(aviso(page)).toBeVisible();
    const caixaDoAviso = (await aviso(page).boundingBox())!;
    expect(caixaDoAviso.height).toBeLessThanOrEqual(140);
    expect(Math.round(caixaDoAviso.y + caixaDoAviso.height)).toBe(640);
    const criarConta = page.locator("form button[type=submit]").first();
    await criarConta.scrollIntoViewIfNeeded();
    // Rola até o fim: tudo o que está abaixo do formulário tem de caber acima do aviso.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const fimDaPagina = await page.evaluate(() => {
      const ultimo = [...document.querySelectorAll("main *, form *, a, button")]
        .filter((e) => !e.closest('[aria-label="Aviso de cookies"]'))
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .reduce((maior, r) => Math.max(maior, r.bottom), 0);
      return Math.round(ultimo);
    });
    expect(fimDaPagina).toBeLessThanOrEqual(Math.round(caixaDoAviso.y) + 1);
    await criarConta.click({ trial: true });
  });

  test("enquanto a pessoa digita, o aviso sai da frente do teclado e depois volta", async ({
    page,
    context,
  }) => {
    await preparar(context);
    await abrir(page, CADASTRO);
    await expect(aviso(page)).toBeVisible();
    await page.locator("#email").focus();
    await expect(aviso(page)).toBeHidden();
    await page.locator("#email").blur();
    await expect(aviso(page)).toBeVisible();
  });
});

test.describe("Aviso de cookies — em celular estreito", () => {
  test.use({
    userAgent: CELULAR,
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });

  test("as duas respostas cabem em uma linha cada, do mesmo tamanho", async ({ page, context }) => {
    await preparar(context);
    await abrir(page, CADASTRO);
    await expect(aviso(page)).toBeVisible();
    const medidas = (nome: string) =>
      aviso(page)
        .getByRole("button", { name: nome, exact: true })
        .evaluate((b) => {
          const texto = document.createRange();
          texto.selectNodeContents(b);
          const caixa = b.getBoundingClientRect();
          return {
            linhas: Math.round(
              texto.getBoundingClientRect().height / parseFloat(getComputedStyle(b).lineHeight),
            ),
            largura: Math.round(caixa.width),
            altura: Math.round(caixa.height),
            topo: Math.round(caixa.top),
            direita: Math.round(caixa.right),
          };
        });
    const recusar = await medidas("Prefiro não");
    const aceitar = await medidas("Tudo bem");
    expect({ recusar: recusar.linhas, aceitar: aceitar.linhas }).toEqual({
      recusar: 1,
      aceitar: 1,
    });
    expect([aceitar.largura, aceitar.altura, aceitar.topo]).toEqual([
      recusar.largura,
      recusar.altura,
      recusar.topo,
    ]);
    expect(recusar.altura).toBeGreaterThanOrEqual(44);
    expect(aceitar.direita).toBeLessThanOrEqual(320);
    expect((await aviso(page).boundingBox())!.height).toBeLessThanOrEqual(160);
  });
});

test.describe("Aviso de cookies — quem já escolheu na página de vendas", () => {
  const agora = () => Math.floor(Date.now() / 1000) - 60;

  test("aceitou lá: o app não pergunta de novo e liga o Pixel", async ({ page, context }) => {
    await preparar(context);
    await abrir(page, `${CADASTRO}&ck=1.${agora()}`, { referer: PAGINA_DE_VENDAS });
    await expect.poll(() => pedidosAoPixel(page)).toEqual(PIXEL_LIGADO);
    await expect(aviso(page)).toBeHidden();
    expect(await guardado(page)).toMatch(/^sim\.\d{13}$/);
  });

  test("recusou lá: o app não pergunta de novo e não carrega nada do Meta", async ({
    page,
    context,
  }) => {
    const anotado = await preparar(context);
    await abrir(page, `${CADASTRO}&ck=0.${agora()}`, { referer: PAGINA_DE_VENDAS });
    await assentar(page);
    await expect(aviso(page)).toBeHidden();
    expect(anotado.meta).toEqual([]);
    expect(await guardado(page)).toMatch(/^nao\.\d{13}$/);
  });

  test("link com o aceite copiado para outra pessoa: o app pergunta", async ({ page, context }) => {
    const anotado = await preparar(context);
    await abrir(page, `${CADASTRO}&ck=1.${agora()}`);
    await expect(aviso(page)).toBeVisible();
    await assentar(page);
    expect(anotado.meta).toEqual([]);
    expect(await guardado(page)).toBeNull();
  });
});

test.describe("Aviso de cookies — mudar de ideia", () => {
  test("a política tem o item dos cookies e o botão de preferências", async ({ page, context }) => {
    await preparar(context, { guardado: `nao.${Date.now() - DIA}` });
    await abrir(page, "/privacidade#cookies");
    // É para cá que o "Saiba mais" do aviso leva, no app e na página de vendas.
    await expect(page.locator("#cookies")).toBeInViewport();
    await expect(page.locator("#cookies")).toContainText("Cookies");
    await expect(page.getByRole("button", { name: "Preferências de cookies" })).toBeVisible();
    // A lista do que é avisado ao Meta acompanha o que a página de vendas manda:
    // metade de um vídeo (o de apresentação ou o da amostra) e a amostra baixada.
    await expect(
      page.getByRole("listitem").filter({ hasText: "Cookies de anúncio (Pixel do Meta)" }),
    ).toContainText("assistiu a um vídeo, baixou a amostra grátis, clicou para criar conta");
  });

  test("na própria política, Saiba mais leva ao item dos cookies sem abrir outra aba", async ({
    page,
    context,
  }) => {
    await preparar(context);
    await abrir(page, "/privacidade");
    const saibaMais = aviso(page).getByRole("link", { name: "Saiba mais" });
    await expect(saibaMais).toHaveAttribute("href", "#cookies");
    await expect(saibaMais).not.toHaveAttribute("target", "_blank");
    await saibaMais.click();
    await expect(page.locator("#cookies")).toBeInViewport();
  });

  test("Preferências de cookies reabre o aviso; recusar para o Pixel e apaga os cookies do Meta", async ({
    page,
    context,
  }) => {
    await preparar(context, { guardado: `sim.${Date.now() - DIA}` });
    await abrir(page, "/privacidade");
    await expect.poll(() => pedidosAoPixel(page)).toEqual(PIXEL_LIGADO);
    await expect(aviso(page)).toBeHidden();
    await page.evaluate(() => {
      document.cookie = "_fbp=fb.1.1700000000000.123456789; path=/";
      document.cookie = "_fbc=fb.1.1700000000000.IwAR0abc; path=/";
    });

    await page.getByRole("button", { name: "Preferências de cookies" }).click();
    await expect(aviso(page)).toBeVisible();
    await expect(aviso(page)).toContainText("Sua escolha hoje: você aceitou.");
    await expect(aviso(page)).toBeFocused();

    await aviso(page).getByRole("button", { name: "Prefiro não", exact: true }).click();
    await expect(aviso(page)).toBeHidden();
    expect(await guardado(page)).toMatch(/^nao\.\d{13}$/);
    expect(await pedidosAoPixel(page)).toEqual([...PIXEL_LIGADO, ["consent", "revoke"]]);
    expect(await page.evaluate(() => document.cookie)).not.toMatch(/_fb[pc]=/);

    await page.getByRole("button", { name: "Preferências de cookies" }).click();
    await expect(aviso(page)).toContainText("Sua escolha hoje: você recusou.");
    await aviso(page).getByRole("button", { name: "Tudo bem", exact: true }).click();
    await expect(aviso(page)).toBeHidden();
    const depoisDeVoltarAtras = [
      ...PIXEL_LIGADO,
      ["consent", "revoke"],
      ["consent", "grant"],
      ["track", "PageView"],
    ];
    expect(await pedidosAoPixel(page)).toEqual(depoisDeVoltarAtras);

    // Confirmar o que já estava aceito não conta a mesma visita duas vezes.
    await page.getByRole("button", { name: "Preferências de cookies" }).click();
    await aviso(page).getByRole("button", { name: "Tudo bem", exact: true }).click();
    await expect(aviso(page)).toBeHidden();
    expect(await pedidosAoPixel(page)).toEqual(depoisDeVoltarAtras);
  });
});

test.describe("Aviso de cookies — endereço com código de acesso", () => {
  test("link de recuperação de senha: o código do endereço nunca fica ao alcance do Pixel", async ({
    page,
    context,
  }) => {
    await preparar(context, { guardado: `sim.${Date.now() - DIA}` });
    await anotarEnderecosDoPixel(context);
    await abrir(
      page,
      "/reset-password#access_token=aaa.bbb.ccc&refresh_token=ddd&expires_in=3600&token_type=bearer&type=recovery",
    );
    await assentar(page);
    const enderecos = await enderecosDoPixel(page);
    expect(enderecos.filter((e) => /access_token|refresh_token/.test(e))).toEqual([]);
    const aindaTemCodigo = await page.evaluate(() => /access_token/.test(location.hash));
    if (aindaTemCodigo) expect(enderecos).toEqual([]);
  });

  test("conta nova volta do Google e a sessão fica pronta antes de o app montar: o cadastro é contado", async ({
    page,
    context,
  }) => {
    const anotado = await preparar(context, { guardado: `sim.${Date.now() - DIA}` });
    await anotarEnderecosDoPixel(context);
    const volta = await contaQueVolta(context, { provedor: "google" });
    await abrir(page, `/auth/callback#${volta}`);
    await expect
      .poll(() => cadastrosNoPixel(page), { timeout: 15_000 })
      .toEqual([CADASTRO_NO_PIXEL]);
    await assentar(page);
    expect(await cadastrosNoPixel(page)).toEqual([CADASTRO_NO_PIXEL]);
    expect(contasGravadas(anotado)).toEqual({
      painelDeVendas: ["google"],
      registroInterno: ["auth_signup"],
    });
    const enderecos = await enderecosDoPixel(page);
    expect(enderecos.filter((e) => /access_token|refresh_token/.test(e))).toEqual([]);
  });

  test("conta nova volta do Google com o app já montado: o cadastro é contado uma vez só", async ({
    page,
    context,
  }) => {
    const anotado = await preparar(context, { guardado: `sim.${Date.now() - DIA}` });
    let soltar = () => {};
    const segurar = new Promise<void>((ok) => (soltar = ok));
    const volta = await contaQueVolta(context, { provedor: "google", segurar });
    await page.goto(`/auth/callback?utm_source=teste#${volta}`);
    // O app guarda a origem (utm) na mesma hora em que começa a ouvir o login.
    await page.waitForFunction(() => localStorage.getItem("agp_origem_landing") !== null);
    soltar();
    await expect
      .poll(() => cadastrosNoPixel(page), { timeout: 15_000 })
      .toEqual([CADASTRO_NO_PIXEL]);
    await assentar(page);
    expect(await cadastrosNoPixel(page)).toEqual([CADASTRO_NO_PIXEL]);
    expect(contasGravadas(anotado)).toEqual({
      painelDeVendas: ["google"],
      registroInterno: ["auth_signup"],
    });
  });

  test("conta nova volta do link de confirmação do e-mail: entra no registro interno e não vai de novo ao Meta", async ({
    page,
    context,
  }) => {
    const anotado = await preparar(context, { guardado: `sim.${Date.now() - DIA}` });
    // Por e-mail a pessoa se cadastra e só depois abre o link de confirmação.
    const volta = await contaQueVolta(context, { provedor: "email", criadaHaMin: 10 });
    await abrir(page, `/#${volta}&type=signup`);
    await expect
      .poll(() => contasGravadas(anotado).registroInterno, { timeout: 15_000 })
      .toEqual(["auth_signup"]);
    await assentar(page);
    // O cadastro por e-mail já foi contado na tela de cadastro, antes da confirmação.
    expect(await cadastrosNoPixel(page)).toEqual([]);
    expect(contasGravadas(anotado)).toEqual({
      painelDeVendas: [],
      registroInterno: ["auth_signup"],
    });
  });

  test("conta antiga que volta do Google não é contada como cadastro", async ({
    page,
    context,
  }) => {
    const anotado = await preparar(context, { guardado: `sim.${Date.now() - DIA}` });
    const volta = await contaQueVolta(context, { provedor: "google", criadaHaMin: 90 * 24 * 60 });
    await abrir(page, `/auth/callback#${volta}`);
    await assentar(page);
    expect(await cadastrosNoPixel(page)).toEqual([]);
    expect(contasGravadas(anotado).painelDeVendas).toEqual([]);
    expect(contasGravadas(anotado).registroInterno).not.toContain("auth_signup");
  });
});
