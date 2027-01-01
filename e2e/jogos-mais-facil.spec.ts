import { test, expect, type Page } from "@playwright/test";
import { ligar } from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — página de Jogos e atividades interativas mais fácil.
 *
 * Só a aparência da escolha do jogo mudou: cartões leves, o ano e o selo 3D numa
 * linha pequena acima do nome, e no celular os jogos em lista (um por linha) com
 * as categorias recolhidas atrás de um botão e sem barra de rolagem. Todas as categorias, todos
 * os jogos, a busca e as etapas de configuração continuam lá. Na tela de cada jogo,
 * os blocos ficam mais limpos e as regras menos usadas ficam em "Mais regras". O banco é de mentira.
 */

const CATEGORIAS = [
  "Todos",
  "Perguntas",
  "Palavras e letras",
  "Combinar e organizar",
  "Ação",
  "Tabuleiro",
  "Educação Infantil",
  "Alfabetização",
  "Matemática",
  "Português",
  "História",
  "Geografia",
  "Ciências",
];
const ETAPAS = ["Conteúdo", "Visual", "Regras", "Resultados", "Jogar"];

const parte = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

// A página dos Jogos desenha o título dentro da ferramenta, então aqui só entramos.
async function entrar(page: Page, caminho: string) {
  const codigo = [
    parte({ alg: "HS256", typ: "JWT" }),
    parte({
      sub: "11111111-1111-4111-8111-111111111111",
      aud: "authenticated",
      role: "authenticated",
      email: "professora@example.com",
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    "assinatura-de-teste",
  ].join(".");
  await page.goto(
    `/auth/callback#access_token=${codigo}&refresh_token=ddd&expires_in=3600&token_type=bearer`,
  );
  await page.waitForFunction(() =>
    Object.keys(localStorage).some((chave) => /^sb-.*-auth-token$/.test(chave)),
  );
  await page.goto(caminho);
}

for (const [nome, tela] of [
  ["computador", { width: 1280, height: 800 }],
  ["celular", { width: 390, height: 800 }],
] as const) {
  test(`jogos no ${nome}: todas as categorias e jogos, busca e etapas`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: tela });
    await ligar(context);
    const page = await context.newPage();
    await entrar(page, "/jogos");
    const jogos = page.frameLocator("iframe");

    await expect(jogos.getByRole("heading", { name: "Jogos e atividades interativas" })).toBeVisible({
      timeout: 20_000,
    });
    const botaoCats = jogos.locator(".jg-cats-botao");
    if (nome === "celular") {
      // No celular as categorias ficam recolhidas atrás de um botão com a escolhida.
      await expect(jogos.locator(".jg-cats")).toBeHidden();
      await expect(botaoCats).toBeVisible();
      await expect(botaoCats).toContainText("Todos · 123");
      await expect(botaoCats).toHaveAttribute("aria-expanded", "false");
      await botaoCats.click();
      await expect(botaoCats).toHaveAttribute("aria-expanded", "true");
    } else {
      await expect(botaoCats).toBeHidden();
    }
    for (const cat of CATEGORIAS) {
      await expect(jogos.getByRole("tab", { name: new RegExp(`^${cat}\\s*\\d+`) })).toBeVisible();
    }
    if (nome === "celular") await botaoCats.click();
    const cartoes = jogos.locator(".jg-formato-op");
    expect(await cartoes.count()).toBeGreaterThan(120);

    // O primeiro jogo aparece logo na primeira tela.
    const primeiro = await cartoes.first().boundingBox();
    expect(primeiro!.y + primeiro!.height).toBeLessThan(tela.height);

    // Cartões leves: sem a sombra dura de antes.
    const sombra = await cartoes.first().evaluate((el) => getComputedStyle(el).boxShadow);
    expect(sombra).toBe("none");

    // O ano e o selo 3D ficam acima do nome, sem cobrir o texto.
    const comAno = jogos.locator(".jg-formato-op", { hasText: "Unidades, dezenas e centenas" });
    const selo = await comAno.locator(".jg-formato-selo").boundingBox();
    const ano = await comAno.locator(".jg-formato-publico").boundingBox();
    const titulo = await comAno.locator("b").boundingBox();
    expect(selo!.y + selo!.height).toBeLessThanOrEqual(titulo!.y + 1);
    expect(ano!.y + ano!.height).toBeLessThanOrEqual(titulo!.y + 1);
    expect(selo!.x + selo!.width).toBeLessThanOrEqual(ano!.x);

    if (nome === "celular") {
      // Sem barra de rolagem aparente na área dos jogos.
      const barra = await jogos.locator("html").evaluate((el) => getComputedStyle(el).scrollbarWidth);
      expect(barra).toBe("none");
      const [a, b] = [await cartoes.nth(0).boundingBox(), await cartoes.nth(1).boundingBox()];
      expect(b!.y).toBeGreaterThan(a!.y + a!.height - 1);
      const largura = await page.evaluate(() => ({
        conteudo: document.documentElement.scrollWidth,
        janela: document.documentElement.clientWidth,
      }));
      expect(largura.conteudo).toBeLessThanOrEqual(largura.janela);
    }

    // Busca e categoria continuam filtrando.
    if (nome === "celular") await botaoCats.click();
    await jogos.getByRole("tab", { name: /^Matemática/ }).click();
    if (nome === "celular") {
      // Escolher uma categoria recolhe de novo e o botão mostra a escolhida.
      await expect(jogos.locator(".jg-cats")).toBeHidden();
      await expect(botaoCats).toContainText("Matemática · 20");
    }
    await expect(jogos.locator(".jg-formato-op", { hasText: "Adição simples" })).toBeVisible();
    await expect(jogos.locator(".jg-formato-op", { hasText: "Forca" })).toHaveCount(0);
    if (nome === "celular") await botaoCats.click();
    await jogos.getByRole("tab", { name: /^Todos/ }).click();
    await jogos.getByRole("searchbox", { name: "Procurar jogo" }).fill("forca");
    await expect(jogos.locator(".jg-formato-op", { hasText: "Forca" })).toBeVisible();

    // Abrir um jogo leva às mesmas etapas de antes.
    await jogos.locator(".jg-formato-op", { hasText: "Forca" }).click();
    for (const etapa of ETAPAS) {
      await expect(jogos.locator(".cf-etapa", { hasText: etapa })).toBeVisible();
    }
    await expect(jogos.getByRole("button", { name: /Jogar agora/ })).toBeVisible();

    // Tela do jogo mais simples: blocos sem a figura grande e liga/desliga sem caixa colorida.
    await jogos.locator(".cf-etapa", { hasText: "Regras" }).click();
    await expect(jogos.locator(".cf-bloco-emoji").first()).toBeHidden();
    await expect(jogos.locator(".cf-chave-emoji").first()).toBeHidden();
    // Regras: à vista só quem vai jogar e jogadores; o resto fica em "Mais regras".
    await expect(jogos.getByRole("heading", { name: "Quem vai jogar" })).toBeVisible();
    await expect(jogos.getByRole("heading", { name: "Jogadores" })).toBeVisible();
    const mais = jogos.locator(".cf-mais-regras");
    await expect(mais).toContainText("Mais regras");
    await expect(mais).toContainText("Tempo, Partida, Placar e Recado na entrada");
    await expect(mais).toHaveAttribute("aria-expanded", "false");
    for (const bloco of ["Tempo", "Partida", "Placar", "Recado na entrada"]) {
      await expect(jogos.getByRole("heading", { name: bloco, exact: true })).toBeHidden();
    }
    await mais.click();
    await expect(mais).toHaveAttribute("aria-expanded", "true");
    for (const bloco of ["Tempo", "Partida", "Placar", "Recado na entrada"]) {
      await expect(jogos.getByRole("heading", { name: bloco, exact: true })).toBeVisible();
    }
    // As opções escondidas continuam funcionando.
    const cincoMin = jogos.getByRole("radiogroup", { name: "Tempo da partida" }).getByRole("radio", { name: "5 min" });
    await cincoMin.click();
    await expect(cincoMin).toHaveAttribute("aria-checked", "true");
    // Trocar de etapa e voltar: a escolha ficou e as regras extras recolhem de novo.
    await jogos.locator(".cf-etapa", { hasText: "Visual" }).click();
    await expect(mais).toHaveCount(0);
    await jogos.locator(".cf-etapa", { hasText: "Regras" }).click();
    await expect(jogos.getByRole("heading", { name: "Tempo", exact: true })).toBeHidden();
    await jogos.locator(".cf-mais-regras").click();
    await expect(cincoMin).toHaveAttribute("aria-checked", "true");
    await context.close();
  });
}
