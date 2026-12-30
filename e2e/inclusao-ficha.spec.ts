import { test, expect, type Page } from "@playwright/test";
import {
  LUCAS,
  entrar,
  larguras,
  ligar,
  naNuvem,
  noAparelho,
  type Linha,
} from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — ficha do aluno na Inclusão, mais simples.
 *
 * O topo mostra os dados do aluno numa linha e um botão só. As partes da ficha
 * são seis abas (Resumo, Anamnese, PEI, Planejamento, Registros e Relatório).
 * O resumo mostra um único próximo passo: anamnese, depois PEI, depois registros.
 * Tudo o que a professora preenche continua salvo e voltando igual.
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
const fecharJanela = (page: Page) => janela(page).locator(".inc-modal-close").click();
const avisos = (page: Page) => page.locator("[data-sonner-toast]");

async function abrirFicha(page: Page, nome = "Lucas Andrade") {
  await cartao(page, nome).click();
  await expect(page.getByRole("heading", { level: 1, name: nome })).toBeVisible();
}

/** Anamnese com todos os eixos respondidos. */
const anamneseCompleta = () =>
  Array.from({ length: 14 }, (_, i) => ({
    l: `Eixo ${i + 1}`,
    items: [{ d: "Descritor de teste", s: "consolidado" }],
    obs: "",
  }));

/** PEI com três das oito partes escritas pela professora. */
const peiComTresPartes = {
  diagnostico: "TEA",
  cid: "F84.0",
  serie: "3º Ano EF",
  potencialidades: "Memória visual muito boa.",
  objetivosLongoPrazo: "Ler frases curtas com autonomia.",
  atualizadoEm: "2026-11-10T12:00:00.000Z",
};

/** PEI com as oito partes preenchidas. */
const peiCompleto = {
  ...peiComTresPartes,
  avaliacaoPedagogica: { leitura_escrita: { nivel: "Em desenvolvimento", obs: "" } },
  adaptacoesConteudo: "Textos curtos com apoio de imagens.",
  softwaresAplicativos: "Prancha de comunicação no tablet.",
  frequenciaAEE: "2 vezes por semana",
  dataRevisao: "2027-03-01",
};

/** PEI só com o que o app copia do cadastro ao abrir a janela do PEI. */
const peiSoDoCadastro = {
  diagnostico: "TEA",
  cid: "F84.0",
  serie: "3º Ano EF",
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

/**
 * O mínimo para a Sofia aceitar escrever o relatório: um registro de aula e uma
 * observação na anamnese (assim o teste não depende do dia em que roda).
 */
const paraORelatorio = {
  inc_reg: { [LUCAS]: [registro(1, "Leu três palavras sozinho.")] },
  inc_anam_obs_geral: { [LUCAS]: "Gosta de dinossauros e de montar quebra-cabeças." },
};

const parecerDaSofia = (corpo: Linha) => ({
  parecer:
    corpo.formato === "texto"
      ? {
          titulo: "Parecer descritivo",
          texto: "Lucas avançou na leitura.\nSegue com apoio visual.",
        }
      : {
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

/** Na aba Relatório: escolhe o formato e pede o parecer à Sofia. */
async function gerarParecer(page: Page, formato: "topicos" | "texto" = "topicos") {
  await aba(page, "Relatório").click();
  await painel(page).locator("select").nth(3).selectOption(formato);
  await painel(page)
    .getByRole("button", { name: /(Gerar|Regenerar) com a Sofia/ })
    .click();
  await expect(avisos(page).filter({ hasText: "Parecer gerado" })).toBeVisible();
}

test.describe("Ficha do aluno na Inclusão: mais simples", () => {
  test("o topo mostra os dados do aluno numa linha e um botão só", async ({ page, context }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(topo(page).locator(".ficha-info")).toContainText("TEA");
    await expect(topo(page).locator(".ficha-info")).toContainText(
      "8 anos · Turma 3º ano A · CID F84.0 · AEE 2x/sem · Mediadora: Carla",
    );
    // Um botão principal só. O PEI e os objetivos saem do topo e vão para a aba PEI.
    await expect(topo(page).getByRole("button", { name: "Adaptar aula de hoje" })).toBeVisible();
    await expect(topo(page).getByRole("button", { name: /PEI|Objetivos/ })).toHaveCount(0);
    await expect(topo(page).getByRole("button")).toHaveText([
      /Voltar à lista/,
      "Editar",
      /Adaptar aula de hoje/,
    ]);
  });

  test("Editar abre os dados do aluno e a mudança aparece no topo", async ({ page, context }) => {
    const servidor = await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await topo(page).getByRole("button", { name: "Editar" }).click();
    await expect(
      janela(page).getByRole("heading", { name: "Editar dados do aluno" }),
    ).toBeVisible();
    await janela(page).getByLabel("Turma").fill("4º ano B");
    await janela(page).getByRole("button", { name: "Salvar alterações" }).click();
    await expect(topo(page).locator(".ficha-info")).toContainText("Turma 4º ano B");
    expect(servidor.banco.alunos_inclusao.find((l) => l.id === LUCAS)?.turma).toBe("4º ano B");
  });

  test("as partes da ficha são seis abas, com o PEI como aba própria", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(abas(page).getByRole("tab")).toHaveText([
      "Resumo",
      "Anamnese",
      "PEI",
      "Planejamento",
      "Registros",
      "Relatório",
    ]);
    await expect(aba(page, "Resumo")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText(/O que você quer ver de/)).toHaveCount(0);
    await aba(page, "Registros").click();
    await expect(aba(page, "Registros")).toHaveAttribute("aria-selected", "true");
    await expect(aba(page, "Resumo")).toHaveAttribute("aria-selected", "false");
    await expect(
      painel(page).getByRole("heading", { name: /Registros pedagógicos/ }),
    ).toBeVisible();
    await expect(page).toHaveURL(/tab=reg/);
  });

  test("o resumo mostra um próximo passo só, com três etapas e um botão", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(proximo(page).getByRole("heading", { level: 2 })).toHaveText(
      "Próximo passo: conhecer Lucas",
    );
    await expect(proximo(page).getByRole("listitem")).toHaveText([
      /Anamnese.*0 de 14 respondidas · uns 10 minutos/,
      /PEI.*A Sofia escreve, você revisa/,
      /Registros.*Anote o que acontece nas aulas/,
    ]);
    // Além das três etapas, um botão só: o do passo de agora.
    await expect(proximo(page).getByRole("button")).toHaveCount(4);
    await expect(proximo(page).getByRole("button", { name: "Começar a anamnese" })).toBeVisible();
    // A anamnese não é pedida várias vezes na mesma tela.
    await expect(painel(page).getByRole("button", { name: /anamnese/i })).toHaveCount(2);
    await expect(painel(page).getByRole("heading", { name: "Últimos registros" })).toBeVisible();
    await expect(painel(page)).toContainText("Nenhum registro ainda.");
    await expect(painel(page)).toContainText(
      "PEI com base na LBI (Lei 13.146/2015), na Lei 12.764/2012 e na BNCC.",
    );
    // Os quadros repetidos de antes saem do resumo.
    for (const quadro of ["Contexto rápido", "Eixos ativos", "Habilidades", "Linha do tempo"])
      await expect(painel(page).getByText(quadro)).toHaveCount(0);
  });

  test("cada etapa do próximo passo leva para a sua aba", async ({ page, context }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await proximo(page).getByRole("button", { name: /^PEI/ }).click();
    await expect(aba(page, "PEI")).toHaveAttribute("aria-selected", "true");
    await aba(page, "Resumo").click();
    await proximo(page)
      .getByRole("button", { name: /^Registros/ })
      .click();
    await expect(aba(page, "Registros")).toHaveAttribute("aria-selected", "true");
    await aba(page, "Resumo").click();
    await proximo(page).getByRole("button", { name: "Começar a anamnese" }).click();
    await expect(aba(page, "Anamnese")).toHaveAttribute("aria-selected", "true");
    await expect(painel(page).getByRole("heading", { name: /Anamnese · 0 de 14/ })).toBeVisible();
  });

  test("com a anamnese completa, o próximo passo é o PEI", async ({ page, context }) => {
    await ligar(context, { noAparelho: { inc_anam: { [LUCAS]: anamneseCompleta() } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(proximo(page).getByRole("heading", { level: 2 })).toHaveText(
      "Próximo passo: o PEI de Lucas",
    );
    await expect(proximo(page).getByRole("listitem").first()).toContainText("Completa");
    await proximo(page).getByRole("button", { name: "Abrir o PEI" }).click();
    await expect(aba(page, "PEI")).toHaveAttribute("aria-selected", "true");
  });

  test("o resumo e o topo dizem o mesmo sobre o PEI (3 de 8)", async ({ page, context }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComTresPartes } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(topo(page)).toContainText("PEI em construção (3 de 8)");
    await expect(proximo(page).getByRole("listitem").nth(1)).toContainText("3 de 8 partes");
    await expect(painel(page)).not.toContainText("0/8");
  });

  test("com a anamnese e o PEI completos, o resumo não pede mais o PEI", async ({
    page,
    context,
  }) => {
    await ligar(context, {
      noAparelho: {
        inc_anam: { [LUCAS]: anamneseCompleta() },
        inc_pei: { [LUCAS]: peiCompleto },
      },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(topo(page)).toContainText("PEI completo");
    await expect(proximo(page).getByRole("heading", { level: 2 })).toHaveText(
      "Próximo passo: registrar as aulas",
    );
    await expect(proximo(page).getByRole("listitem").nth(1)).toContainText("Completo");
    await proximo(page).getByRole("button", { name: "Novo registro" }).click();
    await expect(aba(page, "Registros")).toHaveAttribute("aria-selected", "true");
    await expect(janela(page).getByRole("heading", { name: /Novo registro/ })).toBeVisible();
  });

  test("o resumo mostra os últimos registros e os objetivos do PEI", async ({ page, context }) => {
    await ligar(context, {
      noAparelho: {
        inc_reg: {
          [LUCAS]: [
            registro(1, "Leu três palavras sozinho."),
            registro(2, "Pediu pausa com o cartão."),
            registro(3, "Participou da roda."),
            registro(4, "Registro mais antigo."),
          ],
        },
        inc_pei: {
          [LUCAS]: {
            ...peiComTresPartes,
            metasCurtoPrazo: [
              {
                id: "m1",
                meta: "Ler palavras de duas sílabas",
                indicador: "",
                area: "Cognitiva",
                status: "realizado",
              },
              {
                id: "m2",
                meta: "Contar até 20",
                indicador: "",
                area: "Cognitiva",
                status: "a_fazer",
              },
            ],
          },
        },
      },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    const ultimos = painel(page).getByRole("region", { name: "Últimos registros" });
    await expect(ultimos.locator(".reg-item")).toHaveCount(3);
    await expect(ultimos).toContainText("Leu três palavras sozinho.");
    await expect(ultimos).not.toContainText("Registro mais antigo.");
    const objetivos = painel(page).getByRole("region", { name: "Objetivos do PEI" });
    await expect(objetivos).toContainText("1 de 2 realizados");
    await objetivos.getByRole("button", { name: "Ver objetivos" }).click();
    await expect(
      janela(page).getByRole("heading", { name: /Objetivos do PEI · Lucas/ }),
    ).toBeVisible();
    await fecharJanela(page);
    await ultimos.getByRole("button", { name: "Ver todos os 4 registros" }).click();
    await expect(aba(page, "Registros")).toHaveAttribute("aria-selected", "true");
  });

  test("com a anamnese começada, o resumo mostra o que ela diz, sem repetir os dados do topo", async ({
    page,
    context,
  }) => {
    await ligar(context, {
      noAparelho: {
        inc_reg: {
          [LUCAS]: [registro(1, "Leu bem."), registro(2, "Participou."), registro(3, "Evoluiu.")],
        },
      },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Anamnese").click();
    const eixo = painel(page).locator(".anam-item", { hasText: "Desempenho Acadêmico" });
    await eixo.locator(".anam-summary").click();
    await eixo.locator(".anam-desc").first().getByRole("radio", { name: "Consolidado" }).click();
    await aba(page, "Resumo").click();
    const daAnamnese = painel(page).getByRole("region", { name: "O que a anamnese mostra" });
    await expect(daAnamnese).toContainText("Desempenho acadêmico");
    await expect(daAnamnese).toContainText("Destaques");
    // Turma, diagnóstico, CID e AEE já estão no topo: não se repetem aqui.
    for (const repetido of ["Diagnóstico", "CID", "AEE", "Turma"])
      await expect(daAnamnese.getByText(repetido, { exact: true })).toHaveCount(0);
    await expect(
      painel(page).getByRole("region", { name: "Evolução das habilidades" }),
    ).toContainText("Leitura / Escrita / Cálculo");
  });

  test("a aba PEI abre o PEI, os objetivos e a página da Sofia já com o aluno", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "PEI").click();
    await expect(painel(page).getByRole("heading", { name: "PEI de Lucas" })).toBeVisible();
    await expect(painel(page)).toContainText("Ainda não começado");
    await painel(page).getByRole("button", { name: "Começar o PEI" }).click();
    await expect(
      janela(page).getByRole("heading", { name: /Plano Educacional Individualizado · Lucas/ }),
    ).toBeVisible();
    await fecharJanela(page);
    await painel(page).getByRole("button", { name: "Objetivos do PEI" }).click();
    await expect(
      janela(page).getByRole("heading", { name: /Objetivos do PEI · Lucas/ }),
    ).toBeVisible();
    await fecharJanela(page);
    const paraASofia = painel(page).getByRole("link", { name: "Escrever o PEI com a Sofia" });
    await expect(paraASofia).toHaveAttribute(
      "href",
      new RegExp(`/inclusao/pei\\?(.*&)?aluno=${LUCAS}`),
    );
    await paraASofia.click();
    await expect(page).toHaveURL(/\/inclusao\/pei\?/);
    await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Escrever o PEI com a Sofia" })).toBeVisible();
  });

  test("a aba PEI diz quanto do PEI já está feito", async ({ page, context }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComTresPartes } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "PEI").click();
    await expect(painel(page)).toContainText("Em construção: 3 de 8 partes preenchidas");
    await expect(painel(page).getByRole("button", { name: "Abrir o PEI" })).toBeVisible();
  });

  test("no celular as seis abas ficam em duas linhas de três, sem rolagem para o lado", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    const caixas = await abas(page)
      .getByRole("tab")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { cima: Math.round(r.top), esquerda: r.left, direita: r.right };
        }),
      );
    expect(caixas).toHaveLength(6);
    expect(new Set(caixas.slice(0, 3).map((c) => c.cima)).size).toBe(1);
    expect(new Set(caixas.slice(3).map((c) => c.cima)).size).toBe(1);
    expect(caixas[3].cima).toBeGreaterThan(caixas[0].cima);
    for (const c of caixas) {
      expect(c.esquerda).toBeGreaterThanOrEqual(0);
      expect(c.direita).toBeLessThanOrEqual(390);
    }
    expect(await abas(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const nome of ["Resumo", "Anamnese", "PEI", "Planejamento", "Registros", "Relatório"]) {
      await aba(page, nome).click();
      const l = await larguras(page);
      expect(l.conteudo, `aba ${nome}`).toBeLessThanOrEqual(l.janela);
    }
  });

  test("no celular o próximo passo já aparece na primeira tela", async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(proximo(page).getByRole("heading", { level: 2 })).toBeInViewport();
  });
});

test.describe("Ficha do aluno na Inclusão: falhas consertadas", () => {
  test("recarregar a página continua na ficha do aluno, na mesma aba", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Registros").click();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();
    await expect(aba(page, "Registros")).toHaveAttribute("aria-selected", "true");
    // A aba nova (PEI) também volta no mesmo lugar.
    await aba(page, "PEI").click();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Lucas Andrade" })).toBeVisible();
    await expect(aba(page, "PEI")).toHaveAttribute("aria-selected", "true");
  });

  test("endereço de um aluno que não existe abre a lista", async ({ page, context }) => {
    await ligar(context);
    await entrar(page, "/inclusao?view=detail&aluno=nao-existe");
    await expect(page.getByRole("heading", { level: 1, name: "Inclusão" })).toBeVisible();
    await expect(cartao(page, "Lucas Andrade")).toBeVisible();
  });

  test("o cartão e o quadro da lista contam a anamnese sem apertar Salvar", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Anamnese").click();
    const eixo = painel(page).locator(".anam-item").first();
    await eixo.locator(".anam-summary").click();
    await eixo.locator(".anam-desc").first().getByRole("radio", { name: "Consolidado" }).click();
    await expect(painel(page).getByRole("heading", { name: /1 de 14 eixos/ })).toBeVisible();
    await page.getByRole("button", { name: "Voltar à lista" }).click();
    await expect(cartao(page, "Lucas Andrade")).toContainText("1/14");
    await expect(page.locator(".inc-resumo")).toContainText("1 em andamento");
  });

  test("o cartão da lista conta os objetivos do PEI sem apertar Salvar", async ({
    page,
    context,
  }) => {
    await ligar(context, {
      noAparelho: {
        inc_pei: {
          [LUCAS]: {
            ...peiComTresPartes,
            metasCurtoPrazo: [
              {
                id: "m1",
                meta: "Ler palavras de duas sílabas",
                indicador: "",
                area: "Cognitiva",
                status: "realizado",
              },
              {
                id: "m2",
                meta: "Contar até 20",
                indicador: "",
                area: "Cognitiva",
                status: "a_fazer",
              },
            ],
          },
        },
      },
    });
    await entrar(page, "/inclusao");
    await expect(cartao(page, "Lucas Andrade").locator(".sc-stats")).toContainText("1/2");
  });

  test("dá para digitar no parecer em tópicos sem o cursor sair da caixa", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, {
      sofia: { "gerar-parecer-inclusao": parecerDaSofia },
      noAparelho: { ...paraORelatorio },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await gerarParecer(page, "topicos");
    await expect(painel(page)).toContainText("Lucas avançou na leitura de palavras.");
    await painel(page).getByRole("button", { name: "Editar", exact: true }).click();
    const caixa = janela(page).locator("textarea").first();
    await caixa.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" XYZ", { delay: 30 });
    await expect(caixa).toHaveValue("Lucas avançou na leitura de palavras. XYZ");
    await janela(page).getByRole("button", { name: "Salvar alterações" }).click();
    await expect
      .poll(
        () =>
          (naNuvem(servidor, "inc_parecer") as Record<string, Linha> | undefined)?.[LUCAS]?.resumo,
      )
      .toBe("Lucas avançou na leitura de palavras. XYZ");
  });

  test("abrir e fechar o PEI sem escrever nada não cria um PEI", async ({ page, context }) => {
    const servidor = await ligar(context, {
      sofia: { "gerar-parecer-inclusao": parecerDaSofia },
      noAparelho: { ...paraORelatorio },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "PEI").click();
    await painel(page).getByRole("button", { name: "Começar o PEI" }).click();
    await expect(janela(page).getByRole("heading", { name: /Plano Educacional/ })).toBeVisible();
    // O PEI guarda sozinho o que a professora escreve, um pouco depois de cada mudança.
    await page.waitForTimeout(1600);
    await fecharJanela(page);
    const guardado = (await noAparelho(page, "inc_pei")) as Record<string, unknown> | null;
    expect(guardado?.[LUCAS]).toBeUndefined();
    await page.waitForTimeout(1200);
    expect(naNuvem(servidor, "inc_pei")).toBeUndefined();
    await expect(painel(page)).toContainText("Ainda não começado");
    await gerarParecer(page);
    await expect(avisos(page).filter({ hasText: "Parecer gerado" })).toContainText(
      "sem PEI cadastrado",
    );
    await expect(painel(page)).toContainText("Gerado sem PEI cadastrado");
  });

  test("o PEI continua guardando sozinho o que a professora escreve", async ({ page, context }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "PEI").click();
    await painel(page).getByRole("button", { name: "Começar o PEI" }).click();
    await janela(page).locator('input[placeholder="Nome da escola"]').fill("Escola Sol");
    await expect(janela(page)).toContainText("salvo automaticamente");
    await expect
      .poll(
        async () => ((await noAparelho(page, "inc_pei")) as Record<string, Linha>)?.[LUCAS]?.escola,
      )
      .toBe("Escola Sol");
    await fecharJanela(page);
    await expect(painel(page)).toContainText("Em construção: 1 de 8 partes preenchidas");
    await expect(topo(page)).toContainText("PEI em construção (1 de 8)");
  });

  test("o PEI também guarda quando a professora apaga o que tinha escrito", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "PEI").click();
    await painel(page).getByRole("button", { name: "Começar o PEI" }).click();
    const escola = janela(page).locator('input[placeholder="Nome da escola"]');
    const guardada = async () =>
      ((await noAparelho(page, "inc_pei")) as Record<string, Linha> | null)?.[LUCAS]?.escola;
    await escola.fill("Escola Sol");
    await expect.poll(guardada).toBe("Escola Sol");
    await escola.fill("");
    await expect.poll(guardada).toBe("");
  });

  test("fechar o PEI logo depois de escrever não perde o que foi escrito", async ({
    page,
    context,
  }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "PEI").click();
    await painel(page).getByRole("button", { name: "Começar o PEI" }).click();
    await janela(page).locator('input[placeholder="Nome da escola"]').fill("Escola Sol");
    // Fecha na hora, sem esperar o PEI guardar sozinho.
    await fecharJanela(page);
    await expect(painel(page)).toContainText("Em construção: 1 de 8 partes preenchidas");
    await expect
      .poll(
        async () =>
          ((await noAparelho(page, "inc_pei")) as Record<string, Linha> | null)?.[LUCAS]?.escola,
      )
      .toBe("Escola Sol");
  });

  test("PEI guardado só com os dados do cadastro não entra no relatório como PEI", async ({
    page,
    context,
  }) => {
    const servidor = await ligar(context, {
      sofia: { "gerar-parecer-inclusao": parecerDaSofia },
      noAparelho: {
        inc_pei: { [LUCAS]: peiSoDoCadastro },
        ...paraORelatorio,
      },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await gerarParecer(page);
    await expect(avisos(page).filter({ hasText: "Parecer gerado" })).toContainText(
      "sem PEI cadastrado",
    );
    const pedido = servidor.pedidos.filter((p) => p.nome === "gerar-parecer-inclusao").pop();
    expect(pedido?.corpo.peiResumo).toBe("");
    await expect(painel(page)).toContainText("Gerado sem PEI cadastrado");
  });

  test("PEI escrito pela professora continua indo para o relatório", async ({ page, context }) => {
    const servidor = await ligar(context, {
      sofia: { "gerar-parecer-inclusao": parecerDaSofia },
      noAparelho: {
        inc_pei: { [LUCAS]: peiComTresPartes },
        ...paraORelatorio,
      },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await gerarParecer(page);
    await expect(avisos(page).filter({ hasText: "Parecer gerado" })).toContainText(
      "PEI considerado",
    );
    const pedido = servidor.pedidos.filter((p) => p.nome === "gerar-parecer-inclusao").pop();
    expect(String(pedido?.corpo.peiResumo)).toContain("Memória visual muito boa.");
  });

  test("aula adaptada não trata os dados do cadastro como PEI", async ({ page, context }) => {
    const servidor = await ligar(context, {
      sofia: { "gerar-atividade": planoDaSofia },
      noAparelho: { inc_pei: { [LUCAS]: peiSoDoCadastro } },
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
    expect(anotacoes).toContain("Sem PEI cadastrado");
    expect(anotacoes).not.toContain("PEI vigente");
  });

  test("na conversa, a Sofia é avisada de que o PEI está completo", async ({ page, context }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiCompleto } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(topo(page)).toContainText("PEI completo");
    const avisoDaTela = await perguntarParaASofia(page);
    await expect.poll(avisoDaTela).toContain("PEI: completo.");
  });

  test("na conversa, a Sofia é avisada de que o PEI está pela metade", async ({
    page,
    context,
  }) => {
    await ligar(context, { noAparelho: { inc_pei: { [LUCAS]: peiComTresPartes } } });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await expect(topo(page)).toContainText("PEI em construção (3 de 8)");
    const avisoDaTela = await perguntarParaASofia(page);
    await expect.poll(avisoDaTela).toContain("PEI: em rascunho.");
  });

  test("na conversa, PEI só com os dados do cadastro não conta como PEI", async ({
    page,
    context,
  }) => {
    await ligar(context, {
      noAparelho: {
        inc_pei: { [LUCAS]: { ...peiSoDoCadastro, diagnostico: "Transtorno do Espectro Autista" } },
      },
    });
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    const avisoDaTela = await perguntarParaASofia(page);
    await expect.poll(avisoDaTela).toContain("PEI: não criado.");
  });

  test("a aba Relatório não mostra texto de exemplo", async ({ page, context }) => {
    await ligar(context);
    await entrar(page, "/inclusao");
    await abrirFicha(page);
    await aba(page, "Relatório").click();
    await expect(painel(page).getByRole("heading", { name: /Relatórios/ })).toBeVisible();
    await expect(painel(page)).not.toContainText("Pareceres anteriores");
    await expect(painel(page)).not.toContainText("Próximos pareceres sugeridos");
    await expect(painel(page)).not.toContainText("sugerido para 20/05");
  });

  test("os textos citam os botões e as abas que existem", async ({ page, context }) => {
    await ligar(context, {
      noAparelho: {
        inc_plans: {
          [LUCAS]: [
            {
              id: "p1",
              alunoId: LUCAS,
              titulo: "Frações com tampinhas",
              tema: "Frações",
              disciplina: "Matemática",
              data: "",
              habilidades: [],
              adaptacoes: [],
            },
          ],
        },
      },
    });
    await entrar(page, "/inclusao");
    // O tutorial fala das abas pelo nome que elas têm na ficha.
    await page.getByRole("button", { name: /Como funciona/ }).click();
    await expect(janela(page)).toContainText("Resumo");
    await expect(janela(page)).not.toContainText("Visão de hoje");
    await expect(janela(page)).not.toContainText("Relatório IA");
    await expect(janela(page)).not.toContainText("Assistente IA");
    await fecharJanela(page);
    // A tela vazia do planejamento cita o botão que existe.
    await abrirFicha(page, "Maria Eduarda Silva");
    await aba(page, "Planejamento").click();
    await expect(painel(page)).toContainText("Use Gerar aula adaptada para começar.");
    await expect(painel(page).getByRole("button", { name: "Gerar aula adaptada" })).toBeVisible();
    // O relatório só promete o que a Sofia recebe: as aulas adaptadas não
    // entram no parecer, então o texto não fala delas (antes: "plano(s) PEI").
    await page.getByRole("button", { name: "Voltar à lista" }).click();
    await abrirFicha(page, "Lucas Andrade");
    await aba(page, "Relatório").click();
    await expect(painel(page)).toContainText(
      "A Sofia consolida 0 registro(s) do período de Lucas em um parecer",
    );
    await expect(painel(page)).not.toContainText("plano(s) PEI");
  });
});
