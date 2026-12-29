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
 */

const POSTGREST = process.env.E2E_POSTGREST;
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
async function ligar(context: BrowserContext, conta: string): Promise<Gravado[]> {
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
    const resposta = await fetch(`${POSTGREST}/${tabela}${url.search}`, {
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
async function abrirPainel(page: Page, context: BrowserContext, caminho: string) {
  const gravados = await ligar(context, DONO);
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
