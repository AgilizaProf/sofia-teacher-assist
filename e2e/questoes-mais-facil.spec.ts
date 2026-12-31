import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { entrar, larguras, ligar } from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — página de Questões mais fácil.
 *
 * O Início mostra as sete ferramentas em duas listas curtas, cada uma abre a
 * mesma seção de antes; as seções mostram só a primeira frase da explicação
 * (o resto em "Como funciona"); no banco, Ano e Buscar ficam à vista e os
 * outros filtros em "Mais filtros". O banco vem das funções de mentira.
 */

const PARTES = [1, 2, 3].map((n) => {
  const t = readFileSync(`supabase/functions/banco-questoes-${n}/_gerado/parte.ts`, "utf8");
  return Buffer.from(t.match(/PARTE_BASE64 = "([^"]+)"/)![1], "base64");
});

const FERRAMENTAS: Array<[string, string]> = [
  ["banco", "Banco de questões"],
  ["gerador", "Gerador de simulados"],
  ["redacao", "Produção textual"],
  ["minhas", "Minhas questões"],
  ["leitor", "Leitor QR"],
  ["resultados", "Resultados e reforço"],
  ["alunos", "Alunos e turmas"],
];

async function abrir(page: Page) {
  await entrar(page, "/questoes").catch(() => {
    /* o título da página vai para dentro da ferramenta quando ela carrega */
  });
  const frame = page.frameLocator("iframe.tl-frame");
  await expect(frame.locator(".ini-item").first()).toBeVisible({ timeout: 60_000 });
  return frame;
}

for (const [nome, tela] of [
  ["computador", { width: 1280, height: 800 }],
  ["celular", { width: 390, height: 844 }],
] as const) {
  test(`questões no ${nome}: ferramentas em lista, seções e filtros do banco`, async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ viewport: tela });
    await ligar(context);
    await context.route(/\/functions\/v1\/banco-questoes-(\d)/, (rota) => {
      const n = Number(rota.request().url().match(/banco-questoes-(\d)/)![1]);
      return rota.fulfill({
        status: 200,
        headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" },
        body: PARTES[n - 1],
      });
    });
    const page = await context.newPage();
    const frame = await abrir(page);

    await expect(frame.getByRole("heading", { name: "Montar a prova" })).toBeVisible();
    await expect(frame.getByRole("heading", { name: "Corrigir e acompanhar" })).toBeVisible();
    await expect(frame.locator(".ini-item")).toHaveCount(FERRAMENTAS.length);
    await expect(frame.locator("#ver-novas")).toBeVisible();
    await expect(frame.locator(".ini-resumo > div")).toHaveCount(6);

    // Cada linha abre a mesma seção de antes, e "← Início" volta.
    for (const [k, titulo] of FERRAMENTAS) {
      await frame.locator(`.ini-item[data-ir="${k}"]`).click();
      await expect(frame.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
      await frame.locator("#voltar-ini").click();
      await expect(frame.locator(".ini-item").first()).toBeVisible();
    }

    // Seção: primeira frase à vista, o resto em "Como funciona".
    await frame.locator('.ini-item[data-ir="gerador"]').click();
    const mais = frame.locator(".cab-mais");
    await expect(mais.getByText(/tipos de prova A, B, C e D/)).toBeHidden();
    await mais.locator("summary").click();
    await expect(mais.getByText(/tipos de prova A, B, C e D/)).toBeVisible();
    await frame.locator("#voltar-ini").click();

    // Banco: Ano e Buscar à vista; os outros filtros em "Mais filtros", que continuam funcionando.
    await frame.locator('.ini-item[data-ir="banco"]').click();
    await expect(frame.locator("#f-ano")).toBeVisible();
    await expect(frame.locator("#f-busca")).toBeVisible();
    await expect(frame.locator("#f-nivel")).toBeHidden();
    await frame.locator("#f-mais summary").click();
    await frame.locator("#f-nivel").selectOption("3");
    // depois de filtrar, "Mais filtros" continua aberto e mostra quantos estão em uso
    await expect(frame.locator("#f-nivel")).toBeVisible();
    await expect(frame.locator("#f-nivel")).toHaveValue("3");
    await expect(frame.locator("#f-mais summary .cont")).toHaveText("1");
    if (nome === "celular") {
      // No celular, sem rolar para o lado: os componentes viram uma caixa de escolha.
      await expect(frame.locator(".pilulas-disc")).toBeHidden();
      await frame.locator("#f-disc").selectOption("MAT");
      await expect(frame.locator("#f-disc")).toHaveValue("MAT");
    } else {
      await expect(frame.locator("#f-disc")).toBeHidden();
      await frame.locator('[data-disc="MAT"]').click();
      await expect(frame.locator('[data-disc="MAT"]')).toHaveAttribute("aria-pressed", "true");
    }
    await expect(frame.locator(".questao").first()).toBeVisible();

    const { conteudo, janela } = await larguras(page);
    expect(conteudo).toBeLessThanOrEqual(janela);
    // nada rola para o lado dentro da ferramenta
    const dentro = await page.frames().find((f) => f.url().includes("questoes.html"))!.evaluate(() => ({
      conteudo: document.documentElement.scrollWidth,
      janela: document.documentElement.clientWidth,
    }));
    expect(dentro.conteudo).toBeLessThanOrEqual(dentro.janela);
    await context.close();
  });
}
