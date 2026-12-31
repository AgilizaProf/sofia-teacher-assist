import { test, expect } from "@playwright/test";
import { entrar, larguras, ligar } from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — página de Pareceres mais fácil.
 *
 * O topo tem uma ação principal e cinco botões pequenos (nada foi tirado), a
 * contagem por situação fica só nas abas da lista e a lista de alunos aparece
 * logo abaixo. O banco e a Sofia são de mentira.
 */

const ACOES = [
  "Gerar pareceres em lote",
  "Cadastrar aluno",
  "Imprimir ou baixar PDF",
  "Editor de relatório",
  "Período de avaliação",
  "Como funciona",
];

for (const [nome, tela] of [
  ["computador", { width: 1280, height: 800 }],
  ["celular", { width: 390, height: 800 }],
  ["celular estreito", { width: 360, height: 780 }],
] as const) {
  test(`pareceres no ${nome}: todas as ações, abas com a contagem e lista logo no começo`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: tela });
    await ligar(context);
    const page = await context.newPage();
    await entrar(page, "/relatorios");

    for (const acao of ACOES) {
      await expect(page.locator(".rel-action", { hasText: acao })).toBeVisible();
    }
    // A contagem fica nas abas; o bloco repetido de situação saiu.
    await expect(page.getByRole("tab", { name: /^Todos\s*3/ })).toBeVisible();
    await expect(page.getByRole("tab", { name: /^A fazer\s*3/ })).toBeVisible();
    await expect(page.locator(".rel-kpis")).toHaveCount(0);
    // Sem parecer finalizado, o bloco de finalizados não ocupa espaço.
    await expect(page.getByText("Finalizados recentemente")).toHaveCount(0);

    // O primeiro aluno aparece sem precisar rolar muito.
    const primeiro = page.locator(".rel-card").first();
    await expect(primeiro).toBeVisible();
    const caixa = await primeiro.boundingBox();
    expect(caixa!.y).toBeLessThan(tela.height);

    const { conteudo, janela } = await larguras(page);
    expect(conteudo).toBeLessThanOrEqual(janela);
    // Nenhuma aba fica cortada para o lado: as cinco cabem na tela.
    for (const abaDaLista of await page.getByRole("tab").all()) {
      const c = await abaDaLista.boundingBox();
      expect(c!.x).toBeGreaterThanOrEqual(0);
      expect(c!.x + c!.width).toBeLessThanOrEqual(tela.width);
    }
    // O selo PCD fica numa linha só, sem quebrar letra por letra.
    const selo = await page.locator(".rel-badge.pcd").first().boundingBox();
    expect(selo!.height).toBeLessThan(30);

    // O período continua podendo ser mudado: geral (ação) e por aluno (janela do aluno).
    await primeiro.click();
    await expect(page.getByText("Período avaliado")).toBeVisible();

    // Avaliar BNCC: opções por extenso, marcar a área toda, limpar e copiar para a turma.
    await page.locator(".rel-modal").getByRole("button", { name: /Avaliar/ }).click();
    const item = page.locator(".rel-bncc-row").first();
    for (const opcao of ["Não observada", "Não alcançada", "Em desenvolvimento", "Consolidada"]) {
      await expect(item.getByRole("button", { name: opcao })).toBeVisible();
    }
    await item.getByRole("button", { name: "Consolidada" }).click();
    await expect(item.getByRole("button", { name: "Consolidada" })).toHaveAttribute("aria-pressed", "true");
    const area = page.locator(".rel-bncc-area").first();
    await area.getByRole("combobox").selectOption({ label: "Em desenvolvimento" });
    await expect(item.getByRole("button", { name: "Em desenvolvimento" })).toHaveAttribute("aria-pressed", "true");
    await area.getByRole("combobox").selectOption({ label: "Limpar esta área" });
    await expect(item.locator('button[aria-pressed="true"]')).toHaveCount(0);
    await expect(area.getByRole("button", { name: "Copiar para a turma" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Observações sobre o aluno/ })).toBeAttached();
    await expect(page.getByRole("button", { name: "Limpar avaliação" })).toBeAttached();
    await expect(page.getByRole("button", { name: "Salvar e fechar" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Gerar parecer com a Sofia/ })).toBeVisible();
    // A lista de itens ocupa a maior parte da janela (antes sobrava uma faixa pequena no celular).
    const lista = await page.locator(".rel-bncc-lista").boundingBox();
    expect(lista!.height).toBeGreaterThan(tela.height * 0.4);
    // Cada opção cabe no seu botão, sem quebrar a palavra no meio.
    const estouro = await item.locator(".rel-bncc-btns button").evaluateAll((bs) =>
      bs.filter((b) => b.scrollWidth > b.clientWidth + 1 || b.clientHeight > 60).length,
    );
    expect(estouro).toBe(0);
    await context.close();
  });
}
