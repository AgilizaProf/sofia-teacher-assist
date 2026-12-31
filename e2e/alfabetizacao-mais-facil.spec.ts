import { test, expect } from "@playwright/test";
import { aluno, bancoInicial, entrar, larguras, ligar } from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — Criança alfabetizada mais fácil.
 *
 * Na aba Turma a lista de alunos vem logo depois dos números (os gráficos foram
 * para baixo), o nome do aluno abre a evolução dele e há um atalho para
 * adicionar aluno. A folha da turma (avaliar no papel) passou para a aba
 * Avaliar leitura. Nada foi tirado. O banco é de mentira.
 */

const IDS = ["b1000000-0000-4000-8000-000000000000", "b2000000-0000-4000-8000-000000000000"];

function banco(turmas: string[]) {
  const b = bancoInicial();
  b.alunos_inclusao = [
    aluno(IDS[0], "Ana Clara Souza", { turma: turmas[0] }, { pcd: "nao" }),
    aluno(IDS[1], "Bruno Martins", { turma: turmas[1] ?? turmas[0] }, { pcd: "nao" }),
  ];
  return b;
}

for (const [nome, tela] of [
  ["computador", { width: 1280, height: 800 }],
  ["celular", { width: 390, height: 844 }],
] as const) {
  test(`alfabetização no ${nome}: lista logo no começo e todas as ações`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: tela });
    await ligar(context, { banco: banco(["3º ano A"]) });
    const page = await context.newPage();
    await entrar(page, "/alfabetizacao");

    // Uma turma só: a escolha de turma não aparece.
    await expect(page.getByRole("group", { name: "Turma" })).toHaveCount(0);

    // A lista vem antes dos gráficos.
    const lista = page.getByRole("heading", { name: "Aluno por aluno", exact: true });
    const grafico = page.getByRole("heading", { name: /Leitura: quantos alunos/ });
    await expect(lista).toBeVisible();
    const yLista = (await lista.boundingBox())!.y;
    const yGrafico = (await grafico.boundingBox())!.y;
    expect(yLista).toBeLessThan(yGrafico);
    expect(yLista).toBeLessThan(tela.height);

    // Todas as ações da linha continuam.
    for (const acao of ["Ouvir leitura", "Corrigir texto", "Ver evolução"])
      await expect(page.getByRole("button", { name: acao }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Evolução da turma" })).toBeVisible();
    await expect(page.getByText("Metas de leitura por ano")).toBeVisible();

    // O nome abre a evolução.
    await page.getByRole("button", { name: "Ana Clara Souza" }).click();
    await expect(page.getByRole("dialog", { name: /Ana Clara Souza/ })).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).click();

    // O atalho leva ao campo do nome.
    await page.getByRole("button", { name: "+ Adicionar aluno" }).click();
    await expect(page.locator("#af-novo-nome")).toBeFocused();

    const { conteudo, janela } = await larguras(page);
    expect(conteudo).toBeLessThanOrEqual(janela);

    // A folha da turma fica em Avaliar leitura; os cartões continuam na aba deles.
    await page.getByRole("tab", { name: "Avaliar leitura" }).click();
    await expect(page.getByRole("heading", { name: /folha da turma/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Imprimir a folha da turma/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enviar a foto da folha" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Marcar na tela, sem foto" })).toBeVisible();
    await page.getByRole("tab", { name: "Cartões de leitura" }).click();
    await expect(page.getByRole("heading", { name: /1000 cartões de leitura/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /folha da turma/ })).toHaveCount(0);
    await context.close();
  });
}

test("alfabetização: com duas turmas a escolha de turma aparece", async ({ browser }) => {
  const context = await browser.newContext();
  await ligar(context, { banco: banco(["3º ano A", "3º ano B"]) });
  const page = await context.newPage();
  await entrar(page, "/alfabetizacao");
  const grupo = page.getByRole("group", { name: "Turma" });
  await expect(grupo).toBeVisible();
  await grupo.getByRole("button", { name: "3º ano B" }).click();
  await expect(page.getByRole("button", { name: "Bruno Martins" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ana Clara Souza" })).toHaveCount(0);
  await context.close();
});

test("alfabetização: o QR code da folha abre Avaliar leitura com a folha primeiro", async ({
  browser,
}) => {
  const context = await browser.newContext();
  await ligar(context, { banco: banco(["3º ano A"]) });
  const page = await context.newPage();
  await entrar(page, "/alfabetizacao?folha=4F2A");
  await expect(page.getByRole("tab", { name: "Avaliar leitura" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText("Você abriu pelo QR code da folha")).toBeVisible();
  const folha = (await page.getByRole("heading", { name: /folha da turma/ }).boundingBox())!.y;
  const aluno = (await page.getByRole("heading", { name: /Escolha o aluno/ }).boundingBox())!.y;
  expect(folha).toBeLessThan(aluno);
  await context.close();
});
