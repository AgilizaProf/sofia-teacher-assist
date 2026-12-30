import { test, expect, type Page } from "@playwright/test";
import {
  CONTA,
  JOAO,
  LUCAS,
  MARIA,
  bancoInicial,
  entrar,
  larguras,
  ligar,
  type Linha,
  type Servidor,
} from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — Inclusão: o que faltava na ficha do aluno.
 *
 * 1. O PEI que a Sofia escreveu (página PEI / PDI) vale na ficha: aparece no
 *    topo, na aba PEI, no próximo passo, no quadro da lista, no relatório, na
 *    aula adaptada e na conversa com a Sofia.
 *
 * 2. O aluno que já está na lista da turma entra na Inclusão pelo próprio
 *    cadastro da Inclusão, sem virar um aluno repetido.
 *
 * O banco e a Sofia são de mentira (ver apoio/inclusao/servidorDeMentira.ts).
 */

const cartao = (page: Page, nome: string) => page.locator(".student-card", { hasText: nome });
const topo = (page: Page) => page.locator(".ficha-topo");
const abas = (page: Page) => page.getByRole("tablist", { name: /Partes da ficha/ });
const aba = (page: Page, nome: string) => abas(page).getByRole("tab", { name: nome, exact: true });
const painel = (page: Page) => page.locator(".panel.active");
const proximo = (page: Page) => painel(page).getByRole("region", { name: /^Próximo passo/ });
const janela = (page: Page) => page.locator(".inc-modal-overlay.open .inc-modal");
const avisos = (page: Page) => page.locator("[data-sonner-toast]");
const quadro = (page: Page, nome: string) => page.locator(".inc-res", { hasText: nome });

async function abrirFicha(page: Page, nome = "Lucas Andrade") {
  await cartao(page, nome).click();
  await expect(page.getByRole("heading", { level: 1, name: nome })).toBeVisible();
}

/** Um PEI que a Sofia escreveu e a professora salvou na página PEI / PDI. */
const peiDaSofia = (aluno: string, nome: string, campos: Linha = {}): Linha => ({
  id: `pei-${aluno}-${String(campos.versao ?? 1)}`,
  user_id: CONTA,
  aluno_client_id: aluno,
  aluno_nome: nome,
  bimestre: "1º bimestre",
  versao: 1,
  status: "ativo",
  perfil_aluno: { descricao: `Texto do PEI de ${nome}.` },
  objetivos_longo: [{ objetivo: "Ler frases curtas com autonomia" }],
  objetivos_curto: [{ objetivo: "Reconhecer o próprio nome" }],
  estrategias: {
    comunicacao: ["Rotina visual na mesa"],
    organizacao: [],
    materiais: [],
    interacao: [],
  },
  avaliacao: { como_avaliar: "Observação semanal" },
  responsaveis: {},
  gerado_em: "2026-12-10T15:00:00.000Z",
  ...campos,
});

/** O banco de sempre, com PEIs que a Sofia já escreveu. */
const bancoComPeiDaSofia = (...peis: Linha[]) => ({ ...bancoInicial(), pei_pdi: peis });

/** Anamnese com todos os eixos respondidos. */
const anamneseCompleta = () =>
  Array.from({ length: 14 }, (_, i) => ({
    l: `Eixo ${i + 1}`,
    items: [{ d: "Descritor de teste", s: "consolidado" }],
    obs: "",
  }));

/** PEI da ficha com três das oito partes escritas pela professora. */
const peiComTresPartes = {
  diagnostico: "TEA",
  cid: "F84.0",
  serie: "3º Ano EF",
  potencialidades: "Memória visual muito boa.",
  objetivosLongoPrazo: "Ler frases curtas com autonomia.",
  atualizadoEm: "2026-11-10T12:00:00.000Z",
};

const hoje = () => {
  const d = new Date();
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} · 10:00`;
};
const registro = (n: number, corpo: string, cat = "ped") => ({
  id: `r_teste_${n}`,
  when: hoje(),
  who: "Você",
  cat,
  body: corpo,
});

/** O mínimo para a Sofia aceitar escrever o relatório. */
const paraORelatorio = {
  inc_reg: { [LUCAS]: [registro(1, "Leu três palavras sozinho.")] },
  inc_anam_obs_geral: { [LUCAS]: "Gosta de dinossauros e de montar quebra-cabeças." },
};

const parecerDaSofia = () => ({
  parecer: {
    titulo: "Parecer descritivo",
    resumo: "Lucas avançou na leitura de palavras.",
    pedagogico: "Lê palavras simples.",
    comportamental: "Participa da roda.",
    avancos: ["Leitura"],
    desafios: ["Mudanças de rotina"],
    encaminhamentos: ["Manter rotina visual"],
  },
});

const planoDaSofia = () => ({
  plano: {
    titulo: "Frações com tampinhas",
    objetivo: "Reconhecer metade e um quarto.",
    abertura: "Roda de conversa com tampinhas.",
    desenvolvimento: "Separar tampinhas em grupos iguais.",
    fechamento: "Registrar com desenho.",
    habilidades: [{ codigo: "EF03MA09", descricao: "Metade e quarta parte." }],
    adaptacoes: [{ categoria: "Comunicação", texto: "Usar apoio visual passo a passo." }],
    sugestoes: [{ titulo: "Jogo da metade", descricao: "Dividir figuras ao meio." }],
    materiais: ["Tampinhas"],
  },
});

/** Na aba Relatório: escolhe o formato em tópicos e pede o parecer à Sofia. */
async function pedirParecer(page: Page) {
  await aba(page, "Relatório").click();
  await painel(page).locator("select").nth(3).selectOption("topicos");
  await painel(page)
    .getByRole("button", { name: /(Gerar|Regenerar) com a Sofia/ })
    .click();
}

/**
 * Manda uma pergunta para a Sofia pela conversa e devolve o que ela recebeu
 * sobre a tela aberta (a conversa em si não é respondida aqui).
 */
async function perguntarParaASofia(page: Page): Promise<() => string> {
  let avisoDaTela = "";
  await page.route("**/api/sofia/chat", async (rota) => {
    avisoDaTela = String((rota.request().postDataJSON() as Linha).routeContext ?? "");
    await rota.fulfill({ status: 401, contentType: "application/json", body: "{}" });
  });
  await page.getByRole("button", { name: "Abrir Sofia" }).click();
  const campo = page.getByRole("dialog", { name: "Sofia" }).getByLabel("Mensagem para a Sofia");
  await campo.fill("O que falta para o Lucas?");
  await campo.press("Enter");
  return () => avisoDaTela;
}

test.describe("Inclusão · o PEI escrito com a Sofia vale na ficha do aluno", () => {
  test("o topo da ficha e a aba PEI mostram o PEI escrito com a Sofia, só no aluno que tem", async ({
    page,
    context,
  }) => {
    await ligar(context, {
      banco: bancoComPeiDaSofia(
        peiDaSofia(LUCAS, "Lucas Andrade", { versao: 2 }),
        peiDaSofia(LUCAS, "Lucas Andrade", { versao: 1, gerado_em: "2026-12-01T15:00:00.000Z" }),
      ),
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(topo(page)).toContainText("PEI escrito com a Sofia · salvo em 10/12/2026");
    await aba(page, "PEI").click();
    await expect(painel(page)).toContainText(
      "Escrito com a Sofia: 1º bimestre · versão 2 · salvo em 10/12/2026",
    );
    await expect(painel(page)).not.toContainText("Ainda não começado");
    const verOPei = painel(page).getByRole("link", { name: "Ver o PEI escrito com a Sofia" });
    await expect(verOPei).toHaveAttribute(
      "href",
      new RegExp(`/inclusao/pei\\?(.*&)?aluno=${LUCAS}`),
    );
    // O PEI que existe vem primeiro; o da ficha continua podendo ser preenchido.
    await expect(painel(page).locator(".ficha-acoes > *").first()).toHaveText(
      /Ver o PEI escrito com a Sofia/,
    );
    await expect(painel(page).getByRole("button", { name: "Começar o PEI" })).toHaveCount(0);
    await painel(page).getByRole("button", { name: "Preencher o PEI na ficha" }).click();
    await expect(
      janela(page).getByRole("heading", { name: /Plano Educacional Individualizado · Lucas/ }),
    ).toBeVisible();
    await janela(page).locator(".inc-modal-close").click();

    await page.goBack();
    await page.goto("/inclusao");
    await abrirFicha(page, "Maria Eduarda Silva");
    await expect(topo(page)).not.toContainText("PEI escrito com a Sofia");
    await aba(page, "PEI").click();
    await expect(painel(page)).toContainText("Ainda não começado");
    await expect(
      painel(page).getByRole("link", { name: "Escrever o PEI com a Sofia" }),
    ).toHaveAttribute("href", new RegExp(`/inclusao/pei\\?(.*&)?aluno=${MARIA}`));
  });

  test("depois de salvar o PEI com a Sofia e voltar para a ficha, ela já mostra esse PEI", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "PEI").click();
    await expect(painel(page)).toContainText("Ainda não começado");
    await painel(page).getByRole("link", { name: "Escrever o PEI com a Sofia" }).click();
    await expect(page).toHaveURL(/\/inclusao\/pei\?/);
    await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();
    // A professora salva o PEI na página PEI / PDI (aqui, direto no banco de mentira).
    servidor.banco.pei_pdi.push(peiDaSofia(LUCAS, "Lucas Andrade"));
    await page.goBack();
    await expect(painel(page)).toContainText("Escrito com a Sofia: 1º bimestre · versão 1");
    await expect(topo(page)).toContainText("PEI escrito com a Sofia");
  });

  test("quando a ficha também tem PEI começado, a aba PEI mostra os dois", async ({
    page,
    context,
  }) => {
    await ligar(context, {
      banco: bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")),
      noAparelho: { inc_pei: { [LUCAS]: peiComTresPartes } },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(topo(page)).toContainText("PEI escrito com a Sofia");
    await aba(page, "PEI").click();
    await expect(painel(page)).toContainText("Em construção: 3 de 8 partes preenchidas");
    await expect(painel(page)).toContainText("Escrito com a Sofia: 1º bimestre · versão 1");
    await expect(painel(page).getByRole("button", { name: "Abrir o PEI" })).toBeVisible();
  });

  test("o próximo passo não pede o PEI que a Sofia já escreveu", async ({ page, context }) => {
    await ligar(context, {
      banco: bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")),
      noAparelho: { inc_anam: { [LUCAS]: anamneseCompleta() } },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(
      proximo(page).getByRole("heading", { name: "Próximo passo: registrar as aulas" }),
    ).toBeVisible();
    await expect(proximo(page).getByRole("button", { name: /PEI/ })).toContainText(
      "Escrito com a Sofia",
    );
  });

  test("o quadro da lista conta o PEI escrito com a Sofia como PEI completo", async ({
    page,
    context,
  }) => {
    await ligar(context, {
      banco: bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")),
      noAparelho: { inc_pei: { [MARIA]: peiComTresPartes } },
    });
    await entrar(page, "/inclusao");
    await expect(quadro(page, "PEI completo").locator("b")).toHaveText("1/2");
    await expect(quadro(page, "PEI completo")).toContainText("1 em construção");
  });

  test("o relatório leva o PEI escrito com a Sofia", async ({ page, context }) => {
    const servidor = await ligar(context, {
      banco: bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")),
      sofia: { "gerar-parecer-inclusao": parecerDaSofia },
      noAparelho: paraORelatorio,
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Relatório").click();
    await expect(painel(page)).toContainText("PEI· escrito com a Sofia");
    await expect(painel(page)).toContainText(
      "PEI do aluno será considerado pela Sofia ao gerar este relatório.",
    );
    await expect(painel(page)).not.toContainText("Este aluno não possui PEI salvo");
    await pedirParecer(page);
    await expect(avisos(page).filter({ hasText: "Parecer gerado" })).toContainText(
      "PEI considerado",
    );
    const pedido = servidor.pedidos.filter((p) => p.nome === "gerar-parecer-inclusao").pop();
    expect(String(pedido?.corpo.peiResumo)).toContain("Ler frases curtas com autonomia");
    expect(String(pedido?.corpo.peiResumo)).toContain("Rotina visual na mesa");
    await expect(painel(page)).toContainText("PEI do aluno considerado na geração deste relatório");
  });

  test("só com o PEI escrito com a Sofia já dá para pedir o relatório", async ({
    page,
    context,
  }) => {
    await ligar(context, { banco: bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")) });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Relatório").click();
    await painel(page).locator("select").nth(3).selectOption("topicos");
    await expect(painel(page).getByRole("button", { name: "Gerar com a Sofia" })).toBeEnabled();
  });

  test("com PEI na ficha e PEI escrito com a Sofia, o relatório leva os dois", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, {
      banco: bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")),
      sofia: { "gerar-parecer-inclusao": parecerDaSofia },
      noAparelho: { inc_pei: { [LUCAS]: peiComTresPartes }, ...paraORelatorio },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await pedirParecer(page);
    await expect(avisos(page).filter({ hasText: "Parecer gerado" })).toBeVisible();
    const pedido = servidor.pedidos.filter((p) => p.nome === "gerar-parecer-inclusao").pop();
    expect(String(pedido?.corpo.peiResumo)).toContain("Memória visual muito boa.");
    expect(String(pedido?.corpo.peiResumo)).toContain("Reconhecer o próprio nome");
  });

  test("se o app não consegue ler o PEI escrito com a Sofia, avisa e não gera o relatório sem ele", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, {
      banco: bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")),
      sofia: { "gerar-parecer-inclusao": parecerDaSofia },
      noAparelho: paraORelatorio,
    });
    await page.route(/\/rest\/v1\/pei_pdi\?/, (rota) =>
      rota.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ message: "falhou" }),
      }),
    );
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await pedirParecer(page);
    await expect(
      avisos(page).filter({ hasText: "Não consegui ler o PEI escrito com a Sofia" }),
    ).toBeVisible({ timeout: 20_000 });
    expect(servidor.pedidos.filter((p) => p.nome === "gerar-parecer-inclusao")).toHaveLength(0);
  });

  test("a aula adaptada leva o PEI escrito com a Sofia", async ({ page, context }) => {
    const servidor = await ligar(context, {
      banco: bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")),
      sofia: { "gerar-atividade": planoDaSofia },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Planejamento").click();
    await painel(page).getByRole("button", { name: "Gerar aula adaptada" }).click();
    await janela(page).getByRole("button", { name: "Matemática", exact: true }).click();
    await janela(page).locator('input[placeholder="Ex.: Frações"]').fill("Frações");
    await janela(page).getByRole("button", { name: "Gerar plano com a Sofia" }).click();
    await expect(janela(page)).toContainText("Frações com tampinhas");
    const pedido = servidor.pedidos.filter((p) => p.nome === "gerar-atividade").pop();
    const anotacoes = String((pedido?.corpo.alunoFoco as Linha | undefined)?.anotacoes);
    expect(anotacoes).toContain("PEI vigente");
    expect(anotacoes).toContain("Ler frases curtas com autonomia");
    expect(anotacoes).not.toContain("Sem PEI cadastrado");
  });

  test("na conversa, a Sofia é avisada de que o aluno já tem o PEI que ela escreveu", async ({
    page,
    context,
  }) => {
    await ligar(context, { banco: bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")) });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(topo(page)).toContainText("PEI escrito com a Sofia");
    const avisoDaTela = await perguntarParaASofia(page);
    await expect.poll(avisoDaTela).toContain("PEI: completo.");
  });
});

/** A linha de um aluno no banco de mentira. */
const noBanco = (servidor: Servidor, id: string) =>
  servidor.banco.alunos_inclusao.find((l) => l.id === id) as Linha;

/** Abre a janela "Cadastrar novo aluno" e preenche o nome e a turma. */
async function abrirCadastro(page: Page, nome: string, turma = "") {
  await page.getByRole("button", { name: /Cadastrar aluno PCD/ }).click();
  await expect(janela(page).getByRole("heading", { name: "Cadastrar novo aluno" })).toBeVisible();
  await janela(page).getByLabel("Nome completo").fill(nome);
  if (turma) await janela(page).getByLabel("Turma", { exact: true }).fill(turma);
}

/** No cadastro aberto: escolhe o TEA como diagnóstico. */
async function escolherTea(page: Page) {
  await janela(page).locator("select").nth(1).selectOption("tea");
  await janela(page)
    .getByRole("button", { name: /Adicionar/ })
    .click();
}

test.describe("Inclusão · o aluno que já está na turma entra pelo cadastro", () => {
  test("o cadastro reconhece o aluno da turma e traz para a Inclusão, sem criar outro", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context);
    await entrar(page, "/inclusao");
    await expect(cartao(page, "João Pedro Lima")).toHaveCount(0);
    await abrirCadastro(page, "joão pedro lima", "3º ano A");
    await escolherTea(page);
    await expect(janela(page).getByRole("status")).toContainText(
      "João Pedro Lima já está na turma 3º ano A, fora da Inclusão.",
    );
    await janela(page).getByRole("button", { name: "Trazer para a Inclusão" }).click();
    await expect(
      avisos(page).filter({ hasText: "João Pedro Lima agora está na Inclusão" }),
    ).toBeVisible();
    await expect(avisos(page).filter({ hasText: "Já existe um aluno" })).toHaveCount(0);
    await expect(cartao(page, "João Pedro Lima")).toBeVisible();
    await expect(cartao(page, "João Pedro Lima")).toContainText("TEA");
    await expect(quadro(page, "Alunos PCD").locator("b")).toHaveText("3");
    expect(servidor.banco.alunos_inclusao).toHaveLength(3);
    const joao = noBanco(servidor, JOAO);
    expect(joao).toMatchObject({ nome: "João Pedro Lima", turma: "3º ano A", condicao: "TEA" });
    expect(joao.cids).toEqual(["F84.0"]);
    expect((joao.data as Linha).pcd).toBe("");
  });

  test("sem informar a turma, o aluno da turma também é reconhecido e continua na turma dele", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context);
    await entrar(page, "/inclusao");
    await abrirCadastro(page, "João Pedro Lima");
    await expect(janela(page).getByRole("status")).toContainText(
      "João Pedro Lima já está na turma 3º ano A, fora da Inclusão.",
    );
    await janela(page).getByRole("button", { name: "Trazer para a Inclusão" }).click();
    await expect(cartao(page, "João Pedro Lima")).toBeVisible();
    expect(servidor.banco.alunos_inclusao).toHaveLength(3);
    expect(noBanco(servidor, JOAO)).toMatchObject({ turma: "3º ano A" });
    expect((noBanco(servidor, JOAO).data as Linha).anoEscolar).toBe("3º Ano EF");
  });

  test("com o mesmo nome em outra turma, é outro aluno e o cadastro cria um novo", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context);
    await entrar(page, "/inclusao");
    await abrirCadastro(page, "João Pedro Lima", "5º ano C");
    await expect(janela(page).getByRole("status")).toHaveCount(0);
    await janela(page).getByRole("button", { name: "Salvar aluno" }).click();
    await expect(cartao(page, "João Pedro Lima")).toBeVisible();
    expect(servidor.banco.alunos_inclusao).toHaveLength(4);
    expect((noBanco(servidor, JOAO).data as Linha).pcd).toBe("nao");
  });

  test("quem já está na Inclusão continua sem poder ser cadastrado de novo", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context);
    await entrar(page, "/inclusao");
    await abrirCadastro(page, "Lucas Andrade", "3º ano A");
    await expect(janela(page).getByRole("status")).toHaveCount(0);
    await janela(page).getByRole("button", { name: "Salvar aluno" }).click();
    await expect(
      avisos(page).filter({ hasText: "Já existe um aluno cadastrado com esses dados." }),
    ).toBeVisible();
    expect(servidor.banco.alunos_inclusao).toHaveLength(3);
  });

  test("no celular, o aviso do aluno da turma cabe na janela, sem rolagem para o lado", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirCadastro(page, "João Pedro Lima", "3º ano A");
    const aviso = janela(page).getByRole("status");
    await expect(aviso).toBeVisible();
    await aviso.scrollIntoViewIfNeeded();
    const caixa = await aviso.boundingBox();
    expect(caixa!.x).toBeGreaterThanOrEqual(0);
    expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(390);
    const { conteudo, janela: daJanela } = await larguras(page);
    expect(conteudo).toBeLessThanOrEqual(daJanela);
    await expect(
      janela(page).getByRole("button", { name: "Trazer para a Inclusão" }),
    ).toBeVisible();
  });
});
