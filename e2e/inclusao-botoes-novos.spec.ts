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
  naNuvem,
  noAparelho,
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
 * 3. Um registro salvo pode ser corrigido e excluído.
 * 4. O aluno pode sair da Inclusão (continua na turma, a ficha fica guardada)
 *    ou ser apagado de vez, com uma segunda confirmação.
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
    // Espera por um botão que só a página PEI / PDI tem: a ficha, que sai da tela
    // um instante depois de o endereço mudar, também tem um título com o nome do aluno.
    await expect(page.getByRole("button", { name: "Trocar de aluno" })).toBeVisible();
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

type Registros = Record<string, Array<{ id: string; body: string; cat: string; who: string }>>;

/** Dois registros do Lucas, escritos no app. */
const doisRegistros = {
  inc_reg: {
    [LUCAS]: [registro(2, "Leu tres palavras sozinho."), registro(1, "Chegou agitado.", "com")],
  },
};

/** Uma anotação sobre o Lucas que a professora mandou pelo WhatsApp. */
const anotacaoDoWhatsapp = (): Linha => ({
  id: "b1111111-1111-4111-8111-111111111111",
  user_id: CONTA,
  status: "confirmado",
  recebido_em: new Date().toISOString(),
  texto: "Lucas pediu ajuda para amarrar o tênis.",
  aluno_id: LUCAS,
  aluno_nome: "Lucas Andrade",
  destino_final: null,
  payload: {},
});

const itemDoRegistro = (page: Page, texto: string) =>
  painel(page).locator(".reg-item", { hasText: texto });

async function abrirRegistros(page: Page) {
  await entrar(page, "/inclusao");
  await abrirFicha(page);
  await aba(page, "Registros").click();
}

test.describe("Inclusão · corrigir e excluir um registro", () => {
  test("corrigir um registro troca só o texto, e a correção fica guardada", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, { noAparelho: doisRegistros });
    await abrirRegistros(page);
    await itemDoRegistro(page, "Leu tres palavras sozinho.")
      .getByRole("button", { name: "Corrigir" })
      .click();
    const campo = painel(page).getByLabel("Texto do registro");
    await expect(campo).toHaveValue("Leu tres palavras sozinho.");
    await campo.fill("Leu três palavras sozinho.");
    await painel(page).getByRole("button", { name: "Salvar correção" }).click();
    await expect(itemDoRegistro(page, "Leu três palavras sozinho.")).toBeVisible();
    await expect(painel(page)).not.toContainText("Leu tres palavras");
    await expect(
      painel(page).getByRole("heading", { name: "Registros pedagógicos · 2" }),
    ).toBeVisible();
    const guardado = (await noAparelho(page, "inc_reg")) as Registros;
    expect(guardado[LUCAS].map((r) => r.body)).toEqual([
      "Leu três palavras sozinho.",
      "Chegou agitado.",
    ]);
    expect(guardado[LUCAS][0]).toMatchObject({ id: "r_teste_2", cat: "ped", who: "Você" });
    await expect
      .poll(() => (naNuvem(servidor, "inc_reg") as Registros | undefined)?.[LUCAS]?.[0]?.body)
      .toBe("Leu três palavras sozinho.");
    await page.reload();
    await expect(itemDoRegistro(page, "Leu três palavras sozinho.")).toBeVisible();
  });

  test("cancelar a correção deixa o registro como estava", async ({ page, context }) => {
    await ligar(context, { noAparelho: doisRegistros });
    await abrirRegistros(page);
    await itemDoRegistro(page, "Chegou agitado.").getByRole("button", { name: "Corrigir" }).click();
    await painel(page).getByLabel("Texto do registro").fill("Outro texto.");
    await painel(page).getByRole("button", { name: "Cancelar" }).click();
    await expect(itemDoRegistro(page, "Chegou agitado.")).toBeVisible();
    await expect(painel(page)).not.toContainText("Outro texto.");
    await expect(painel(page).getByLabel("Texto do registro")).toHaveCount(0);
    const guardado = (await noAparelho(page, "inc_reg")) as Registros;
    expect(guardado[LUCAS].map((r) => r.body)).toEqual([
      "Leu tres palavras sozinho.",
      "Chegou agitado.",
    ]);
  });

  test("não dá para salvar uma correção sem texto", async ({ page, context }) => {
    await ligar(context, { noAparelho: doisRegistros });
    await abrirRegistros(page);
    await itemDoRegistro(page, "Chegou agitado.").getByRole("button", { name: "Corrigir" }).click();
    await painel(page).getByLabel("Texto do registro").fill("   ");
    await expect(painel(page).getByRole("button", { name: "Salvar correção" })).toBeDisabled();
  });

  test("excluir um registro pede confirmação e tira só aquele", async ({ page, context }) => {
    const servidor = await ligar(context, { noAparelho: doisRegistros });
    await abrirRegistros(page);
    let pergunta = "";
    page.once("dialog", (d) => {
      pergunta = d.message();
      void d.accept();
    });
    await itemDoRegistro(page, "Chegou agitado.").getByRole("button", { name: "Excluir" }).click();
    await expect(itemDoRegistro(page, "Chegou agitado.")).toHaveCount(0);
    expect(pergunta).toContain("Excluir este registro?");
    expect(pergunta).toContain("Chegou agitado.");
    await expect(avisos(page).filter({ hasText: "Registro excluído" })).toBeVisible();
    await expect(itemDoRegistro(page, "Leu tres palavras sozinho.")).toBeVisible();
    await expect(
      painel(page).getByRole("heading", { name: "Registros pedagógicos · 1" }),
    ).toBeVisible();
    const guardado = (await noAparelho(page, "inc_reg")) as Registros;
    expect(guardado[LUCAS].map((r) => r.id)).toEqual(["r_teste_2"]);
    await expect
      .poll(() => (naNuvem(servidor, "inc_reg") as Registros | undefined)?.[LUCAS]?.length)
      .toBe(1);
  });

  test("se a professora desiste na confirmação, o registro fica", async ({ page, context }) => {
    await ligar(context, { noAparelho: doisRegistros });
    await abrirRegistros(page);
    page.once("dialog", (d) => void d.dismiss());
    await itemDoRegistro(page, "Chegou agitado.").getByRole("button", { name: "Excluir" }).click();
    await expect(itemDoRegistro(page, "Chegou agitado.")).toBeVisible();
    await expect(
      painel(page).getByRole("heading", { name: "Registros pedagógicos · 2" }),
    ).toBeVisible();
  });

  test("anotação que veio pelo WhatsApp pode ser excluída, mas não é corrigida aqui", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, {
      banco: { ...bancoInicial(), whatsapp_entradas: [anotacaoDoWhatsapp()] },
      noAparelho: doisRegistros,
    });
    await abrirRegistros(page);
    const doWhatsapp = itemDoRegistro(page, "Lucas pediu ajuda para amarrar o tênis.");
    await expect(doWhatsapp).toContainText("Pelo WhatsApp");
    await expect(doWhatsapp.getByRole("button", { name: "Corrigir" })).toHaveCount(0);
    page.once("dialog", (d) => void d.accept());
    await doWhatsapp.getByRole("button", { name: "Excluir" }).click();
    await expect(doWhatsapp).toHaveCount(0);
    await expect(avisos(page).filter({ hasText: "Registro excluído" })).toBeVisible();
    expect(servidor.banco.whatsapp_entradas[0]).toMatchObject({ status: "descartado" });
    await expect(
      painel(page).getByRole("heading", { name: "Registros pedagógicos · 2" }),
    ).toBeVisible();
  });

  test("no celular, os botões do registro e a caixa de correção cabem na tela", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ligar(context, { noAparelho: doisRegistros });
    await abrirRegistros(page);
    const item = itemDoRegistro(page, "Chegou agitado.");
    for (const nome of ["Corrigir", "Excluir"]) {
      const caixa = await item.getByRole("button", { name: nome }).boundingBox();
      expect(caixa!.x).toBeGreaterThanOrEqual(0);
      expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(390);
      expect(caixa!.height).toBeGreaterThanOrEqual(36);
    }
    await item.getByRole("button", { name: "Corrigir" }).click();
    const campo = await painel(page).getByLabel("Texto do registro").boundingBox();
    expect(campo!.x).toBeGreaterThanOrEqual(0);
    expect(campo!.x + campo!.width).toBeLessThanOrEqual(390);
    const { conteudo, janela: daJanela } = await larguras(page);
    expect(conteudo).toBeLessThanOrEqual(daJanela);
  });
});

/** Na ficha aberta: Editar e, na janela, o botão que leva às duas saídas. */
async function abrirSaidas(page: Page) {
  await topo(page).getByRole("button", { name: "Editar" }).click();
  await expect(janela(page).getByRole("heading", { name: "Editar dados do aluno" })).toBeVisible();
  await janela(page).getByRole("button", { name: "Tirar da Inclusão ou apagar" }).click();
}
const saida = (page: Page, nome: string) => janela(page).getByRole("region", { name: nome });

/** O que o app guarda por aluno, para ver o que sobra depois de tirar ou apagar. */
const fichasGuardadas = {
  inc_reg: {
    [LUCAS]: [registro(2, "Leu tres palavras sozinho."), registro(1, "Chegou agitado.", "com")],
    [MARIA]: [registro(3, "Fez a atividade com apoio.")],
  },
  inc_pei: { [LUCAS]: peiComTresPartes },
  inc_anam_obs_geral: { [LUCAS]: "Gosta de dinossauros.", [MARIA]: "Gosta de desenhar." },
};

test.describe("Inclusão · tirar o aluno da Inclusão ou apagar", () => {
  test("Editar mostra as duas saídas, e Voltar volta para os dados do aluno", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirSaidas(page);
    await expect(
      janela(page).getByRole("heading", { name: "Tirar Lucas da Inclusão ou apagar" }),
    ).toBeVisible();
    await expect(saida(page, "Tirar da Inclusão")).toContainText(
      "Lucas deixa de aparecer na Inclusão e continua na turma 3º ano A.",
    );
    await expect(saida(page, "Tirar da Inclusão")).toContainText("fica guardada");
    await expect(saida(page, "Tirar da Inclusão")).toContainText(
      "O diagnóstico, o CID e o AEE saem do cadastro.",
    );
    await expect(saida(page, "Apagar o aluno")).toContainText("Não dá para desfazer.");
    await janela(page).getByRole("button", { name: "Voltar" }).click();
    await expect(
      janela(page).getByRole("heading", { name: "Editar dados do aluno" }),
    ).toBeVisible();
    await expect(janela(page).getByRole("button", { name: "Salvar alterações" })).toBeVisible();
  });

  test("tirar da Inclusão: o aluno sai da lista, continua na turma e a ficha volta junto se ele voltar", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, { noAparelho: fichasGuardadas });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirSaidas(page);
    await saida(page, "Tirar da Inclusão")
      .getByRole("button", { name: "Tirar da Inclusão" })
      .click();
    await expect(avisos(page).filter({ hasText: "Lucas Andrade saiu da Inclusão" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Inclusão" })).toBeVisible();
    await expect(cartao(page, "Lucas Andrade")).toHaveCount(0);
    await expect(quadro(page, "Alunos PCD").locator("b")).toHaveText("1");
    expect(servidor.banco.alunos_inclusao).toHaveLength(3);
    const lucas = noBanco(servidor, LUCAS);
    expect(lucas).toMatchObject({
      nome: "Lucas Andrade",
      turma: "3º ano A",
      condicao: null,
      cid: null,
      cids: [],
      aee: null,
    });
    expect((lucas.data as Linha).pcd).toBe("nao");
    const guardado = (await noAparelho(page, "inc_reg")) as Registros;
    expect(guardado[LUCAS]).toHaveLength(2);

    await abrirCadastro(page, "Lucas Andrade", "3º ano A");
    await expect(janela(page).getByRole("status")).toContainText(
      "Lucas Andrade já está na turma 3º ano A, fora da Inclusão.",
    );
    await janela(page).getByRole("button", { name: "Trazer para a Inclusão" }).click();
    await abrirFicha(page);
    await aba(page, "Registros").click();
    await expect(
      painel(page).getByRole("heading", { name: "Registros pedagógicos · 2" }),
    ).toBeVisible();
    await expect(topo(page)).toContainText("PEI em construção (3 de 8)");
  });

  test("apagar o aluno pede uma segunda confirmação e apaga o aluno e a ficha dele", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, {
      banco: {
        ...bancoComPeiDaSofia(peiDaSofia(LUCAS, "Lucas Andrade")),
        whatsapp_entradas: [anotacaoDoWhatsapp()],
      },
      noAparelho: fichasGuardadas,
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirSaidas(page);
    const apagar = saida(page, "Apagar o aluno");
    await apagar.getByRole("button", { name: "Apagar o aluno" }).click();
    await expect(apagar).toContainText("Tem certeza?");
    expect(servidor.banco.alunos_inclusao).toHaveLength(3);
    await apagar.getByRole("button", { name: "Sim, apagar Lucas Andrade" }).click();
    await expect(
      avisos(page).filter({ hasText: "Cadastro de Lucas Andrade apagado" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Inclusão" })).toBeVisible();
    await expect(cartao(page, "Lucas Andrade")).toHaveCount(0);
    await expect(cartao(page, "Maria Eduarda Silva")).toBeVisible();
    await expect(quadro(page, "Alunos PCD").locator("b")).toHaveText("1");

    expect(servidor.banco.alunos_inclusao.map((l) => l.id)).toEqual([MARIA, JOAO]);
    expect(servidor.banco.whatsapp_entradas[0]).toMatchObject({ status: "descartado" });
    // Os PEIs escritos com a Sofia ficam guardados na página PEI / PDI.
    expect(servidor.banco.pei_pdi).toHaveLength(1);

    const registros = (await noAparelho(page, "inc_reg")) as Registros;
    expect(Object.keys(registros)).toEqual([MARIA]);
    expect(registros[MARIA]).toHaveLength(1);
    expect(Object.keys((await noAparelho(page, "inc_pei")) as Linha)).toEqual([]);
    expect((await noAparelho(page, "inc_anam_obs_geral")) as Linha).toEqual({
      [MARIA]: "Gosta de desenhar.",
    });
    await expect
      .poll(() => Object.keys((naNuvem(servidor, "inc_reg") as Registros | undefined) ?? {}))
      .toEqual([MARIA]);
    await expect
      .poll(() => Object.keys((naNuvem(servidor, "inc_pei") as Linha | undefined) ?? { x: 1 }))
      .toEqual([]);
  });

  test("desistir de apagar não muda nada", async ({ page, context }) => {
    const servidor = await ligar(context, { noAparelho: fichasGuardadas });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirSaidas(page);
    const apagar = saida(page, "Apagar o aluno");
    await apagar.getByRole("button", { name: "Apagar o aluno" }).click();
    await apagar.getByRole("button", { name: "Não apagar" }).click();
    await expect(apagar.getByRole("button", { name: "Apagar o aluno" })).toBeVisible();
    await expect(apagar).not.toContainText("Tem certeza?");
    await janela(page).locator(".inc-modal-close").click();
    await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();
    expect(servidor.banco.alunos_inclusao).toHaveLength(3);
    expect(servidor.escritas.filter((e) => e.tabela === "alunos_inclusao")).toHaveLength(0);
    // Abrir de novo começa pelos dados do aluno, não pela confirmação.
    await topo(page).getByRole("button", { name: "Editar" }).click();
    await expect(janela(page).getByRole("button", { name: "Salvar alterações" })).toBeVisible();
  });

  test("se o banco não deixa apagar o aluno, a ficha dele não é apagada", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, {
      banco: { ...bancoInicial(), whatsapp_entradas: [anotacaoDoWhatsapp()] },
      noAparelho: fichasGuardadas,
    });
    await page.route(/\/rest\/v1\/alunos_inclusao\?/, (rota) =>
      rota.request().method() === "DELETE"
        ? rota.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ message: "falhou" }),
          })
        : rota.fallback(),
    );
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirSaidas(page);
    const apagar = saida(page, "Apagar o aluno");
    await apagar.getByRole("button", { name: "Apagar o aluno" }).click();
    await apagar.getByRole("button", { name: "Sim, apagar Lucas Andrade" }).click();
    await expect(
      avisos(page).filter({ hasText: "Não foi possível apagar o(a) aluno(a)" }),
    ).toBeVisible({ timeout: 20_000 });
    expect(servidor.banco.alunos_inclusao).toHaveLength(3);
    const registros = (await noAparelho(page, "inc_reg")) as Registros;
    expect(registros[LUCAS]).toHaveLength(2);
    // A anotação que veio pelo WhatsApp também continua na ficha.
    expect(servidor.banco.whatsapp_entradas[0]).toMatchObject({ status: "confirmado" });
    await janela(page).locator(".inc-modal-close").click();
    await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();
    await aba(page, "Registros").click();
    await expect(
      painel(page).getByRole("heading", { name: "Registros pedagógicos · 3" }),
    ).toBeVisible();
  });

  test("se o banco responde sem ter apagado ninguém, a ficha do aluno não é apagada", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, { noAparelho: fichasGuardadas });
    // O banco aceita o pedido, mas não apaga nenhuma linha (por exemplo, com o login vencido).
    await page.route(/\/rest\/v1\/alunos_inclusao\?/, (rota) => {
      const pedido = rota.request();
      if (pedido.method() !== "DELETE") return rota.fallback();
      const querLinhas = (pedido.headers()["prefer"] ?? "").includes("return=representation");
      return rota.fulfill({
        status: querLinhas ? 200 : 204,
        headers: { "access-control-allow-origin": "*", "content-type": "application/json" },
        body: querLinhas ? "[]" : "",
      });
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirSaidas(page);
    const apagar = saida(page, "Apagar o aluno");
    await apagar.getByRole("button", { name: "Apagar o aluno" }).click();
    await apagar.getByRole("button", { name: "Sim, apagar Lucas Andrade" }).click();
    await expect(
      avisos(page).filter({ hasText: "Não foi possível apagar o(a) aluno(a)" }),
    ).toBeVisible({ timeout: 20_000 });
    expect(servidor.banco.alunos_inclusao).toHaveLength(3);
    const registros = (await noAparelho(page, "inc_reg")) as Registros;
    expect(registros[LUCAS]).toHaveLength(2);
    expect(Object.keys((await noAparelho(page, "inc_pei")) as Linha)).toEqual([LUCAS]);
  });

  test("no celular, as duas saídas cabem na janela, sem rolagem para o lado", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirSaidas(page);
    for (const nome of ["Tirar da Inclusão", "Apagar o aluno"]) {
      const botao = saida(page, nome).getByRole("button", { name: nome });
      await botao.scrollIntoViewIfNeeded();
      const caixa = await botao.boundingBox();
      expect(caixa!.x).toBeGreaterThanOrEqual(0);
      expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(390);
      expect(caixa!.height).toBeGreaterThanOrEqual(40);
    }
    const { conteudo, janela: daJanela } = await larguras(page);
    expect(conteudo).toBeLessThanOrEqual(daJanela);
  });
});
