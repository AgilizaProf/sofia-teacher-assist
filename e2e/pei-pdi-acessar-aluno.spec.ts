import { test, expect, type BrowserContext, type Page, type Route } from "@playwright/test";

/**
 * E2E — página PEI / PDI: primeiro acessar o aluno, depois escrever o PEI com a Sofia.
 *
 * A regra: a primeira tela só mostra os alunos, cada um com "Acessar". O botão
 * "Escrever o PEI com a Sofia" só aparece dentro do aluno. Trocar de aluno
 * fecha o PEI aberto, para o PEI de um aluno nunca ser salvo no nome de outro.
 *
 * O teste não fala com ninguém de fora: o banco (Supabase) e a Sofia são
 * respondidos aqui mesmo, com alunos inventados.
 */

const CONTA = "11111111-1111-4111-8111-111111111111";
const LUCAS = "a1111111-1111-4111-8111-111111111111";
const MARIA = "a2222222-2222-4222-8222-222222222222";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-expose-headers": "*",
};
const parte = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

type Linha = Record<string, unknown>;
type Banco = { alunos_inclusao: Linha[]; pei_pdi: Linha[]; profiles: Linha[] };

function aluno(
  id: string,
  nome: string,
  turma: string,
  condicao: string,
  cid: string,
  data: Linha = {},
): Linha {
  const agora = new Date().toISOString();
  return {
    id,
    user_id: CONTA,
    nome,
    turma,
    condicao,
    cid,
    cids: cid ? [cid.replace("CID ", "")] : [],
    idade: null,
    client_id: null,
    nivel: null,
    faixa_etaria: null,
    observacoes: null,
    aee: "AEE a definir",
    nivel_suporte: null,
    ano_referencia_pedagogico: null,
    created_at: agora,
    updated_at: agora,
    data: {
      initials: nome.slice(0, 2).toUpperCase(),
      anoEscolar: "3º Ano EF",
      anamnese: "0/14",
      registros: "0",
      ...data,
    },
  };
}

function bancoInicial(): Banco {
  return {
    alunos_inclusao: [
      aluno(LUCAS, "Lucas Andrade", "3º ano A", "TEA", "CID F84.0"),
      aluno(MARIA, "Maria Eduarda Silva", "3º ano A", "TDAH", "CID F90.0"),
      // Aluno da turma sem deficiência: não entra na Inclusão nem no PEI.
      aluno("a4444444-4444-4444-8444-444444444444", "João Pedro Lima", "3º ano A", "", "", {
        pcd: "nao",
      }),
    ],
    pei_pdi: [],
    profiles: [
      {
        id: CONTA,
        user_id: CONTA,
        nome: "Professora Ana",
        onboarding_concluido: true,
        telefone: "11987654321",
      },
    ],
  };
}

/** O PEI que a Sofia de mentira devolve: o texto leva o nome do aluno pedido. */
const peiDaSofia = (alunoNome: string) => ({
  pei: {
    perfil_aluno: {
      descricao: `Texto do PEI de ${alunoNome}.`,
      pontos_fortes: ["Memória visual"],
      areas_suporte: ["Mudanças de rotina"],
    },
    objetivos_longo: [
      { id: "L1", objetivo: "Ler frases curtas", criterio_avaliacao: "Lê 5 frases" },
    ],
    objetivos_curto: [
      { id: "C1", objetivo: "Ler palavras de duas sílabas", indicador: "8 de 10 palavras" },
    ],
    estrategias: {
      comunicacao: ["Frases curtas"],
      organizacao: ["Rotina visual"],
      materiais: ["Fichas"],
      interacao: ["Duplas"],
    },
    avaliacao: { como_avaliar: "Observação diária", instrumentos: ["Portfólio"] },
    responsaveis: { lista: ["Professora regente"], periodicidade_revisao: "Bimestral" },
  },
});

/** Liga o app a um banco de mentira, guardado na memória do teste. */
async function ligar(
  context: BrowserContext,
  opcoes: { demoraDaSofia?: number } = {},
): Promise<{ banco: Banco; pedidosSofia: Linha[] }> {
  const banco = bancoInicial();
  const pedidosSofia: Linha[] = [];
  const usuario = {
    id: CONTA,
    aud: "authenticated",
    role: "authenticated",
    email: "professora@example.com",
    created_at: new Date(Date.now() - 200 * 864e5).toISOString(),
    email_confirmed_at: new Date(Date.now() - 200 * 864e5).toISOString(),
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { name: "Professora Ana" },
    identities: [],
  };
  const json = (corpo: unknown, status = 200) => ({
    status,
    headers: { ...CORS, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
    try {
      localStorage.setItem(
        "agp_cookies",
        JSON.stringify({ v: 1, escolha: "recusado", em: Date.now() }),
      );
    } catch {
      /* sem armazenamento */
    }
  });
  await context.routeWebSocket(/\/realtime\/v1\//, () => {});
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(facebook\.(com|net)|fbcdn\.net)\//, (rota) =>
    rota.fulfill({ status: 200, contentType: "application/javascript", body: "" }),
  );
  await context.route(/\/(auth|storage)\/v1\//, (rota) => {
    const pedido = rota.request();
    if (pedido.method() === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    const caminho = new URL(pedido.url()).pathname;
    if (caminho.endsWith("/auth/v1/logout")) return rota.fulfill({ status: 204, headers: CORS });
    return rota.fulfill(json(caminho.endsWith("/auth/v1/user") ? usuario : []));
  });
  await context.route(/\/functions\/v1\//, async (rota) => {
    const pedido = rota.request();
    if (pedido.method() === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    const nome = new URL(pedido.url()).pathname.split("/functions/v1/")[1];
    const corpo = JSON.parse(pedido.postData() ?? "{}") as Linha;
    if (nome !== "gerar-pei") return rota.fulfill(json({}));
    pedidosSofia.push(corpo);
    // A Sofia de verdade leva uns 25 segundos; aqui dá para pedir uma demora menor.
    if (opcoes.demoraDaSofia)
      await new Promise((pronto) => setTimeout(pronto, opcoes.demoraDaSofia));
    return rota.fulfill(json(peiDaSofia(String(corpo.aluno)))).catch(() => {
      /* a página já saiu */
    });
  });
  await context.route(/\/rest\/v1\//, (rota) => {
    const pedido = rota.request();
    const metodo = pedido.method();
    if (metodo === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    const url = new URL(pedido.url());
    const nome = url.pathname.replace(/^\/rest\/v1\//, "");
    if (nome === "rpc/garantir_creditos_usuario")
      return rota.fulfill(
        json({ creditos_disponiveis: 500, creditos_totais: 500, creditos_utilizados: 0 }),
      );
    if (nome.startsWith("rpc/")) return rota.fulfill(json(null));
    const umaSo = (pedido.headers()["accept"] ?? "").includes("vnd.pgrst.object");
    const tabela = (banco as unknown as Record<string, Linha[] | undefined>)[nome];
    // Tabela que este banco pequeno não tem: o app recebe "nada".
    if (!tabela) {
      if (metodo !== "GET") return rota.fulfill({ status: 201, headers: CORS, body: "" });
      return umaSo
        ? rota.fulfill(json({ code: "PGRST116", message: "0 rows" }, 406))
        : rota.fulfill(json([]));
    }
    const filtros = [...url.searchParams.entries()].filter(
      ([chave]) => !["select", "order", "limit", "on_conflict"].includes(chave),
    );
    const serve = (linha: Linha) =>
      filtros.every(([chave, valor]) => {
        if (valor.startsWith("eq.")) return String(linha[chave]) === valor.slice(3);
        if (valor.startsWith("in."))
          return valor
            .slice(4, -1)
            .split(",")
            .map((v) => v.replace(/^"|"$/g, ""))
            .includes(String(linha[chave]));
        return true;
      });
    const responder = (linhas: Linha[], status = 200) => {
      if (!umaSo) return rota.fulfill(json(linhas, status));
      return linhas.length === 1
        ? rota.fulfill(json(linhas[0], status))
        : rota.fulfill(json({ code: "PGRST116", message: "0 rows" }, 406));
    };
    if (metodo === "GET" || metodo === "HEAD") {
      let linhas = tabela.filter(serve);
      if (nome === "pei_pdi")
        linhas = [...linhas].sort((a, b) => String(b.gerado_em).localeCompare(String(a.gerado_em)));
      return responder(linhas);
    }
    const corpo = JSON.parse(pedido.postData() ?? "null") as Linha | Linha[] | null;
    if (metodo === "POST") {
      const novas = (Array.isArray(corpo) ? corpo : [corpo ?? {}]).map((linha, i) => ({
        id: `pei-${tabela.length + i + 1}`,
        user_id: CONTA,
        created_at: new Date().toISOString(),
        // Cada PEI salvo fica um segundo depois do anterior, para a ordem da lista ser estável.
        gerado_em: new Date(Date.now() + (tabela.length + i) * 1000).toISOString(),
        ...linha,
      }));
      tabela.push(...novas);
      return responder(novas, 201);
    }
    if (metodo === "PATCH") {
      const alvo = tabela.filter(serve);
      alvo.forEach((linha) => Object.assign(linha, corpo));
      return responder(alvo);
    }
    if (metodo === "DELETE") {
      const fica = tabela.filter((linha) => !serve(linha));
      tabela.length = 0;
      tabela.push(...fica);
      return rota.fulfill({ status: 204, headers: CORS });
    }
    return rota.fulfill(json([]));
  });
  return { banco, pedidosSofia };
}

/** Entra no app como a professora de teste (volta de um login) e abre a página PEI / PDI. */
async function abrirPei(page: Page, caminho = "/inclusao/pei") {
  const codigo = [
    parte({ alg: "HS256", typ: "JWT" }),
    parte({
      sub: CONTA,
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
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });
}

const acessar = (page: Page, nome: string) =>
  page.getByRole("button", { name: `Acessar o aluno ${nome}` });
const escrever = (page: Page) => page.getByRole("button", { name: "Escrever o PEI com a Sofia" });
const trocar = (page: Page) => page.getByRole("button", { name: "Trocar de aluno" });
const painel = (page: Page) => page.locator(".pei-plano");
/** Linha do painel que diz o período, a versão e se o PEI está salvo. */
const situacao = (page: Page) => painel(page).locator(".pei-muted").first();

test.describe("PEI / PDI: primeiro acessar o aluno, depois escrever o PEI com a Sofia", () => {
  test("a primeira tela só pede para acessar o aluno", async ({ page, context }) => {
    await ligar(context);
    await abrirPei(page);
    await expect(page.getByRole("heading", { name: "Acessar o aluno" })).toBeVisible();
    await expect(acessar(page, "Lucas Andrade")).toBeVisible();
    await expect(acessar(page, "Maria Eduarda Silva")).toBeVisible();
    // Só os alunos da Inclusão: o aluno da turma sem deficiência não aparece.
    await expect(page.getByText("João Pedro Lima")).toHaveCount(0);
    // Nada de "escrever o PEI" antes de acessar um aluno (a Sofia do menu fica fora da página).
    await expect(page.getByRole("main").getByRole("button", { name: /Sofia/ })).toHaveCount(0);
    await expect(page.getByRole("main").getByText("Período")).toHaveCount(0);
  });

  test("depois de acessar o aluno aparece Escrever o PEI com a Sofia", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();
    await expect(escrever(page)).toBeEnabled();
    await expect(trocar(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`aluno=${LUCAS}`));
    // Os outros alunos saem da tela: ali só se trabalha com o aluno acessado.
    await expect(acessar(page, "Maria Eduarda Silva")).toHaveCount(0);
  });

  test("a Sofia escreve, a professora salva e o PEI fica nos salvos do aluno", async ({
    page,
    context,
  }) => {
    const { banco, pedidosSofia } = await ligar(context);
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await escrever(page).click();
    await expect(
      painel(page).getByRole("heading", { name: /Revise o plano de Lucas/ }),
    ).toBeVisible();
    expect(pedidosSofia[0]).toMatchObject({ aluno: "Lucas Andrade", tipo_necessidade: "TEA" });
    await painel(page).getByRole("button", { name: "Salvar PEI" }).first().click();
    await expect(page.getByText("PEI salvo", { exact: true })).toBeVisible();
    expect(banco.pei_pdi).toHaveLength(1);
    expect(banco.pei_pdi[0]).toMatchObject({
      aluno_client_id: LUCAS,
      aluno_nome: "Lucas Andrade",
      versao: 1,
    });
    const salvos = page.getByRole("region", { name: "PEIs salvos de Lucas" });
    await expect(salvos.getByRole("listitem")).toHaveCount(1);
    await expect(salvos.getByRole("listitem")).toContainText("versão 1");
  });

  test("trocar de aluno fecha o PEI aberto e não passa o PEI de um aluno para o outro", async ({
    page,
    context,
  }) => {
    const { banco } = await ligar(context);
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await escrever(page).click();
    await painel(page).getByRole("button", { name: "Salvar PEI" }).first().click();
    await expect(page.getByText("PEI salvo", { exact: true })).toBeVisible();

    await trocar(page).click();
    await expect(page.getByRole("heading", { name: "Acessar o aluno" })).toBeVisible();
    // O aluno que já tem PEI salvo mostra isso na lista.
    await expect(acessar(page, "Lucas Andrade")).toContainText("1 PEI salvo");
    await acessar(page, "Maria Eduarda Silva").click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Maria Eduarda Silva" }),
    ).toBeVisible();
    // O PEI do Lucas não aparece dentro da Maria, nem aberto nem na lista de salvos.
    await expect(painel(page)).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "PEIs salvos de Maria" }).getByRole("listitem"),
    ).toHaveCount(0);
    expect(banco.pei_pdi).toHaveLength(1);
    expect(banco.pei_pdi[0]).toMatchObject({ aluno_client_id: LUCAS, aluno_nome: "Lucas Andrade" });
    expect(String((banco.pei_pdi[0].perfil_aluno as Linha).descricao)).toContain("Lucas Andrade");
  });

  test("abrir um PEI salvo traz o texto de volta, e apagar tira da lista", async ({
    page,
    context,
  }) => {
    const { banco } = await ligar(context);
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await escrever(page).click();
    await painel(page).getByRole("button", { name: "Salvar PEI" }).first().click();
    await expect(page.getByText("PEI salvo", { exact: true })).toBeVisible();
    // Entra de novo no aluno: o PEI não fica aberto sozinho, mas está nos salvos.
    await trocar(page).click();
    await acessar(page, "Lucas Andrade").click();
    await expect(painel(page)).toHaveCount(0);
    const salvos = page.getByRole("region", { name: "PEIs salvos de Lucas" });
    await salvos.getByRole("button", { name: "Abrir" }).click();
    await expect(painel(page).locator("textarea").first()).toHaveValue(
      "Texto do PEI de Lucas Andrade.",
    );
    await expect(
      painel(page).getByRole("button", { name: "Salvar alterações" }).first(),
    ).toBeVisible();
    page.once("dialog", (aviso) => void aviso.accept());
    await salvos.getByRole("button", { name: /Apagar PEI/ }).click();
    await expect(salvos.getByRole("listitem")).toHaveCount(0);
    await expect(painel(page)).toHaveCount(0);
    expect(banco.pei_pdi).toHaveLength(0);
  });

  test("trocar de aluno com PEI ainda não salvo pede confirmação", async ({ page, context }) => {
    await ligar(context);
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await escrever(page).click();
    await expect(painel(page)).toBeVisible();

    await trocar(page).click();
    const pergunta = page.getByRole("alertdialog", { name: "Sair sem salvar?" });
    await expect(pergunta).toBeVisible();
    await pergunta.getByRole("button", { name: "Continuar aqui" }).click();
    await expect(painel(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();

    await trocar(page).click();
    await page
      .getByRole("alertdialog", { name: "Sair sem salvar?" })
      .getByRole("button", { name: "Sair sem salvar" })
      .click();
    await expect(page.getByRole("heading", { name: "Acessar o aluno" })).toBeVisible();
    // Voltando ao mesmo aluno, o PEI descartado não reaparece.
    await acessar(page, "Lucas Andrade").click();
    await expect(painel(page)).toHaveCount(0);
  });

  test("o botão voltar do navegador volta para a lista de alunos", async ({ page, context }) => {
    await ligar(context);
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await expect(escrever(page)).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Acessar o aluno" })).toBeVisible();
    await expect(escrever(page)).toHaveCount(0);
  });

  test("recarregar a página continua no aluno acessado", async ({ page, context }) => {
    await ligar(context);
    await abrirPei(page);
    await acessar(page, "Maria Eduarda Silva").click();
    await expect(escrever(page)).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Maria Eduarda Silva" })).toBeVisible({
      timeout: 20_000,
    });
    await expect(escrever(page)).toBeVisible();
  });

  test("link com um aluno que não existe cai na lista de alunos", async ({ page, context }) => {
    await ligar(context);
    await abrirPei(page, "/inclusao/pei?aluno=nao-existe");
    await expect(page.getByRole("heading", { name: "Acessar o aluno" })).toBeVisible();
    await expect(acessar(page, "Lucas Andrade")).toBeVisible();
  });

  test("voltar do navegador com PEI ainda não salvo também pede confirmação", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await escrever(page).click();
    await expect(painel(page)).toBeVisible();

    await page.evaluate(() => history.back());
    const pergunta = page.getByRole("alertdialog", { name: "Sair sem salvar?" });
    await expect(pergunta).toBeVisible();
    await pergunta.getByRole("button", { name: "Continuar aqui" }).click();
    // Continua no aluno, com o PEI na tela.
    await expect(painel(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`aluno=${LUCAS}`));
  });

  test("trocar de aluno enquanto a Sofia escreve pede confirmação, e ficar recebe o PEI", async ({
    page,
    context,
  }) => {
    await ligar(context, { demoraDaSofia: 2500 });
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await escrever(page).click();
    await expect(page.getByRole("button", { name: "A Sofia está escrevendo…" })).toBeVisible();

    await trocar(page).click();
    const pergunta = page.getByRole("alertdialog", { name: "Sair sem salvar?" });
    await expect(pergunta).toContainText("A Sofia ainda está escrevendo");
    await pergunta.getByRole("button", { name: "Continuar aqui" }).click();
    await expect(
      painel(page).getByRole("heading", { name: /Revise o plano de Lucas/ }),
    ).toBeVisible();
  });

  test("quem sai enquanto a Sofia escreve não vê aviso de PEI pronto na lista de alunos", async ({
    page,
    context,
  }) => {
    await ligar(context, { demoraDaSofia: 2500 });
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    const resposta = page.waitForResponse(/\/functions\/v1\/gerar-pei/);
    await escrever(page).click();
    await expect(page.getByRole("button", { name: "A Sofia está escrevendo…" })).toBeVisible();

    await trocar(page).click();
    await page
      .getByRole("alertdialog", { name: "Sair sem salvar?" })
      .getByRole("button", { name: "Sair sem salvar" })
      .click();
    await expect(page.getByRole("heading", { name: "Acessar o aluno" })).toBeVisible();
    await resposta;
    // O aviso some sozinho depois de alguns segundos, então a conferência é
    // feita na hora (sem esperar ele sumir), logo depois de a resposta chegar.
    await page.waitForTimeout(700);
    expect(await page.getByText(/PEI gerado pela Sofia/).count()).toBe(0);
    await expect(painel(page)).toHaveCount(0);
    // E o PEI que ela largou não aparece ao entrar em outro aluno.
    await acessar(page, "Maria Eduarda Silva").click();
    await expect(escrever(page)).toBeVisible();
    await expect(painel(page)).toHaveCount(0);
  });

  test("o recado escrito para um aluno não vai no pedido de outro aluno", async ({
    page,
    context,
  }) => {
    const { pedidosSofia } = await ligar(context);
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await page.getByText("Quer contar algo a mais para a Sofia?").click();
    await page.getByPlaceholder(/terapia ocupacional/).fill("Recado só do Lucas.");
    await escrever(page).click();
    await painel(page).getByRole("button", { name: "Salvar PEI" }).first().click();
    await expect(page.getByText("PEI salvo", { exact: true })).toBeVisible();

    await trocar(page).click();
    await acessar(page, "Maria Eduarda Silva").click();
    await escrever(page).click();
    await expect(
      painel(page).getByRole("heading", { name: /Revise o plano de Maria/ }),
    ).toBeVisible();
    expect(pedidosSofia[0]).toMatchObject({
      aluno: "Lucas Andrade",
      contexto_adicional: "Recado só do Lucas.",
    });
    expect(pedidosSofia[1]).toMatchObject({ aluno: "Maria Eduarda Silva", contexto_adicional: "" });
  });

  test("PEI salvo de quem saiu da lista de alunos continua podendo ser aberto e apagado", async ({
    page,
    context,
  }) => {
    const { banco } = await ligar(context);
    banco.pei_pdi.push({
      id: "pei-antigo",
      user_id: CONTA,
      aluno_client_id: "saiu-da-lista",
      aluno_nome: "Rafael Souza",
      bimestre: "1º bimestre",
      versao: 1,
      status: "ativo",
      gerado_em: "2026-03-10T12:00:00.000Z",
      ...peiDaSofia("Rafael Souza").pei,
    });
    await abrirPei(page);
    const antigos = page.getByRole("region", { name: "PEIs de alunos que saíram da lista" });
    await expect(antigos.getByRole("listitem")).toHaveCount(1);
    await expect(antigos).toContainText("Rafael Souza");
    await antigos.getByRole("button", { name: "Acessar os PEIs de Rafael Souza" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Rafael Souza" })).toBeVisible();
    // Quem não está mais na lista não ganha PEI novo: só se abre o que já foi salvo.
    await expect(escrever(page)).toHaveCount(0);
    const salvos = page.getByRole("region", { name: "PEIs salvos de Rafael" });
    await salvos.getByRole("button", { name: "Abrir" }).click();
    await expect(painel(page).locator("textarea").first()).toHaveValue(
      "Texto do PEI de Rafael Souza.",
    );
    await painel(page).locator("textarea").first().fill("Texto corrigido do Rafael.");
    await painel(page).getByRole("button", { name: "Salvar alterações" }).first().click();
    await expect(page.getByText("PEI salvo", { exact: true })).toBeVisible();
    expect(banco.pei_pdi).toHaveLength(1);
    expect(banco.pei_pdi[0]).toMatchObject({
      id: "pei-antigo",
      aluno_client_id: "saiu-da-lista",
      aluno_nome: "Rafael Souza",
    });
    expect(String((banco.pei_pdi[0].perfil_aluno as Linha).descricao)).toBe(
      "Texto corrigido do Rafael.",
    );

    page.once("dialog", (aviso) => void aviso.accept());
    await salvos.getByRole("button", { name: /Apagar PEI/ }).click();
    // Sem mais nenhum PEI dele, a tela volta para a lista de alunos.
    await expect(page.getByRole("heading", { name: "Acessar o aluno" })).toBeVisible();
    await expect(
      page.getByRole("region", { name: "PEIs de alunos que saíram da lista" }),
    ).toHaveCount(0);
    expect(banco.pei_pdi).toHaveLength(0);
  });

  test("se um PEI salvo não abre, salvar não grava por cima dele o PEI que estava na tela", async ({
    page,
    context,
  }) => {
    const { banco } = await ligar(context);
    const descricao = (versao: number) =>
      String(
        (banco.pei_pdi.find((p) => p.versao === versao)?.perfil_aluno as Linha | undefined)
          ?.descricao,
      );
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await escrever(page).click();
    await painel(page).getByRole("button", { name: "Salvar PEI" }).first().click();
    await expect.poll(() => banco.pei_pdi.length).toBe(1);
    await page.getByRole("button", { name: "Escrever de novo" }).click();
    await expect(situacao(page)).toContainText("versão 2");
    await painel(page).locator("textarea").first().fill("Segundo texto do Lucas.");
    await painel(page).getByRole("button", { name: "Salvar PEI" }).first().click();
    await expect.poll(() => banco.pei_pdi.length).toBe(2);

    // A leitura da versão 1 falha (internet caiu, por exemplo).
    await page.route(/\/rest\/v1\/pei_pdi\?select=perfil_aluno/, (rota) =>
      rota.fulfill({
        status: 500,
        headers: CORS,
        contentType: "application/json",
        body: JSON.stringify({ message: "falha" }),
      }),
    );
    const salvos = page.getByRole("region", { name: "PEIs salvos de Lucas" });
    await salvos
      .getByRole("listitem")
      .filter({ hasText: "versão 1" })
      .getByRole("button", { name: "Abrir" })
      .click();
    await expect(page.getByText("Não consegui abrir este PEI. Tente de novo.")).toBeVisible();
    // Na tela continua a versão 2, e salvar de novo mexe só nela.
    await expect(situacao(page)).toContainText("versão 2");
    await painel(page).locator("textarea").first().fill("Segundo texto corrigido.");
    await painel(page).getByRole("button", { name: "Salvar alterações" }).first().click();
    await expect.poll(() => descricao(2)).toBe("Segundo texto corrigido.");
    expect(descricao(1)).toBe("Texto do PEI de Lucas Andrade.");
    expect(banco.pei_pdi).toHaveLength(2);
  });

  test("se a lista de alunos não carrega, a tela avisa e deixa tentar de novo", async ({
    page,
    context,
  }) => {
    await ligar(context);
    const alunos = /\/rest\/v1\/alunos_inclusao/;
    const falha = (rota: Route) =>
      rota.fulfill({
        status: 500,
        headers: CORS,
        contentType: "application/json",
        body: JSON.stringify({ message: "falha" }),
      });
    await page.route(alunos, falha);
    await abrirPei(page);
    await expect(page.getByText("Não foi possível carregar a lista de alunos.")).toBeVisible();
    expect(await page.getByText("Você ainda não cadastrou alunos em Inclusão.").count()).toBe(0);
    await page.unroute(alunos, falha);
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(acessar(page, "Lucas Andrade")).toBeVisible();
  });

  test("na lista da Inclusão, o atalho PEI / PDI fala em acessar o aluno e leva para a lista de alunos", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await abrirPei(page, "/inclusao");
    const atalho = page.getByRole("link", { name: /PEI \/ PDI/ });
    await expect(atalho).toContainText("Acesse o aluno e escreva o PEI com a Sofia.");
    await atalho.click();
    await expect(page.getByRole("heading", { name: "Acessar o aluno" })).toBeVisible();
  });

  test("sair da página com PEI ainda não salvo continua pedindo confirmação", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await abrirPei(page);
    await acessar(page, "Lucas Andrade").click();
    await escrever(page).click();
    await expect(painel(page)).toBeVisible();

    await page.getByRole("navigation").getByRole("link", { name: "Agenda" }).first().click();
    const pergunta = page.getByRole("alertdialog", { name: "Sair sem salvar?" });
    await expect(pergunta).toBeVisible();
    await pergunta.getByRole("button", { name: "Continuar aqui" }).click();
    await expect(painel(page)).toBeVisible();

    await page.getByRole("navigation").getByRole("link", { name: "Agenda" }).first().click();
    await page
      .getByRole("alertdialog", { name: "Sair sem salvar?" })
      .getByRole("button", { name: "Sair sem salvar" })
      .click();
    await expect(page).toHaveURL(/\/agenda/);
  });

  test("no celular, as duas telas cabem sem rolar para o lado", async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ligar(context);
    await abrirPei(page);
    const sobra = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    await expect(acessar(page, "Lucas Andrade")).toBeVisible();
    expect(await sobra()).toBeLessThanOrEqual(1);
    await acessar(page, "Lucas Andrade").click();
    await expect(escrever(page)).toBeVisible();
    expect(await sobra()).toBeLessThanOrEqual(1);
    await escrever(page).click();
    await expect(painel(page)).toBeVisible();
    expect(await sobra()).toBeLessThanOrEqual(1);
  });
});
