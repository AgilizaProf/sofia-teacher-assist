import { test, expect } from "@playwright/test";
import { entrar, larguras, ligar } from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — página de Planejamento mais fácil.
 *
 * O topo tem as quatro entradas em abas baixas (sem a pergunta e o título
 * repetidos), a Semana esconde os focos extras num botão e o Diário junta o
 * resumo num cartão só. Nenhuma função saiu. O banco e a Sofia são de mentira.
 */
for (const [nome, tela] of [
  ["computador", { width: 1280, height: 800 }],
  ["celular", { width: 390, height: 800 }],
] as const) {
  test(`planejamento no ${nome}: abas baixas e as mesmas funções`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: tela });
    await ligar(context);
    const page = await context.newPage();
    await entrar(page, "/planejamento");

    for (const aba of ["Atividade", "Semana", "Semestre", "Diário de bordo"]) {
      await expect(page.getByRole("tab", { name: aba })).toBeVisible();
    }
    await expect(page.getByText("O que você quer planejar?", { exact: true })).toHaveCount(0);
    // O formulário da atividade aparece logo na primeira tela.
    await expect(page.getByRole("button", { name: /Sugerir opções de aula/ })).toBeVisible();
    const tema = await page.getByPlaceholder("Ex.: Sistema solar").boundingBox();
    expect(tema!.y).toBeLessThan(tela.height);

    // Semana: turma e ano, gerar e os focos extras num botão.
    await page.getByRole("tab", { name: "Semana" }).click();
    await page.getByRole("button", { name: /^Semana$/ }).click();
    await expect(page.getByRole("button", { name: /Turma e ano/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Gerar com a Sofia/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Projeto de vida" })).toHaveCount(0);
    await page.getByRole("button", { name: /\+ \d+ focos/ }).click();
    await expect(page.getByRole("button", { name: "Projeto de vida" })).toBeVisible();

    // Diário: humor com nome, relatório e lembrete no mesmo cartão.
    await page.getByRole("tab", { name: "Diário de bordo" }).click();
    await expect(page.getByRole("button", { name: /Muito boa/ })).toBeVisible();
    const resumo = page.locator(".pl-d6-resumo");
    await expect(resumo.getByRole("button", { name: /Ver relatório/ })).toBeVisible();
    await expect(resumo.getByRole("button", { name: /Ativar lembrete/ })).toBeVisible();

    const { conteudo, janela } = await larguras(page);
    expect(conteudo).toBeLessThanOrEqual(janela);
  });
}
