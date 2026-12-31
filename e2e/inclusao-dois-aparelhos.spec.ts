import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  CONTA,
  LUCAS,
  bancoInicial,
  entrar,
  ligar,
  naNuvem,
  type Banco,
  type Servidor,
} from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — a mesma professora no celular e no computador.
 *
 * Cada aparelho tem o seu próprio armazenamento, e os dois usam a mesma conta
 * (o mesmo banco de mentira). O que ela faz em um tem de aparecer no outro, e
 * salvar em um não pode apagar da conta o que veio do outro.
 */

type Aparelho = { context: BrowserContext; page: Page; servidor: Servidor };

async function ligarAparelho(
  browser: Browser,
  baseURL: string | undefined,
  banco: Banco,
  tela: "computador" | "celular",
): Promise<Aparelho> {
  const context = await browser.newContext({
    baseURL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    viewport: tela === "celular" ? { width: 390, height: 800 } : { width: 1280, height: 800 },
  });
  const servidor = await ligar(context, { banco });
  return { context, page: await context.newPage(), servidor };
}

const painel = (page: Page) => page.locator(".panel.active");
const janela = (page: Page) => page.locator(".inc-modal-overlay.open .inc-modal");

/** Abre a ficha do Lucas na aba Registros. */
async function abrirRegistros(page: Page) {
  await entrar(page, "/inclusao");
  await page.locator(".student-card", { hasText: "Lucas Andrade" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();
  await page
    .getByRole("tablist", { name: /Partes da ficha/ })
    .getByRole("tab", { name: "Registros", exact: true })
    .click();
  await expect(painel(page).getByRole("heading", { name: /Registros pedagógicos/ })).toBeVisible();
}

/** Escreve um registro pedagógico (sem esperar ele chegar à conta). */
async function escreverRegistro(page: Page, texto: string) {
  await painel(page)
    .getByRole("button", { name: /Novo registro/ })
    .first()
    .click();
  await janela(page)
    .getByPlaceholder(/Descrição livre para Pedagógico/)
    .fill(texto);
  await janela(page)
    .getByRole("button", { name: /Salvar registros/ })
    .click();
  await expect(painel(page)).toContainText(texto);
}

/** Escreve um registro pedagógico e espera ele chegar à conta. */
async function registrar(aparelho: Aparelho, texto: string) {
  await escreverRegistro(aparelho.page, texto);
  await expect.poll(() => registrosNaConta(aparelho.servidor)).toContain(texto);
}

/** Os textos dos registros do Lucas que estão na conta (na nuvem). */
function registrosNaConta(servidor: Servidor): string[] {
  const todos = (naNuvem(servidor, "inc_reg") ?? {}) as Record<string, Array<{ body: string }>>;
  return (todos[LUCAS] ?? []).map((r) => r.body);
}

/**
 * A professora registra no computador, depois registra duas vezes no celular e
 * volta a abrir o computador, que ainda guarda só o registro antigo.
 */
async function celularRegistraDepoisDoComputador(browser: Browser, baseURL: string | undefined) {
  const banco = bancoInicial();
  const computador = await ligarAparelho(browser, baseURL, banco, "computador");
  await abrirRegistros(computador.page);
  await registrar(computador, "Feito no computador antes");

  const celular = await ligarAparelho(browser, baseURL, banco, "celular");
  await abrirRegistros(celular.page);
  await expect(painel(celular.page)).toContainText("Feito no computador antes");
  await registrar(celular, "Feito no celular 1");
  await registrar(celular, "Feito no celular 2");

  await computador.page.reload();
  await expect(
    computador.page.getByRole("heading", { level: 1, name: "Lucas Andrade" }),
  ).toBeVisible({ timeout: 20_000 });
  return { computador, celular };
}

test.describe("Inclusão · celular e computador com os mesmos dados", () => {
  test("o que ela registra no celular aparece no computador que já tinha registros antigos", async ({
    browser,
    baseURL,
  }) => {
    const { computador } = await celularRegistraDepoisDoComputador(browser, baseURL);
    await expect(painel(computador.page)).toContainText("Feito no celular 1");
    await expect(painel(computador.page)).toContainText("Feito no celular 2");
    await expect(painel(computador.page)).toContainText("Feito no computador antes");
  });

  test("registrar de novo no computador não apaga da conta o que veio do celular", async ({
    browser,
    baseURL,
  }) => {
    const { computador } = await celularRegistraDepoisDoComputador(browser, baseURL);
    await expect(painel(computador.page)).toContainText("Feito no celular 2");
    await registrar(computador, "Feito no computador depois");
    expect(registrosNaConta(computador.servidor).sort()).toEqual([
      "Feito no celular 1",
      "Feito no celular 2",
      "Feito no computador antes",
      "Feito no computador depois",
    ]);
  });

  test("o que ela registra sem internet sobe para a conta quando ela abre o app de novo", async ({
    browser,
    baseURL,
  }) => {
    const computador = await ligarAparelho(browser, baseURL, bancoInicial(), "computador");
    await abrirRegistros(computador.page);
    await registrar(computador, "Feito com internet");

    computador.servidor.semInternet = true;
    await escreverRegistro(computador.page, "Feito sem internet");
    await computador.page.waitForTimeout(1500); // o envio é tentado e falha
    await computador.page.close();
    expect(registrosNaConta(computador.servidor)).toEqual(["Feito com internet"]);

    computador.servidor.semInternet = false;
    const deNovo = await computador.context.newPage();
    await abrirRegistros(deNovo);
    await expect(painel(deNovo)).toContainText("Feito sem internet");
    await expect
      .poll(() => registrosNaConta(computador.servidor).sort())
      .toEqual(["Feito com internet", "Feito sem internet"]);
  });

  test("o primeiro registro, feito sem internet, também sobe quando ela abre o app de novo", async ({
    browser,
    baseURL,
  }) => {
    const computador = await ligarAparelho(browser, baseURL, bancoInicial(), "computador");
    await abrirRegistros(computador.page);
    computador.servidor.semInternet = true;
    await escreverRegistro(computador.page, "Primeiro, sem internet");
    await computador.page.waitForTimeout(1500);
    await computador.page.close();

    computador.servidor.semInternet = false;
    const deNovo = await computador.context.newPage();
    await abrirRegistros(deNovo);
    await expect(painel(deNovo)).toContainText("Primeiro, sem internet");
    await expect
      .poll(() => registrosNaConta(computador.servidor))
      .toEqual(["Primeiro, sem internet"]);
  });

  test("o que ficou por enviar sobe quando a internet volta, mesmo que ela tenha aberto o app de novo ainda sem internet", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const computador = await ligarAparelho(browser, baseURL, bancoInicial(), "computador");
    await abrirRegistros(computador.page);
    await registrar(computador, "Feito com internet");

    computador.servidor.semInternet = true;
    await escreverRegistro(computador.page, "Feito sem internet");
    await computador.page.waitForTimeout(1500); // o envio é tentado e falha
    await computador.page.close();

    // Ela abre o app de novo, ainda sem internet, e a internet volta com o app aberto.
    const deNovo = await computador.context.newPage();
    await entrar(deNovo, "/inclusao");
    await deNovo.waitForTimeout(10_000); // o app tenta ler a conta algumas vezes e desiste
    computador.servidor.semInternet = false;
    await deNovo.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect
      .poll(() => registrosNaConta(computador.servidor).sort())
      .toEqual(["Feito com internet", "Feito sem internet"]);
  });

  test("quando acaba o espaço para guardar no aparelho, o registro sobe para a conta mesmo assim", async ({
    browser,
    baseURL,
  }) => {
    const computador = await ligarAparelho(browser, baseURL, bancoInicial(), "computador");
    await computador.context.addInitScript(() => {
      const guardar = Storage.prototype.setItem;
      Storage.prototype.setItem = function (chave: string, valor: string) {
        if ((window as { semEspaco?: boolean }).semEspaco && chave.startsWith("aprof:inc_reg"))
          throw new DOMException("cheio", "QuotaExceededError");
        guardar.call(this, chave, valor);
      };
    });
    await abrirRegistros(computador.page);
    await registrar(computador, "Feito com espaço no aparelho");

    await computador.page.evaluate(() => {
      (window as { semEspaco?: boolean }).semEspaco = true;
    });
    await registrar(computador, "Feito com o aparelho cheio");
    expect(registrosNaConta(computador.servidor).sort()).toEqual([
      "Feito com espaço no aparelho",
      "Feito com o aparelho cheio",
    ]);
  });

  test("ao voltar para a aba que ficou aberta, aparece o que foi feito no outro aparelho", async ({
    browser,
    baseURL,
  }) => {
    const banco = bancoInicial();
    const computador = await ligarAparelho(browser, baseURL, banco, "computador");
    await abrirRegistros(computador.page);
    await registrar(computador, "Feito no computador antes");

    const celular = await ligarAparelho(browser, baseURL, banco, "celular");
    await abrirRegistros(celular.page);
    await registrar(celular, "Feito no celular com o computador aberto");

    // Ela volta para a aba do computador, que ficou aberta o tempo todo.
    await computador.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(painel(computador.page)).toContainText("Feito no celular com o computador aberto");
    await expect(painel(computador.page)).toContainText("Feito no computador antes");
  });

  test("ao voltar para a janela do computador, aparece o que foi feito no outro aparelho", async ({
    browser,
    baseURL,
  }) => {
    const banco = bancoInicial();
    const computador = await ligarAparelho(browser, baseURL, banco, "computador");
    await abrirRegistros(computador.page);
    await registrar(computador, "Feito no computador antes");

    const celular = await ligarAparelho(browser, baseURL, banco, "celular");
    await abrirRegistros(celular.page);
    await registrar(celular, "Feito no celular com a janela do computador atrás");

    // Ela clica de volta na janela do app, que estava atrás de outra janela.
    await computador.page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(painel(computador.page)).toContainText(
      "Feito no celular com a janela do computador atrás",
    );
  });

  test("aparelho que não abria o app desde antes das últimas mudanças fica com o que está na conta, sem perder o que só ele tinha", async ({
    browser,
    baseURL,
  }) => {
    // Como o app antigo deixava o aparelho: o valor e a hora, sem mais nada.
    const banco = bancoInicial();
    banco.app_snapshots.push({
      id: "s1",
      user_id: CONTA,
      key: "inc_reg",
      updated_at: new Date(Date.now() - 3_600_000).toISOString(),
      data: {
        [LUCAS]: ["Feito no celular 1", "Feito no celular 2", "Feito no celular 3"].map(
          (body, i) => ({ id: `n${i}`, when: "29/12/2026 · 10:00", who: "Você", cat: "ped", body }),
        ),
      },
    });
    const context = await browser.newContext({ baseURL, locale: "pt-BR" });
    const servidor = await ligar(context, {
      banco,
      guardadoEm: Date.now() - 2 * 86_400_000,
      noAparelho: {
        inc_reg: {
          [LUCAS]: [
            {
              id: "v1",
              when: "20/12/2026 · 10:00",
              who: "Você",
              cat: "ped",
              body: "Registro que só o computador tinha",
            },
          ],
        },
      },
    });
    const page = await context.newPage();
    await abrirRegistros(page);
    await expect(painel(page)).toContainText("Feito no celular 3");
    await expect(painel(page)).toContainText("Feito no celular 1");
    await expect(painel(page)).toContainText("Registro que só o computador tinha");
    // O que só ele tinha sobe para a conta, e nada do que estava lá se perde.
    await expect
      .poll(() => registrosNaConta(servidor).sort())
      .toEqual([
        "Feito no celular 1",
        "Feito no celular 2",
        "Feito no celular 3",
        "Registro que só o computador tinha",
      ]);
  });
});

test.describe("Inclusão · os dois aparelhos mexeram sem terem se falado", () => {
  /** O computador e o celular abertos na ficha do Lucas, com os mesmos dados. */
  async function doisAparelhosEmDia(browser: Browser, baseURL: string | undefined) {
    const banco = bancoInicial();
    const computador = await ligarAparelho(browser, baseURL, banco, "computador");
    await abrirRegistros(computador.page);
    await registrar(computador, "Feito antes, com os dois em dia");
    const celular = await ligarAparelho(browser, baseURL, banco, "celular");
    await abrirRegistros(celular.page);
    await expect(painel(celular.page)).toContainText("Feito antes, com os dois em dia");
    return { computador, celular };
  }
  const OS_TRES = [
    "Feito antes, com os dois em dia",
    "Feito no celular sem internet",
    "Feito no computador",
  ];

  test("o que ela registra no celular sem internet e o que registra no computador ficam os dois, na conta e nos dois aparelhos", async ({
    browser,
    baseURL,
  }) => {
    const { computador, celular } = await doisAparelhosEmDia(browser, baseURL);
    celular.servidor.semInternet = true;
    await escreverRegistro(celular.page, "Feito no celular sem internet");
    await celular.page.waitForTimeout(1500); // o envio é tentado e falha
    await registrar(computador, "Feito no computador");

    // A internet volta e ela abre o app de novo no celular.
    celular.servidor.semInternet = false;
    await celular.page.reload();
    await expect(
      celular.page.getByRole("heading", { level: 1, name: "Lucas Andrade" }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(painel(celular.page)).toContainText("Feito no computador");
    await expect(painel(celular.page)).toContainText("Feito no celular sem internet");
    await expect.poll(() => registrosNaConta(celular.servidor).sort()).toEqual(OS_TRES);

    // No computador, ao voltar para a aba, aparece o que veio do celular.
    await computador.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(painel(computador.page)).toContainText("Feito no celular sem internet");
    await expect(painel(computador.page)).toContainText("Feito no computador");
  });

  test("quando a internet volta no celular, o que ficou por enviar sobe junto com o que o computador fez, sem ela abrir o app de novo", async ({
    browser,
    baseURL,
  }) => {
    const { computador, celular } = await doisAparelhosEmDia(browser, baseURL);
    celular.servidor.semInternet = true;
    await escreverRegistro(celular.page, "Feito no celular sem internet");
    await celular.page.waitForTimeout(1500);
    await registrar(computador, "Feito no computador");

    celular.servidor.semInternet = false;
    await celular.page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(painel(celular.page)).toContainText("Feito no computador");
    await expect(painel(celular.page)).toContainText("Feito no celular sem internet");
    await expect.poll(() => registrosNaConta(celular.servidor).sort()).toEqual(OS_TRES);
  });

  test("registrar na aba do computador que ficou aberta sem se atualizar não apaga o que veio do celular", async ({
    browser,
    baseURL,
  }) => {
    const { computador, celular } = await doisAparelhosEmDia(browser, baseURL);
    await registrar(celular, "Feito no celular");

    // A aba do computador não soube da mudança e ela registra assim mesmo.
    await registrar(computador, "Feito no computador sem atualizar a tela");
    await expect
      .poll(() => registrosNaConta(computador.servidor).sort())
      .toEqual([
        "Feito antes, com os dois em dia",
        "Feito no celular",
        "Feito no computador sem atualizar a tela",
      ]);
    await expect(painel(computador.page)).toContainText("Feito no celular");
  });

  test("PEI: a parte escrita no celular sem internet e a parte escrita no computador ficam as duas", async ({
    browser,
    baseURL,
  }) => {
    const pei = (campos: Record<string, string>) => ({
      [LUCAS]: { potencialidades: "Desenha bem", objetivosLongoPrazo: "Ler", ...campos },
    });
    const emComum = pei({ atualizadoEm: "2026-12-01T10:00:00.000Z" });
    const doCelular = pei({
      potencialidades: "Desenha e canta bem",
      atualizadoEm: "2026-12-30T08:00:00.000Z",
    });
    const doComputador = pei({
      objetivosLongoPrazo: "Ler e escrever",
      atualizadoEm: "2026-12-30T09:00:00.000Z",
    });
    const banco = bancoInicial();
    banco.app_snapshots.push({
      id: "s-pei",
      user_id: CONTA,
      key: "inc_pei",
      updated_at: "2026-12-30T09:00:01.000000+00:00",
      data: doComputador,
    });
    // O celular como fica depois de salvar o PEI sem internet: a mudança por
    // enviar, a versão da conta que ele conhecia e o que tinha antes de mudar.
    const context = await browser.newContext({ baseURL, locale: "pt-BR" });
    const servidor = await ligar(context, {
      banco,
      noAparelho: { inc_pei: doCelular },
      anotacoes: {
        "inc_pei:pend": CONTA,
        "inc_pei:rev": "2026-12-01T10:00:01.000000+00:00",
        "inc_pei:base": JSON.stringify(emComum),
      },
    });
    const page = await context.newPage();
    await entrar(page, "/inclusao");
    await expect
      .poll(() => naNuvem(servidor, "inc_pei"))
      .toEqual(
        pei({
          potencialidades: "Desenha e canta bem",
          objetivosLongoPrazo: "Ler e escrever",
          atualizadoEm: "2026-12-30T09:00:00.000Z",
        }),
      );
  });
});

test.describe("Inclusão · ao sair da conta, nada dela fica guardado no aparelho", () => {
  /** Ela clica em Minha conta e em Sair, e o app volta para a tela de entrada. */
  async function sairDaConta(page: Page) {
    await page.getByRole("button", { name: "Minha conta" }).click();
    await page.getByRole("menuitem", { name: "Sair" }).click();
    await expect(page).toHaveURL(/\/auth/, { timeout: 15_000 });
  }

  /** O que este aparelho guarda da Inclusão (os dados e as anotações do app). */
  const guardadoDaInclusao = (page: Page) =>
    page.evaluate(() =>
      Object.keys(localStorage).filter((chave) => chave.startsWith("aprof:inc_")),
    );

  test("ela registra e sai logo em seguida, com a internet lenta: o registro chega à conta e o aparelho fica limpo", async ({
    browser,
    baseURL,
  }) => {
    const computador = await ligarAparelho(browser, baseURL, bancoInicial(), "computador");
    await abrirRegistros(computador.page);
    await registrar(computador, "Feito antes");

    computador.servidor.atraso = 1200;
    await escreverRegistro(computador.page, "Feito logo antes de sair");
    await computador.page.waitForTimeout(1000); // o envio começou e a conta ainda não respondeu
    await sairDaConta(computador.page);

    await expect
      .poll(() => registrosNaConta(computador.servidor).sort(), { timeout: 10_000 })
      .toEqual(["Feito antes", "Feito logo antes de sair"]);
    await computador.page.waitForTimeout(3000); // tudo o que estava a caminho já terminou
    expect(await guardadoDaInclusao(computador.page)).toEqual([]);
  });

  test("ela registra numa aba que não soube do que o celular fez e sai logo em seguida: o que veio do celular continua na conta", async ({
    browser,
    baseURL,
  }) => {
    const banco = bancoInicial();
    const computador = await ligarAparelho(browser, baseURL, banco, "computador");
    await abrirRegistros(computador.page);
    await registrar(computador, "Feito no computador antes");
    const celular = await ligarAparelho(browser, baseURL, banco, "celular");
    await abrirRegistros(celular.page);
    await registrar(celular, "Feito no celular");

    // A aba do computador não soube da mudança; ela registra assim mesmo e sai.
    computador.servidor.atraso = 1200;
    await escreverRegistro(computador.page, "Feito no computador sem saber do celular");
    await computador.page.waitForTimeout(1000); // o envio começou e a conta ainda não respondeu
    await sairDaConta(computador.page);

    await computador.page.waitForTimeout(5000); // tudo o que estava a caminho já terminou
    expect(registrosNaConta(computador.servidor)).toContain("Feito no celular");
    expect(await guardadoDaInclusao(computador.page)).toEqual([]);
  });

  test("ela sai enquanto o app conferia o que mudou na conta, com a internet lenta: o aparelho fica limpo", async ({
    browser,
    baseURL,
  }) => {
    const banco = bancoInicial();
    const computador = await ligarAparelho(browser, baseURL, banco, "computador");
    await abrirRegistros(computador.page);
    await registrar(computador, "Feito no computador antes");
    const celular = await ligarAparelho(browser, baseURL, banco, "celular");
    await abrirRegistros(celular.page);
    await registrar(celular, "Feito no celular");

    // Ela volta para a janela do computador (o app começa a conferir a conta) e sai.
    computador.servidor.atraso = 1200;
    await computador.page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await sairDaConta(computador.page);

    await computador.page.waitForTimeout(4000); // tudo o que estava a caminho já terminou
    expect(await guardadoDaInclusao(computador.page)).toEqual([]);
  });
});
