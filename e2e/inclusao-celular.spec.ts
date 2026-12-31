import { test, expect, type Page } from "@playwright/test";
import { LUCAS, entrar, ligar, noAparelho, type Linha } from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — Inclusão no celular: botões separados, PEI fácil de preencher e nada
 * espremido.
 *
 * No topo de cada aba da ficha, o título, a etiqueta e os botões ficam
 * separados uns dos outros. Na janela do PEI, nada passa da borda, cada campo
 * ocupa uma linha, o topo e o rodapé ficam pequenos, as oito partes viram uma
 * lista de uma linha só e cada parte termina com Anterior e Próxima. Com o
 * teclado aberto, a tela fica para o campo em que a professora escreve. O que
 * ela preenche continua guardado do mesmo modo. Nas outras abas e janelas,
 * nenhuma palavra se parte no meio e nenhum campo passa da borda.
 *
 * O banco e a Sofia são de mentira (ver apoio/inclusao/servidorDeMentira.ts).
 */

/** Um celular Android comum, com o app instalado (tela inteira). */
const CELULAR = { width: 360, height: 752 };
/** Quanto um teclado de celular costuma cobrir da tela. */
const TECLADO = 290;

const cartao = (page: Page, nome: string) => page.locator(".student-card", { hasText: nome });
const abas = (page: Page) => page.getByRole("tablist", { name: /Partes da ficha/ });
const aba = (page: Page, nome: string) => abas(page).getByRole("tab", { name: nome, exact: true });
const painel = (page: Page) => page.locator(".panel.active");
const janela = (page: Page) => page.locator(".inc-modal-overlay.open .inc-modal");
const corpo = (page: Page) => janela(page).locator(".inc-modal-body");
const rodape = (page: Page) => janela(page).locator(".inc-modal-foot");
/** No celular, as oito partes do PEI ficam nesta lista. */
const listaDePartes = (page: Page) => janela(page).getByRole("combobox", { name: "Parte do PEI" });

/** As oito partes do PEI e o título do primeiro quadro de cada uma. */
const PARTES: Array<{ nome: string; titulo: string }> = [
  { nome: "Identificação", titulo: "Identificação e contexto" },
  { nome: "Perfil", titulo: "Perfil do aluno" },
  { nome: "Avaliação", titulo: "Avaliação pedagógica inicial" },
  { nome: "Objetivos", titulo: "Objetivos e metas" },
  { nome: "Adaptações", titulo: "Adaptações curriculares" },
  { nome: "Tec. Assistiva", titulo: "Tecnologia assistiva" },
  { nome: "Apoios e Família", titulo: "Apoios e serviços" },
  { nome: "Revisão", titulo: "Avaliação e revisão do PEI" },
];

/** PEI já começado: a janela abre dizendo que está salvo. */
const peiComecado = {
  diagnostico: "TEA",
  cid: "F84.0",
  serie: "3º Ano EF",
  potencialidades: "Memória visual muito boa.",
  atualizadoEm: "2026-11-10T12:00:00.000Z",
};

async function abrirFicha(page: Page, nome = "Lucas Andrade") {
  await cartao(page, nome).click();
  await expect(page.getByRole("heading", { level: 1, name: nome })).toBeVisible();
}

async function abrirPei(page: Page) {
  await aba(page, "PEI").click();
  await painel(page)
    .getByRole("button", { name: /^(Abrir|Começar) o PEI$/ })
    .click();
  await expect(janela(page).getByRole("heading", { level: 2 })).toContainText("Lucas Andrade");
}

/** Troca de parte do PEI: pela lista no celular, pelos botões no computador. */
async function irParaParte(page: Page, nome: string) {
  const lista = listaDePartes(page);
  if (await lista.isVisible()) {
    const rotulos = await lista.locator("option").allTextContents();
    await lista.selectOption({ label: rotulos.find((t) => t.includes(nome)) ?? nome });
  } else {
    await janela(page).getByRole("button", { name: nome }).first().click();
  }
  const parte = PARTES.find((p) => p.nome === nome);
  await expect(corpo(page)).toContainText(parte?.titulo ?? nome);
}

/**
 * Vizinhos do topo da aba (título, etiqueta e botões) que ficam a menos de
 * 8 px um do outro, em cima ou ao lado. O que vem logo depois do topo também
 * conta como vizinho.
 */
async function encostados(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const topo = document.querySelector<HTMLElement>(".panel.active .section-head");
    if (!topo) return ["a aba não tem topo"];
    const caixas = [...topo.children]
      .map((el) => ({
        nome: (el.textContent ?? "").trim().slice(0, 28),
        r: el.getBoundingClientRect(),
      }))
      .filter((c) => c.r.width > 0 && c.r.height > 0);
    let depois = topo.nextElementSibling;
    while (depois && depois.getBoundingClientRect().height === 0)
      depois = depois.nextElementSibling;
    if (depois) {
      caixas.push({
        nome: `depois do topo: ${(depois.textContent ?? "").trim().slice(0, 20)}`,
        r: depois.getBoundingClientRect(),
      });
    }
    const perto: string[] = [];
    for (let i = 0; i < caixas.length; i++) {
      for (let j = i + 1; j < caixas.length; j++) {
        const a = caixas[i].r;
        const b = caixas[j].r;
        // Negativo: as duas caixas ocupam a mesma faixa nesse sentido.
        const dx = Math.max(a.left, b.left) - Math.min(a.right, b.right);
        const dy = Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom);
        const distancia = dx < 0 && dy < 0 ? 0 : dx < 0 ? dy : dy < 0 ? dx : Infinity;
        if (distancia < 8) {
          perto.push(`"${caixas[i].nome}" e "${caixas[j].nome}": ${Math.round(distancia)} px`);
        }
      }
    }
    return perto;
  });
}

/** O que passa das bordas da janela aberta, e se o miolo dela rola para o lado. */
async function foraDaJanela(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const modal = document.querySelector<HTMLElement>(".inc-modal-overlay.open .inc-modal");
    if (!modal) return ["a janela não abriu"];
    const limite = modal.getBoundingClientRect();
    const fora = new Set<string>();
    modal
      .querySelectorAll<HTMLElement>("input,select,textarea,button,label,h2,h3,p")
      .forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        const passa = Math.max(r.right - limite.right, limite.left - r.left);
        if (passa > 0.5) {
          const texto = (el.textContent || el.getAttribute("placeholder") || "").trim();
          fora.add(
            `${el.tagName.toLowerCase()} "${texto.slice(0, 24)}" passa ${Math.round(passa)} px`,
          );
        }
      });
    const miolo = modal.querySelector<HTMLElement>(".inc-modal-body");
    if (miolo && miolo.scrollWidth > miolo.clientWidth + 1) {
      fora.add(`o miolo rola ${miolo.scrollWidth - miolo.clientWidth} px para o lado`);
    }
    return [...fora];
  });
}

/**
 * Teclado de mentira. Como no Android, o teclado encolhe só a parte visível
 * da tela: a página continua do mesmo tamanho.
 */
async function comTecladoDeMentira(page: Page) {
  await page.addInitScript(() => {
    const visivel = new EventTarget();
    let coberto = 0;
    Object.defineProperties(visivel, {
      height: { get: () => window.innerHeight - coberto },
      width: { get: () => window.innerWidth },
      scale: { get: () => 1 },
      offsetTop: { get: () => 0 },
      offsetLeft: { get: () => 0 },
      pageTop: { get: () => 0 },
      pageLeft: { get: () => 0 },
    });
    Object.defineProperty(window, "visualViewport", { get: () => visivel, configurable: true });
    (window as unknown as { __teclado: (px: number) => void }).__teclado = (px) => {
      coberto = px;
      visivel.dispatchEvent(new Event("resize"));
    };
  });
}
const teclado = (page: Page, px: number) =>
  page.evaluate((n) => (window as unknown as { __teclado: (px: number) => void }).__teclado(n), px);

const altura = async (alvo: ReturnType<Page["locator"]>) => (await alvo.boundingBox())?.height ?? 0;

/**
 * Palavras que aparecem partidas em duas linhas (um pedaço em cima, o resto
 * embaixo) dentro do último elemento que casa com o seletor.
 */
async function palavrasPartidas(page: Page, seletor: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const todos = document.querySelectorAll<HTMLElement>(sel);
    const raiz = todos[todos.length - 1];
    if (!raiz) return [`não achei ${sel}`];
    const partidas = new Set<string>();
    const andador = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    const faixa = document.createRange();
    for (let no = andador.nextNode(); no; no = andador.nextNode()) {
      const pai = no.parentElement;
      if (!pai || pai.closest("textarea, select, script, style")) continue;
      const caixa = pai.getBoundingClientRect();
      if (caixa.width === 0 || caixa.height === 0) continue;
      const texto = no.textContent ?? "";
      const palavra = /\S+/g;
      for (let m = palavra.exec(texto); m; m = palavra.exec(texto)) {
        // Endereços e códigos compridos podem quebrar; palavra comum, não.
        if (m[0].length < 2 || m[0].length > 24) continue;
        faixa.setStart(no, m.index);
        faixa.setEnd(no, m.index + m[0].length);
        const linhas = new Set(
          [...faixa.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)),
        );
        if (linhas.size > 1) partidas.add(m[0]);
      }
    }
    return [...partidas];
  }, seletor);
}

/** Um plano de aula já guardado para o Lucas. */
const plano = (id: string, titulo: string, data: string) => ({
  id,
  alunoId: LUCAS,
  data,
  disciplina: "Matemática",
  tema: "Frações",
  duracao: "50 min",
  tipoAtividade: "Atividade prática",
  titulo,
  objetivo: "Reconhecer metades e quartos com material concreto.",
  abertura: "Roda de conversa com tampinhas.",
  desenvolvimento: "Separar tampinhas em metades e quartos.",
  fechamento: "Registro com desenho.",
  habilidades: [{ codigo: "EF03MA09", descricao: "Associar metade e quarta parte à divisão." }],
  adaptacoes: [{ categoria: "Material", texto: "Tampinhas coloridas e cartões com figuras." }],
  sugestoes: [],
  materiais: ["Tampinhas", "Cartões"],
  observacoes: "",
  avaliacao: "Observação durante a atividade.",
  metodologia: "Aprendizagem com material concreto.",
});
const doisPlanos = {
  inc_plans: {
    [LUCAS]: [
      plano("p1", "Frações com tampinhas", "2026-11-12"),
      plano("p2", "Leitura de rótulos do mercado", "2026-11-13"),
    ],
  },
};
/** Um parecer já escrito, como o app guarda. */
const parecerPronto = {
  inc_parecer: {
    [LUCAS]: {
      titulo: "Parecer descritivo",
      resumo: "Lucas avançou na leitura de palavras simples.",
      pedagogico: "Lê palavras simples com apoio de imagens.",
      comportamental: "Segue a rotina com apoio visual.",
      sensorial: "Usa abafador em momentos de muito barulho.",
      familia: "Família participa das reuniões.",
      avancos: ["Lê palavras simples."],
      desafios: ["Manter a atenção por mais de 15 minutos."],
      encaminhamentos: ["Manter o apoio visual."],
      periodoLabel: "4º Bimestre · 2026",
      formato: "topicos",
      geradoEm: "20/11/2026, 12:00:00",
    },
  },
};

test.describe("Topo das abas da ficha: botões separados", () => {
  for (const [onde, tela] of [
    ["no celular", CELULAR],
    ["no computador", { width: 1280, height: 800 }],
  ] as const) {
    test(`${onde}, o título, a etiqueta e os botões do topo de cada aba não encostam`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize(tela);
      await ligar(context);
      await entrar(page, "/inclusao");
      await abrirFicha(page);
      for (const nome of ["Anamnese", "Planejamento", "Registros", "Relatório"]) {
        await aba(page, nome).click();
        await expect(painel(page).locator(".section-head h3")).toBeVisible();
        expect(await encostados(page), `aba ${nome}`).toEqual([]);
      }
    });
  }

  test("no celular os botões do Planejamento continuam todos lá, dentro da tela", async ({
    page,
    context,
  }) => {
    await page.setViewportSize(CELULAR);
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Planejamento").click();
    for (const nome of ["Gerar aula adaptada", "Atividades por períodos", "Salvar"]) {
      const caixa = await painel(page)
        .locator(".section-head")
        .getByRole("button", { name: nome })
        .boundingBox();
      expect(caixa, nome).not.toBeNull();
      expect(caixa!.x, nome).toBeGreaterThanOrEqual(0);
      expect(caixa!.x + caixa!.width, nome).toBeLessThanOrEqual(CELULAR.width);
    }
  });
});

test.describe("Janela do PEI no celular", () => {
  test.use({ viewport: CELULAR });

  test("nenhum campo passa da borda da janela, em nenhuma das oito partes", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComecado } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    for (const parte of PARTES) {
      await irParaParte(page, parte.nome);
      if (parte.nome === "Objetivos") {
        await janela(page).getByRole("button", { name: "Adicionar meta" }).click();
        await expect(janela(page).getByPlaceholder("O que se quer alcançar...")).toBeVisible();
      }
      expect(await foraDaJanela(page), `parte ${parte.nome}`).toEqual([]);
    }
  });

  test("os campos da identificação ficam um embaixo do outro, na largura da janela", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    const caixas = await corpo(page)
      .locator("input")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { esquerda: Math.round(r.left), largura: Math.round(r.width) };
        }),
      );
    expect(caixas.length).toBeGreaterThanOrEqual(12);
    expect(new Set(caixas.map((c) => c.esquerda)).size).toBe(1);
    for (const c of caixas) expect(c.largura).toBeGreaterThanOrEqual(280);
  });

  test("o topo fica arrumado: o aviso de salvo numa linha só, alinhado com o título", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComecado } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    const salvo = janela(page).locator(".inc-modal-head").getByText(/salvo/).last();
    await expect(salvo).toBeVisible();
    expect(await altura(salvo)).toBeLessThanOrEqual(22);
    const titulo = await janela(page).getByRole("heading", { level: 2 }).boundingBox();
    const linha = await janela(page).locator(".inc-modal-head .meta").boundingBox();
    expect(Math.abs(linha!.x - titulo!.x)).toBeLessThanOrEqual(2);
    expect(
      await janela(page)
        .locator(".inc-modal-head .meta")
        .evaluate((el) => getComputedStyle(el).textAlign),
    ).toMatch(/^(left|start)$/);
    // O número do protocolo continua à vista na janela.
    await expect(
      janela(page)
        .getByText(/Protocolo PEI-\d{4}-/)
        .filter({ visible: true }),
    ).toHaveCount(1);
  });

  test("a maior parte da tela fica para os campos", async ({ page, context }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComecado } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    const campos = await altura(corpo(page));
    expect(campos / CELULAR.height).toBeGreaterThanOrEqual(0.62);
  });

  test("as oito partes ficam numa lista de uma linha só, com as preenchidas marcadas", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComecado } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    const lista = listaDePartes(page);
    await expect(lista).toBeVisible();
    const opcoes = await lista.locator("option").allTextContents();
    expect(opcoes).toHaveLength(8);
    PARTES.forEach((p, i) => expect(opcoes[i]).toContain(p.nome));
    expect(opcoes[0]).toContain("✓");
    expect(opcoes[1]).toContain("✓");
    expect(opcoes[2]).not.toContain("✓");
    // Os oito botões de antes não ocupam mais quatro linhas.
    await expect(janela(page).getByRole("button", { name: /Revisão/ })).toBeHidden();
    await lista.selectOption({ label: opcoes[3] });
    await expect(corpo(page)).toContainText("Objetivos e metas");
    await expect(corpo(page)).not.toContainText("Identificação e contexto");
  });

  test("cada parte termina com Anterior e Próxima, e a parte nova abre do começo", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    await expect(corpo(page).getByRole("button", { name: "Anterior" })).toHaveCount(0);
    const proxima = corpo(page).getByRole("button", { name: "Próxima: Perfil" });
    await proxima.scrollIntoViewIfNeeded();
    await proxima.click();
    await expect(corpo(page)).toContainText("Perfil do aluno");
    await expect.poll(() => corpo(page).evaluate((el) => el.scrollTop)).toBe(0);
    await expect(listaDePartes(page).locator("option:checked")).toContainText("Perfil");
    await corpo(page).getByRole("button", { name: "Próxima: Avaliação" }).click();
    await expect(corpo(page)).toContainText("Avaliação pedagógica inicial");
    await corpo(page).getByRole("button", { name: "Anterior" }).click();
    await expect(corpo(page)).toContainText("Perfil do aluno");
    await expect.poll(() => corpo(page).evaluate((el) => el.scrollTop)).toBe(0);
    await irParaParte(page, "Revisão");
    await expect(corpo(page).getByRole("button", { name: /^Próxima/ })).toHaveCount(0);
    await expect(corpo(page).getByRole("button", { name: "Anterior" })).toBeVisible();
  });

  test("os campos, as opções de marcar e os botões têm tamanho de dedo", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    expect(await altura(listaDePartes(page)), "lista das partes").toBeGreaterThanOrEqual(44);
    expect(
      await altura(janela(page).getByPlaceholder("Nome da escola")),
      "campo",
    ).toBeGreaterThanOrEqual(44);
    expect(
      await altura(janela(page).getByRole("button", { name: "AEE", exact: true })),
      "opção",
    ).toBeGreaterThanOrEqual(40);
    expect(
      await altura(corpo(page).getByRole("button", { name: "Próxima: Perfil" })),
      "Próxima",
    ).toBeGreaterThanOrEqual(44);
    expect(
      await altura(janela(page).getByRole("button", { name: "Fechar" })),
      "Fechar",
    ).toBeGreaterThanOrEqual(40);
    await irParaParte(page, "Avaliação");
    expect(
      await altura(janela(page).getByRole("button", { name: "Em desenvolvimento" }).first()),
      "nível da avaliação",
    ).toBeGreaterThanOrEqual(40);
    await irParaParte(page, "Objetivos");
    const adicionar = janela(page).getByRole("button", { name: "Adicionar meta" });
    expect(await altura(adicionar), "Adicionar meta").toBeGreaterThanOrEqual(44);
    await adicionar.click();
    expect(
      await altura(janela(page).getByRole("button", { name: "A fazer" })),
      "progresso",
    ).toBeGreaterThanOrEqual(40);
    const apagar = await janela(page)
      .getByRole("button", { name: "Apagar a meta 1" })
      .boundingBox();
    expect(Math.min(apagar!.width, apagar!.height), "Apagar a meta").toBeGreaterThanOrEqual(40);
  });

  test("a caixa de texto cresce com o que a professora escreve, sem rolar por dentro", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    await irParaParte(page, "Perfil");
    const caixa = janela(page).getByPlaceholder(/O que o aluno já faz bem/);
    const antes = await altura(caixa);
    await caixa.fill(
      [
        "Reconhece todas as letras do alfabeto e lê palavras simples com apoio de imagens.",
        "Gosta de montar quebra-cabeças e de organizar objetos por cor e tamanho.",
        "Segue a rotina da sala quando ela é mostrada com figuras.",
        "Conta até 20 e compara quantidades com material concreto.",
      ].join("\n"),
    );
    const medidas = await caixa.evaluate((el) => ({
      visivel: el.clientHeight,
      total: el.scrollHeight,
    }));
    expect(medidas.total).toBeLessThanOrEqual(medidas.visivel + 1);
    expect(await altura(caixa)).toBeGreaterThan(antes + 60);
    expect(await foraDaJanela(page)).toEqual([]);
  });

  test("Salvar, Modelo da minha rede e Imprimir ficam numa linha só no rodapé", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    const tops: number[] = [];
    for (const nome of ["Salvar PEI", "Modelo da minha rede", "Imprimir / PDF"]) {
      const botao = rodape(page).getByRole("button", { name: nome });
      await expect(botao).toBeVisible();
      const caixa = await botao.boundingBox();
      expect(caixa!.x + caixa!.width, nome).toBeLessThanOrEqual(CELULAR.width);
      expect(caixa!.height, nome).toBeGreaterThanOrEqual(44);
      tops.push(Math.round(caixa!.y));
    }
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
  });

  test("com o teclado aberto, a tela fica para o campo em que se escreve", async ({
    page,
    context,
  }) => {
    await comTecladoDeMentira(page);
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComecado } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    await irParaParte(page, "Perfil");
    const campo = janela(page).getByPlaceholder(/O que engaja e motiva o aluno/);
    await campo.click();
    await teclado(page, TECLADO);
    // A janela cabe na parte da tela que o teclado não cobre.
    await expect.poll(() => altura(janela(page))).toBeLessThanOrEqual(CELULAR.height - TECLADO);
    await expect.poll(() => altura(corpo(page))).toBeGreaterThanOrEqual(300);
    await expect(listaDePartes(page)).toBeHidden();
    await expect(rodape(page).getByRole("button", { name: "Salvar PEI" })).toBeVisible();
    // O campo em que ela escreve aparece inteiro, sem ficar atrás do topo ou do rodapé.
    await expect
      .poll(async () => {
        const c = await campo.boundingBox();
        const m = await corpo(page).boundingBox();
        return c!.y >= m!.y - 1 && c!.y + c!.height <= m!.y + m!.height + 1;
      })
      .toBe(true);
    await campo.pressSequentially("Gosta de dinossauros.");
    await teclado(page, 0);
    await expect(listaDePartes(page)).toBeVisible();
    await expect.poll(() => altura(janela(page))).toBeGreaterThan(CELULAR.height - TECLADO);
    await expect
      .poll(
        async () =>
          ((await noAparelho(page, "inc_pei")) as Record<string, Linha>)?.[LUCAS]
            ?.interessesMotivacoes,
      )
      .toBe("Gosta de dinossauros.");
  });

  test("em celular que encolhe a página quando o teclado abre, também sobra tela para o campo", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComecado } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    await page.setViewportSize({ width: CELULAR.width, height: CELULAR.height - TECLADO });
    await expect.poll(() => altura(corpo(page))).toBeGreaterThanOrEqual(300);
    await expect(rodape(page).getByRole("button", { name: "Salvar PEI" })).toBeVisible();
  });

  test("preencher pelo celular guarda tudo do mesmo modo", async ({ page, context }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    await janela(page).getByPlaceholder("Nome da escola").fill("Escola Sol");
    await corpo(page).getByRole("button", { name: "Próxima: Perfil" }).click();
    await janela(page).getByRole("button", { name: "Visual", exact: true }).click();
    await corpo(page).getByRole("button", { name: "Próxima: Avaliação" }).click();
    await janela(page).getByRole("button", { name: "Em desenvolvimento" }).first().click();
    await irParaParte(page, "Objetivos");
    await janela(page)
      .getByPlaceholder(/O que se espera que o aluno desenvolva/)
      .fill("Ler frases curtas com autonomia.");
    await janela(page).getByRole("button", { name: "Adicionar meta" }).click();
    await janela(page)
      .getByPlaceholder("O que se quer alcançar...")
      .fill("Ler 10 palavras simples.");
    await janela(page).getByRole("button", { name: "Em construção" }).click();
    const guardado = async () =>
      ((await noAparelho(page, "inc_pei")) as Record<string, Linha> | null)?.[LUCAS] as
        Record<string, unknown> | undefined;
    await expect
      .poll(async () => (await guardado())?.objetivosLongoPrazo)
      .toBe("Ler frases curtas com autonomia.");
    await expect
      .poll(async () => ((await guardado())?.metasCurtoPrazo as Linha[] | undefined)?.[0]?.status)
      .toBe("em_construcao");
    const pei = (await guardado())!;
    expect(pei.escola).toBe("Escola Sol");
    expect(pei.estiloAprendizagem).toEqual(["Visual"]);
    expect(pei.avaliacaoPedagogica).toEqual({
      leitura_escrita: { nivel: "Em desenvolvimento", obs: "" },
    });
    expect((pei.metasCurtoPrazo as Linha[])[0].meta).toBe("Ler 10 palavras simples.");
    await rodape(page).getByRole("button", { name: "Salvar PEI" }).click();
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "PEI salvo" }),
    ).toBeVisible();
    await janela(page).getByRole("button", { name: "Fechar" }).click();
    await expect(painel(page)).toContainText("Em construção: 4 de 8 partes preenchidas");
  });
});

test.describe("Janela do PEI no computador", () => {
  test("as oito partes continuam em botões e a identificação em duas colunas", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComecado } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    await expect(
      janela(page).getByRole("heading", {
        name: "Plano Educacional Individualizado · Lucas Andrade",
      }),
    ).toBeVisible();
    for (const parte of PARTES) {
      await expect(janela(page).getByRole("button", { name: parte.nome }).first()).toBeVisible();
    }
    await expect(listaDePartes(page)).toBeHidden();
    const esquerdas = await corpo(page)
      .locator("input")
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
    expect(new Set(esquerdas).size).toBe(2);
    expect(await foraDaJanela(page)).toEqual([]);
    await expect(rodape(page)).toContainText("Salvo em");
  });

  test("o topo fica arrumado: protocolo, partes preenchidas e aviso de salvo numa linha só", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComecado } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    const linha = janela(page).locator(".inc-modal-head .meta");
    await expect(linha).toContainText(/Protocolo PEI-\d{4}-\w{4}/);
    await expect(linha).toContainText("2 de 8 partes preenchidas");
    await expect(linha).toContainText("salvo automaticamente");
    expect(await altura(linha)).toBeLessThanOrEqual(22);
    const titulo = await janela(page).getByRole("heading", { level: 2 }).boundingBox();
    expect(Math.abs((await linha.boundingBox())!.x - titulo!.x)).toBeLessThanOrEqual(2);
  });

  test("cada parte também termina com Anterior e Próxima", async ({ page, context }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await abrirPei(page);
    await corpo(page).getByRole("button", { name: "Próxima: Perfil" }).click();
    await expect(corpo(page)).toContainText("Perfil do aluno");
    await expect.poll(() => corpo(page).evaluate((el) => el.scrollTop)).toBe(0);
    await corpo(page).getByRole("button", { name: "Anterior" }).click();
    await expect(corpo(page)).toContainText("Identificação e contexto");
  });
});

test.describe("Outras abas e janelas no celular: nada espremido", () => {
  test.use({ viewport: CELULAR });

  test("na lista de planos, Selecionar todos, Plano completo e Apenas tópicos ficam com as palavras inteiras", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: doisPlanos });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Planejamento").click();
    await expect(painel(page).getByRole("button", { name: "Selecionar todos" })).toBeVisible();
    expect(await palavrasPartidas(page, ".panel.active")).toEqual([]);
    for (const nome of ["Selecionar todos", "Plano completo", "Apenas tópicos"]) {
      const caixa = await painel(page).getByRole("button", { name: nome }).boundingBox();
      expect(caixa, nome).not.toBeNull();
      expect(caixa!.x, nome).toBeGreaterThanOrEqual(0);
      expect(caixa!.x + caixa!.width, nome).toBeLessThanOrEqual(CELULAR.width);
      expect(caixa!.height, `${nome}: altura de dedo`).toBeGreaterThanOrEqual(40);
    }
    await painel(page).getByRole("button", { name: "Apenas tópicos" }).click();
    await expect(
      painel(page).getByRole("button", { name: "Abrir", exact: true }).first(),
    ).toBeVisible();
    expect(await palavrasPartidas(page, ".panel.active"), "só os tópicos").toEqual([]);
  });

  test("na janela de editar um plano, o título tem um campo largo e nada passa da borda", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: doisPlanos });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Planejamento").click();
    await painel(page).getByRole("button", { name: "Abrir / Editar" }).first().click();
    await expect(janela(page).getByRole("heading", { level: 2 })).toContainText(
      "Frações com tampinhas",
    );
    expect(await foraDaJanela(page)).toEqual([]);
    expect(await palavrasPartidas(page, ".inc-modal-overlay.open .inc-modal")).toEqual([]);
    const larguras = await corpo(page)
      .locator("input")
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
    // Título, data da aula, duração, disciplina e tema.
    expect(larguras).toHaveLength(5);
    expect(larguras[0], "o campo do título").toBeGreaterThanOrEqual(280);
    for (const l of larguras) expect(l).toBeGreaterThanOrEqual(120);
  });

  test("o título da janela de distribuir as atividades fica inteiro, com o detalhe embaixo", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: doisPlanos });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Planejamento").click();
    await painel(page).getByRole("button", { name: "Selecionar todos" }).click();
    await painel(page)
      .getByRole("button", { name: /Sofia preencher agenda/ })
      .click();
    const titulo = janela(page).getByRole("heading", {
      level: 2,
      name: "Como distribuir as atividades?",
    });
    await expect(titulo).toBeVisible();
    expect(await palavrasPartidas(page, ".inc-modal-overlay.open .inc-modal")).toEqual([]);
    // Duas linhas, no máximo, para um título deste tamanho.
    expect(await altura(titulo)).toBeLessThanOrEqual(46);
    const detalhe = janela(page).locator(".inc-modal-head .meta");
    await expect(detalhe).toHaveText("2 atividade(s) selecionada(s)");
    const [t, d] = [await titulo.boundingBox(), await detalhe.boundingBox()];
    expect(d!.y, "o detalhe vem embaixo do título").toBeGreaterThanOrEqual(t!.y + t!.height - 1);
    await expect(janela(page).getByRole("button", { name: "Fechar" })).toBeVisible();
  });

  test("na aba Relatório, as fontes e o cabeçalho do parecer ficam com as palavras inteiras", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: parecerPronto });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Relatório").click();
    await expect(painel(page).getByText("Fontes que serão usadas no parecer")).toBeVisible();
    await expect(painel(page).getByText(/Gerado em 20\/11\/2026/)).toBeVisible();
    expect(await palavrasPartidas(page, ".panel.active")).toEqual([]);
  });

  test("na aba Anamnese, o nome de cada eixo e a contagem ficam com as palavras inteiras", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Anamnese").click();
    await expect(painel(page).locator(".anam-summary").first()).toBeVisible();
    expect(await painel(page).locator(".anam-summary").count()).toBe(14);
    expect(await palavrasPartidas(page, ".panel.active")).toEqual([]);
  });
});

test.describe("Janelas no computador: o topo continua igual", () => {
  test("o detalhe da janela continua ao lado do título", async ({ page, context }) => {
    await ligar(context, { noAparelho: doisPlanos });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Planejamento").click();
    await painel(page).getByRole("button", { name: "Selecionar todos" }).click();
    await painel(page)
      .getByRole("button", { name: /Sofia preencher agenda/ })
      .click();
    const titulo = janela(page).getByRole("heading", {
      level: 2,
      name: "Como distribuir as atividades?",
    });
    const detalhe = janela(page).locator(".inc-modal-head .meta");
    const [t, d] = [await titulo.boundingBox(), await detalhe.boundingBox()];
    expect(d!.x, "o detalhe fica à direita do título").toBeGreaterThanOrEqual(t!.x + t!.width - 1);
    expect(d!.y, "na mesma faixa do título").toBeLessThan(t!.y + t!.height);
  });
});
