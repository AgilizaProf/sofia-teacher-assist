import { createHmac } from "node:crypto";
import { test, expect, type BrowserContext, type Page } from "@playwright/test";

/**
 * E2E — contas internas e de teste fora das métricas do painel.
 *
 * A regra: as contas do dono, da equipe e as de teste não entram em nenhuma
 * conta do painel (pessoas cadastradas, quem usou, documentos, planos, caminho,
 * quem volta, IA, visitas). Elas continuam existindo e aparecem, à parte, na
 * tela de Usuários.
 *
 * O teste usa um banco de verdade, local, atrás do PostgREST (a mesma API do
 * Supabase): assim os filtros do painel são conferidos como o banco os entende.
 * Para subir esse banco: e2e/apoio/contas-internas/subir.sh. Os dados estão em
 * e2e/apoio/contas-internas/dados.sql: quatro contas internas ou de teste e
 * três professoras de verdade. Sem E2E_POSTGREST o teste é pulado. Nada aqui fala
 * com o banco de produção: toda chamada ao Supabase é respondida aqui mesmo.
 *
 * O mesmo banco local serve ao teste da amostra grátis da página de vendas, no
 * fim do arquivo: o vídeo de apresentação conta só ele e a amostra (o PDF e o
 * documentário) aparece à parte.
 *
 * O mapa de uso (/admin/mapa) tem um banco só dele, com os dados de
 * e2e/apoio/contas-internas/dados-do-mapa.sql, que o mesmo subir.sh serve em
 * outra porta (E2E_POSTGREST_MAPA). Sem ela, os testes do mapa são pulados.
 */

const POSTGREST = process.env.E2E_POSTGREST;
const POSTGREST_MAPA = process.env.E2E_POSTGREST_MAPA;
const SEGREDO = process.env.E2E_SEGREDO ?? "segredo-so-para-os-testes-locais-do-painel";
test.skip(
  !POSTGREST,
  "Precisa do banco local: rode e2e/apoio/contas-internas/subir.sh e passe E2E_POSTGREST.",
);

const DONO = "a0000000-0000-4000-8000-000000000001";
const NOTA = "sem as 4 contas internas e de teste";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-expose-headers": "*",
};
const parte = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** O passe que o PostgREST local aceita, no lugar do que o Supabase daria. */
function passe(conta: string): string {
  const corpo = [
    parte({ alg: "HS256", typ: "JWT" }),
    parte({ role: "authenticated", sub: conta, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ].join(".");
  return `${corpo}.${createHmac("sha256", SEGREDO).update(corpo).digest("base64url")}`;
}

type Gravado = { tabela: string; linha: Record<string, unknown> };

/**
 * Liga o app ao banco local: o que o app pede ao Supabase vai para o PostgREST,
 * em nome da conta dada. O login é de mentira; as leituras e as regras de
 * acesso são do banco. Devolve o que o app gravou.
 */
async function ligar(
  context: BrowserContext,
  conta: string,
  banco: string | undefined = POSTGREST,
): Promise<Gravado[]> {
  const gravados: Gravado[] = [];
  const usuario = {
    id: conta,
    aud: "authenticated",
    role: "authenticated",
    email: "conta-do-teste@example.com",
    created_at: new Date(Date.now() - 200 * 864e5).toISOString(),
    email_confirmed_at: new Date(Date.now() - 200 * 864e5).toISOString(),
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { name: "Conta do Teste" },
    identities: [],
  };
  // Avisos em tempo real: a ligação fica aberta, sem falar com ninguém.
  await context.routeWebSocket(/\/realtime\/v1\//, () => {});
  await context.route(/\/(auth|functions|storage)\/v1\//, (rota) => {
    const pedido = rota.request();
    if (pedido.method() === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    const caminho = new URL(pedido.url()).pathname;
    if (caminho.endsWith("/auth/v1/logout")) return rota.fulfill({ status: 204, headers: CORS });
    return rota.fulfill({
      status: 200,
      headers: { ...CORS, "content-type": "application/json" },
      body: caminho.endsWith("/auth/v1/user") ? JSON.stringify(usuario) : "[]",
    });
  });
  await context.route(/\/rest\/v1\//, async (rota) => {
    const pedido = rota.request();
    if (pedido.method() === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    const url = new URL(pedido.url());
    const tabela = url.pathname.replace(/^\/rest\/v1\//, "");
    const corpo = pedido.postData();
    if (pedido.method() === "POST" && corpo && !tabela.startsWith("rpc/")) {
      try {
        gravados.push({ tabela, linha: JSON.parse(corpo) });
      } catch {
        /* corpo que não é JSON não interessa aos testes */
      }
    }
    const pedidoCab = pedido.headers();
    const cab: Record<string, string> = { authorization: `Bearer ${passe(conta)}` };
    for (const nome of ["accept", "prefer", "range", "range-unit", "content-type"]) {
      if (pedidoCab[nome]) cab[nome] = pedidoCab[nome];
    }
    const resposta = await fetch(`${banco}/${tabela}${url.search}`, {
      method: pedido.method(),
      headers: cab,
      body: corpo ?? undefined,
    });
    // Tabela ou função que este banco pequeno não tem: o app recebe "nada".
    if (resposta.status === 404) {
      return rota.fulfill({
        status: 200,
        headers: { ...CORS, "content-type": "application/json" },
        body: "[]",
      });
    }
    const volta: Record<string, string> = { ...CORS };
    for (const nome of ["content-type", "content-range", "preference-applied"]) {
      const valor = resposta.headers.get(nome);
      if (valor) volta[nome] = valor;
    }
    return rota.fulfill({
      status: resposta.status,
      headers: volta,
      body: pedido.method() === "HEAD" ? undefined : await resposta.text(),
    });
  });
  return gravados;
}

/** Entra no app como a conta dada (volta de um login) e espera a sessão ficar guardada. */
async function entrar(page: Page, conta: string) {
  const codigo = [
    parte({ alg: "HS256", typ: "JWT" }),
    parte({
      sub: conta,
      aud: "authenticated",
      role: "authenticated",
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
}

/** Prepara o navegador como o dono (admin) e abre uma tela do painel. */
async function abrirPainel(
  page: Page,
  context: BrowserContext,
  caminho: string,
  banco: string | undefined = POSTGREST,
) {
  const gravados = await ligar(context, DONO, banco);
  await entrar(page, DONO);
  await page.goto(caminho);
  await expect(page.locator(".ad-top")).toBeVisible({ timeout: 30_000 });
  return gravados;
}

/** O número grande de um quadro do painel, pelo rótulo. */
const quadro = (page: Page, rotulo: string) =>
  page.locator(".ad-stat").filter({
    has: page.locator(".ad-stat-label").getByText(rotulo, { exact: true }),
  });
const numero = (page: Page, rotulo: string) => quadro(page, rotulo).locator(".ad-stat-val");
const dica = (page: Page, rotulo: string) => quadro(page, rotulo).locator(".ad-stat-hint");
/** Um cartão do painel, pelo título. */
const cartao = (page: Page, titulo: string) =>
  page.locator(".ad-card").filter({ has: page.getByRole("heading", { name: titulo }) });

test.describe("Contas internas e de teste fora das métricas", () => {
  test("Visão geral: pessoas, uso, documentos e planos só das professoras", async ({
    page,
    context,
  }) => {
    await abrirPainel(page, context, "/admin");
    await expect(numero(page, "Total de pessoas cadastradas")).toHaveText("3");
    await expect(numero(page, "Usaram nos últimos 7 dias")).toHaveText("2");
    await expect(dica(page, "Usaram nos últimos 7 dias")).toHaveText(
      "2 usaram nos últimos 30 dias",
    );
    await expect(numero(page, "Documentos criados este mês")).toHaveText("3");
    await expect(dica(page, "Documentos criados este mês")).toHaveText("média de 1.5 por pessoa");
    await expect(numero(page, "Assinantes do plano mensal")).toHaveText("1");
    await expect(numero(page, "Assinantes do plano anual")).toHaveText("0");
    await expect(numero(page, "Cortesias liberadas")).toHaveText("1");
    await expect(numero(page, "Receita prevista por mês")).toHaveText("R$ 35");
    await expect(numero(page, "Usando o plano gratuito")).toHaveText("1");
    // O que só as contas internas fizeram não aparece; a saída da Ana conta, a do dono não.
    const usos = cartao(page, "Modalidade mais usada (mês)");
    await expect(usos).toContainText("atividade_gerada2");
    await expect(usos).toContainText("auth_logout1");
    await expect(usos).not.toContainText("turma_criada");
    await expect(usos).not.toContainText("trilha_gerada");
    await expect(usos).not.toContainText("upgrade_click");
    await expect(page.locator(".ad-sub")).toContainText(NOTA);
  });

  test("Usuários: a lista e a contagem são das professoras; as internas ficam num filtro à parte", async ({
    page,
    context,
  }) => {
    await abrirPainel(page, context, "/admin/usuarios");
    const nomes = () =>
      page
        .locator(".ad-table tbody tr td:first-child")
        .allTextContents()
        .then((lista) => lista.sort());
    await expect.poll(nomes).toEqual(["Ana Professora", "Bia Professora", "Carol Professora"]);
    await expect(page.locator(".ad-sub")).toHaveText(`3 cadastrados — 3 exibidos · ${NOTA}`);
    // Elas não somem: dá para ver as contas internas e de teste quando quiser.
    await page
      .locator("select.ad-select")
      .selectOption({ label: "Internas e de teste (não contam)" });
    await expect
      .poll(nomes)
      .toEqual(["Conta de Teste", "Dono do App", "Outra Conta de Teste", "Pessoa da Equipe"]);
    // "Cadastrados" continua sendo só quem conta.
    await expect(page.locator(".ad-sub")).toHaveText(`3 cadastrados — 4 exibidos · ${NOTA}`);
  });

  test("O que acontece agora: só as ações das professoras", async ({ page, context }) => {
    await abrirPainel(page, context, "/admin/atividades");
    const usos = cartao(page, "Funções mais usadas pelos usuários");
    await expect(usos).toContainText("Gerou uma atividade2 vezes");
    await expect(usos).toContainText("Criou uma conta2 vezes");
    await expect(usos).toContainText("Entrou no app1 vez");
    await expect(usos).toContainText("Gerou um plano de aula1 vez");
    // A saída da Ana conta. A do dono e as antigas, sem ninguém anotado, não.
    await expect(usos).toContainText("Saiu do app1 vez");
    await expect(usos).not.toContainText("Criou uma turma");
    await expect(usos).not.toContainText("Gerou uma trilha de aprendizagem");
    await expect(usos).not.toContainText("Clicou para fazer upgrade");
    await expect(page.locator(".ad-sub")).toContainText(NOTA);
  });

  test("Caminho do usuário: cada passo conta só as professoras", async ({ page, context }) => {
    await abrirPainel(page, context, "/admin/funil");
    const passo = (rotulo: string) =>
      page.locator(".ad-card > div").filter({ hasText: rotulo }).first();
    await expect(passo("1. Cadastrou")).toContainText("2 usuários");
    await expect(passo("2. Logou novamente")).toContainText("1 usuários");
    await expect(passo("3. Criou 1ª turma")).toContainText("0 usuários");
    await expect(passo("4. Gerou 1º documento")).toContainText("1 usuários");
    await expect(passo("5. Exportou (PDF/Word)")).toContainText("1 usuários");
    await expect(passo("6. Considerou upgrade")).toContainText("0 usuários");
    await expect(page.locator(".ad-sub")).toContainText(NOTA);
  });

  test("Quem volta: os grupos de cadastro são só de professoras", async ({ page, context }) => {
    await abrirPainel(page, context, "/admin/retencao");
    await expect(numero(page, "Pessoas cadastradas no período")).toHaveText("3");
    await expect(page.locator(".ad-sub")).toContainText(NOTA);
  });

  test("Consumo de IA: pessoas e gasto das professoras; o gasto interno aparece à parte", async ({
    page,
    context,
  }) => {
    await abrirPainel(page, context, "/admin/ia");
    await expect(numero(page, "Gasto total no mês")).toHaveText("R$ 0,35");
    await expect(dica(page, "Gasto total no mês")).toHaveText("3 pedidos feitos à IA");
    await expect(numero(page, "Pessoas que usaram IA")).toHaveText("2");
    const modelos = page.locator(".ad-card").filter({ hasText: "Quanto cada IA custou" });
    await expect(modelos.locator("tbody tr")).toHaveCount(1);
    await expect(modelos).toContainText("modelo-das-professoras");
    await expect(modelos).not.toContainText("modelo-so-do-dono");
    const quemGastou = page.locator(".ad-card").filter({ hasText: "Quem mais gastou neste mês" });
    await expect(quemGastou.locator("tbody tr")).toHaveCount(2);
    // A conta da IA continua visível: o que as contas internas gastaram fica dito à parte.
    await expect(page.getByTestId("ia-internas")).toHaveText(
      "As contas internas e de teste gastaram R$ 3,50 em 4 pedidos no mês. Esse valor não entra nos números desta tela.",
    );
    await expect(page.locator(".ad-sub")).toContainText(NOTA);
  });

  test("Quem virou cliente: visitas e cadastros sem as contas internas", async ({
    page,
    context,
  }) => {
    await abrirPainel(page, context, "/admin/conversao");
    await expect(numero(page, "Pessoas que visitaram o site")).toHaveText("2");
    await expect(numero(page, "Abriram a tela de login")).toHaveText("2");
    await expect(numero(page, "Criaram uma conta")).toHaveText("3");
    await expect(page.locator(".ad-sub")).toContainText(NOTA);
  });

  test("Página de vendas: o navegador do dono não conta como visita", async ({ page, context }) => {
    await abrirPainel(page, context, "/admin/landing");
    await expect(numero(page, "Visitas")).toHaveText("1");
  });

  test("Saída do app: fica anotado quem saiu, para a saída de conta interna não contar", async ({
    page,
    context,
  }) => {
    const gravados = await abrirPainel(page, context, "/admin");
    await page.getByRole("button", { name: "Minha conta" }).click();
    await page.getByRole("menuitem", { name: "Sair" }).click();
    await expect
      .poll(() => gravados.filter((g) => g.linha.event_type === "auth_logout").length)
      .toBe(1);
    const saida = gravados.find((g) => g.linha.event_type === "auth_logout");
    expect(saida?.tabela).toBe("activity_events");
    expect(saida?.linha.metadata).toEqual({ user_id: DONO });
  });
});

test.describe("Página de vendas: a amostra grátis aparece à parte", () => {
  test("o vídeo de apresentação conta só ele; a amostra tem o seu quadro e o seu clique", async ({
    page,
    context,
  }) => {
    await abrirPainel(page, context, "/admin/landing");
    // A visitante viu o vídeo de apresentação até 25% e o documentário até a metade.
    await expect(numero(page, "Deram play no vídeo de apresentação")).toHaveText("1");
    const apresentacao = cartao(page, "Vídeo de apresentação: quanto assistiram");
    await expect(apresentacao).toContainText("Deram play");
    await expect(apresentacao).toContainText("Assistiram 25%");
    await expect(apresentacao).not.toContainText("Assistiram 50%");

    const amostra = cartao(page, "Amostra grátis: o PDF e o documentário");
    for (const linha of [
      "Usaram a amostra (PDF ou documentário)",
      "Baixaram o PDF",
      "Deram play no documentário",
      "Assistiram 25% do documentário",
      "Assistiram 50% do documentário",
    ]) {
      await expect(amostra).toContainText(linha);
    }
    await expect(amostra).toContainText(
      "Das visitas que usaram a amostra, 100% clicaram para criar conta (1 de 1).",
    );

    // O clique no PDF aparece com nome, no lugar da amostra, sem o navegador do dono.
    const clique = cartao(page, "Onde clicaram")
      .getByRole("row")
      .filter({ hasText: "Baixar a amostra (PDF)" });
    await expect(clique.getByRole("cell")).toHaveText([
      "Baixar a amostra (PDF)",
      "Amostra grátis",
      "1",
      "1",
    ]);
  });
});

test.describe("Mapa de uso: o que as pessoas abrem, o que pedem e por onde passam", () => {
  test.skip(
    !POSTGREST_MAPA,
    "Precisa do banco do mapa: rode e2e/apoio/contas-internas/subir.sh e passe E2E_POSTGREST_MAPA.",
  );
  /** As células de uma linha de um cartão, achada pelo texto da primeira célula. */
  const linha = (page: Page, titulo: string, primeira: string) =>
    cartao(page, titulo)
      .getByRole("row")
      .filter({ has: page.getByRole("cell", { name: primeira, exact: true }) })
      .first()
      .getByRole("cell");

  test("resumo, telas e ferramentas só de quem é de fora", async ({ page, context }) => {
    await abrirPainel(page, context, "/admin/mapa", POSTGREST_MAPA);
    await expect(numero(page, "Pessoas que usaram")).toHaveText("4");
    await expect(dica(page, "Pessoas que usaram")).toHaveText("8 visitas ao app");
    await expect(numero(page, "Passaram da tela inicial")).toHaveText("3");
    await expect(dica(page, "Passaram da tela inicial")).toHaveText("75% de quem usou");
    await expect(numero(page, "Geraram algo com a Sofia")).toHaveText("2");
    await expect(dica(page, "Geraram algo com a Sofia")).toHaveText("50% de quem usou");
    await expect(numero(page, "Voltaram em outro dia")).toHaveText("2");
    // O último uso foi ontem às 22h de Brasília: no horário mundial já seria hoje.
    await expect(numero(page, "Último uso")).toHaveText(/^\d{2}\/\d{2}\/\d{4}$/);
    await expect(dica(page, "Último uso")).toHaveText("ontem");
    await expect(page.locator(".ad-sub")).toContainText("sem as 2 contas internas e de teste");

    // Telas, com o nome do menu do app. O dono abriu Jogos e a conta de teste
    // abriu Questões: nenhuma das duas aparece. A tela de entrada também não.
    await expect(linha(page, "Telas mais usadas", "Início")).toHaveText([
      "Início",
      "4",
      "7",
      "2",
      "1",
    ]);
    await expect(linha(page, "Telas mais usadas", "Planejar")).toHaveText([
      "Planejar",
      "2",
      "3",
      "1",
      "1",
    ]);
    await expect(linha(page, "Telas mais usadas", "Vídeo aberto por link")).toHaveText([
      "Vídeo aberto por link",
      "1",
      "1",
      "0",
      "1",
    ]);
    const telas = cartao(page, "Telas mais usadas");
    await expect(telas).not.toContainText("Jogos");
    await expect(telas).not.toContainText("Questões");
    await expect(telas).not.toContainText("/auth");
    // Dois endereços digitados à mão ficam de fora das telas e são só contados.
    await expect(telas).toContainText("2 aberturas de endereços que não são telas do app");

    // O que pedem para a Sofia: o mesmo pedido anotado pelo servidor e pelo app conta uma vez.
    await expect(linha(page, "O que pedem para a Sofia", "Parecer descritivo")).toHaveText([
      "Parecer descritivo",
      "2",
      "1",
      "1",
    ]);
    await expect(linha(page, "O que pedem para a Sofia", "Plano de aula completo")).toHaveText([
      "Plano de aula completo",
      "1",
      "2",
      "0",
    ]);
    await expect(cartao(page, "O que pedem para a Sofia")).not.toContainText(
      "Jogo montado pela Sofia",
    );
    await expect(linha(page, "Por que a Sofia não entregou", "Parecer descritivo")).toHaveText([
      "Parecer descritivo",
      "A resposta veio incompleta",
      "1",
      "1",
    ]);

    const acoes = cartao(page, "O que fazem e criam");
    for (const frase of ["Cadastrou um aluno", "Gerou um plano de aula", "Criou uma turma"]) {
      await expect(acoes).toContainText(frase);
    }
    await expect(
      linha(page, "O que fazem com o resultado", "Imprimiu (ou salvou em PDF)"),
    ).toHaveText(["Imprimiu (ou salvou em PDF)", "Plano de aula", "1", "1"]);
    await expect(linha(page, "Dentro de cada tela", "Planejar: Semana")).toHaveText([
      "Planejar: Semana",
      "2",
      "2",
      "2",
    ]);
    await expect(linha(page, "Botões e abas mais tocados", "Pareceres")).toHaveText([
      "Pareceres",
      "Outro botão",
      "1",
      "1",
    ]);
    await expect(linha(page, "O que ajustam", "plano_de_aula.gerar_de_novo")).toHaveText([
      "plano_de_aula.gerar_de_novo",
      "1",
      "1",
    ]);
    // Estes quadros dizem desde quando o app anota cada coisa.
    for (const titulo of ["O que fazem com o resultado", "Dentro de cada tela", "O que ajustam"]) {
      await expect(cartao(page, titulo)).toContainText("Contado desde");
    }
    await expect(linha(page, "Onde aparece erro", "PEI / PDI")).toHaveText(["PEI / PDI", "1", "1"]);
    // A tela de entrada não é tela do mapa, mas o erro nela aparece com o nome dela.
    await expect(linha(page, "Onde aparece erro", "Entrar ou criar conta")).toHaveText([
      "Entrar ou criar conta",
      "1",
      "1",
    ]);
    await expect(linha(page, "Onde aparece erro", "Outra tela")).toHaveText([
      "Outra tela",
      "1",
      "1",
    ]);
  });

  test("caminhos e visitas de exemplo, sem nenhum texto digitado na tela", async ({
    page,
    context,
  }) => {
    await abrirPainel(page, context, "/admin/mapa", POSTGREST_MAPA);
    const primeira = cartao(page, "Primeira tela que abrem depois do início");
    await expect(primeira).toContainText("Planejar");
    await expect(primeira).toContainText("2 (50%)");
    await expect(primeira).toContainText("Não saíram do início");
    await expect(linha(page, "De onde para onde", "Início")).toHaveText([
      "Início",
      "Cadastro inicial",
      "3",
      "3",
    ]);
    await expect(
      linha(page, "Caminhos mais comuns numa visita", "Início → Sofia (conversa)"),
    ).toHaveText(["Início → Sofia (conversa)", "2", "2"]);

    // A visita mais recente com três passos ou mais: a da Carol, ontem à noite.
    const visita = cartao(page, "Visitas de exemplo").locator("li.mapa-visita").first();
    await expect(visita).toContainText("ontem");
    await expect(visita.locator("li")).toHaveText([
      "Abriu Planejar",
      "Foi para Planejar: Semana",
      "Abriu Pareceres",
      "Gerou: Parecer descritivo",
      "Criou uma turma",
    ]);

    // Os dados do teste têm texto digitado em vários registros e um endereço
    // digitado à mão: nada disso pode chegar à tela.
    const texto = await page.locator(".ad-body").innerText();
    for (const proibido of [
      /@/,
      /maria/i,
      /texto solto/i,
      /3º B/,
      /fra[cç][oõ]es/i,
      /[0-9a-f]{8}-[0-9a-f]{4}-/,
    ]) {
      expect(texto).not.toMatch(proibido);
    }
  });

  test("o período muda as contas", async ({ page, context }) => {
    await abrirPainel(page, context, "/admin/mapa", POSTGREST_MAPA);
    await expect(numero(page, "Voltaram em outro dia")).toHaveText("2");
    await page.getByLabel("Período").selectOption("7");
    await expect(numero(page, "Voltaram em outro dia")).toHaveText("0");
    await expect(numero(page, "Pessoas que usaram")).toHaveText("4");
    await expect(linha(page, "Telas mais usadas", "Início")).toHaveText([
      "Início",
      "4",
      "4",
      "0",
      "0",
    ]);
    await expect(page.locator(".ad-sub")).toContainText("Últimos 7 dias");
  });

  test("sem uso no período, o mapa diz quando foi o último uso e oferece o período todo", async ({
    page,
    context,
  }) => {
    await ligar(context, DONO, POSTGREST_MAPA);
    const pedidos: { dias: number; telas_do_app: string[] }[] = [];
    // Só este pedido é respondido aqui: um mapa vazio, com o último uso em 24/11/2026.
    await context.route(/\/rest\/v1\/rpc\/admin_mapa_de_uso/, (rota) => {
      if (rota.request().method() === "OPTIONS")
        return rota.fulfill({ status: 204, headers: CORS });
      pedidos.push(rota.request().postDataJSON());
      return rota.fulfill({
        status: 200,
        headers: { ...CORS, "content-type": "application/json" },
        body: JSON.stringify({
          dias: 0,
          primeiro_registro: "2026-06-15T13:00:00+00:00",
          ultimo_uso: "2026-11-24T03:02:59+00:00",
          anotado_desde: {},
          resumo: { pessoas: 0, visitas: 0, passaram_do_inicio: 0, geraram: 0, voltaram: 0 },
          telas: [],
          primeira_tela: [],
          passos: [],
          sequencias: [],
          ferramentas: [],
          falhas_ia: [],
          acoes: [],
          saidas: [],
          partes: [],
          toques: [],
          ajustes: [],
          erros: [],
          jornadas: [],
        }),
      });
    });
    await entrar(page, DONO);
    await page.goto("/admin/mapa");
    const aviso = page.locator(".ad-card").filter({ hasText: "Ninguém usou o app" });
    await expect(aviso).toContainText("Ninguém usou o app neste período.");
    await expect(aviso).toContainText("O último uso foi em 24/11/2026");
    // Sem uso, os quadros de números não aparecem.
    await expect(page.locator(".ad-stat")).toHaveCount(0);
    // Já está no período todo: não há para onde ampliar.
    await expect(page.getByRole("button", { name: "Ver desde o início" })).toHaveCount(0);
    await page.getByLabel("Período").selectOption("30");
    await page.getByRole("button", { name: "Ver desde o início" }).click();
    await expect(page.getByLabel("Período")).toHaveValue("0");
    // Ao abrir, as telas do painel são montadas duas vezes e pedem os dados nas
    // duas: pedidos iguais em seguida contam como um.
    const periodos = pedidos.map((p) => p.dias);
    expect(periodos.filter((dias, i) => i === 0 || dias !== periodos[i - 1])).toEqual([0, 30, 0]);
    // O painel manda junto a lista das telas do app: só elas viram tela no mapa.
    for (const p of pedidos) {
      expect(p.telas_do_app).toEqual(expect.arrayContaining(["/", "/planejamento", "/v/:codigo"]));
      expect(p.telas_do_app.join(" ")).not.toMatch(/\/admin|\/auth/);
    }
  });

  test("o menu do painel leva ao mapa", async ({ page, context }) => {
    await abrirPainel(page, context, "/admin", POSTGREST_MAPA);
    await page
      .getByRole("navigation", { name: "Seções da administração" })
      .getByText("Uso e IA")
      .click();
    await expect(page).toHaveURL(/\/admin\/mapa$/);
    await expect(page.getByRole("heading", { name: "Mapa de uso", level: 1 })).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Telas de Uso e IA" }).getByText("Mapa de uso"),
    ).toHaveClass(/active/);
  });
});
