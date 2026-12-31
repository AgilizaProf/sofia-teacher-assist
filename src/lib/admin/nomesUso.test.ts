import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { motivoDaFalhaDoChat, SofiaTempoEsgotadoError } from "@/components/sofia/streamControl";
import { ErroIA, ferramentaDoPedido, type TipoErroIA } from "@/lib/sofia/invocarIA";
import {
  NOME_TELA,
  TELAS_DO_APP,
  caminhoEmPalavras,
  diaDeBrasilia,
  diasDesde,
  haQuantosDias,
  linhasDaPrimeiraTela,
  nomeAcao,
  nomeAjuste,
  nomeAlvo,
  nomeDocumento,
  nomeErroIA,
  nomeFerramenta,
  nomeParte,
  nomeSaida,
  nomeTela,
  passoEmPalavras,
} from "./nomesUso";

// Nomes que o "Mapa de uso" (/admin/mapa) mostra no lugar dos códigos do app.

/** Endereço da tela de um arquivo de src/routes, ou null se o arquivo não é tela do app. */
function telaDoArquivo(arquivo: string): string | null {
  const nome = arquivo.replace(/\.tsx$/, "");
  // Fora do mapa: a moldura, o painel de administração, as telas de entrada e
  // o link curto de indicação.
  if (nome === "__root" || nome === "$ref" || nome === "reset-password") return null;
  if (nome === "admin" || nome.startsWith("admin.") || nome === "auth" || nome.startsWith("auth."))
    return null;
  if (nome === "index") return "/";
  return "/" + nome.replace(/\./g, "/").replace(/\$/g, ":");
}

describe("telas no mapa de uso", () => {
  it("usa o nome que a professora vê no menu do app", () => {
    expect(nomeTela("/")).toBe("Início");
    expect(nomeTela("/planejamento")).toBe("Planejar");
    expect(nomeTela("/relatorios")).toBe("Pareceres");
    expect(nomeTela("/inclusao/pei")).toBe("PEI / PDI");
    expect(nomeTela("/assistente")).toBe("Sofia (conversa)");
    expect(nomeTela("/v/:codigo")).toBe("Vídeo aberto por link");
  });

  it("tela ainda sem nome aparece com o endereço dela, para não sumir do mapa", () => {
    expect(nomeTela("/tela-nova")).toBe("/tela-nova");
  });

  it("endereço que não é tela vira 'Outra tela'", () => {
    expect(nomeTela("outra")).toBe("Outra tela");
    expect(nomeTela(null)).toBe("Outra tela");
    expect(nomeTela("")).toBe("Outra tela");
  });

  it("toda tela do app tem nome (ao criar uma tela, dê o nome dela em NOME_TELA)", () => {
    const pasta = fileURLToPath(new URL("../../routes", import.meta.url));
    const telas = readdirSync(pasta)
      .filter((a) => a.endsWith(".tsx"))
      .map(telaDoArquivo)
      .filter((t): t is string => t !== null);
    expect(telas.length).toBeGreaterThan(20);
    expect(telas.filter((t) => !(t in NOME_TELA))).toEqual([]);
  });
});

describe("ferramentas da Sofia e ações", () => {
  it("ferramenta aparece com o nome do que ela entrega", () => {
    expect(nomeFerramenta("atividade_plano")).toBe("Plano de aula completo");
    expect(nomeFerramenta("atividade_opcoes")).toBe("Plano de aula: ideias para escolher");
    expect(nomeFerramenta("parecer")).toBe("Parecer descritivo");
    expect(nomeFerramenta("chat_sofia")).toBe("Conversa com a Sofia");
  });

  it("ferramenta ainda sem nome aparece com o código, para não sumir", () => {
    expect(nomeFerramenta("ferramenta_nova")).toBe("ferramenta_nova");
  });

  it("ação aparece como frase", () => {
    expect(nomeAcao("turma_criada")).toBe("Criou uma turma");
    expect(nomeAcao("aluno_criado")).toBe("Cadastrou um aluno");
  });

  it("ação ainda sem frase vira o código sem os traços", () => {
    expect(nomeAcao("coisa_nova_feita")).toBe("Coisa nova feita");
  });
});

describe("caminhos e visitas de exemplo", () => {
  it("caminho vira os nomes das telas, na ordem", () => {
    expect(caminhoEmPalavras(["/", "/planejamento", "/agenda"])).toBe("Início → Planejar → Agenda");
  });

  it("cada passo de uma visita vira uma frase curta", () => {
    expect(passoEmPalavras({ t: "tela", n: "/planejamento" })).toBe("Abriu Planejar");
    expect(passoEmPalavras({ t: "ia", n: "atividade_plano" })).toBe(
      "Gerou: Plano de aula completo",
    );
    expect(passoEmPalavras({ t: "ia", n: "chat_sofia" })).toBe("Mandou mensagem para a Sofia");
    expect(passoEmPalavras({ t: "falha", n: "parecer" })).toBe(
      "Não conseguiu gerar: Parecer descritivo",
    );
    expect(passoEmPalavras({ t: "acao", n: "aluno_criado" })).toBe("Cadastrou um aluno");
  });

  it("passo de um tipo que o painel ainda não conhece mostra o código, sem quebrar", () => {
    expect(passoEmPalavras({ t: "novidade", n: "algo_novo" })).toBe("algo_novo");
  });

  it("há quantos dias, em palavras", () => {
    expect(haQuantosDias(0)).toBe("hoje");
    expect(haQuantosDias(1)).toBe("ontem");
    expect(haQuantosDias(12)).toBe("há 12 dias");
  });

  it("primeira tela depois do início: inclui quem não saiu do início", () => {
    expect(
      linhasDaPrimeiraTela(
        [
          { tela: "/planejamento", pessoas: 2 },
          { tela: "/inclusao", pessoas: 1 },
        ],
        { pessoas: 4, passaram_do_inicio: 3 },
      ),
    ).toEqual([
      { k: "Planejar", v: 2 },
      { k: "Inclusão", v: 1 },
      { k: "Não saíram do início", v: 1 },
    ]);
  });

  it("primeira tela: sem ninguém parado no início, a linha extra não aparece", () => {
    expect(
      linhasDaPrimeiraTela([{ tela: "/agenda", pessoas: 2 }], {
        pessoas: 2,
        passaram_do_inicio: 2,
      }),
    ).toEqual([{ k: "Agenda", v: 2 }]);
  });
});

describe("partes da tela, saídas e falhas", () => {
  it("parte da tela: a tela e o nome da aba ou do módulo", () => {
    expect(nomeParte("planejar.m1")).toBe("Planejar: Semana");
    expect(nomeParte("planejar.atv")).toBe("Planejar: Atividade para a turma");
    expect(nomeParte("inclusao.anam")).toBe("Inclusão: Anamnese");
    expect(nomeParte("alfabetizacao.leitura")).toBe("Alfabetização: Avaliar leitura");
    expect(nomeParte("agenda.semana")).toBe("Agenda: Semana");
  });

  it("parte ainda sem nome aparece com o código, para não sumir", () => {
    expect(nomeParte("planejar.aba_nova")).toBe("planejar.aba_nova");
    expect(nomeParte("outro")).toBe("Outra parte");
  });

  it("saída: o que a professora fez com o resultado", () => {
    expect(nomeSaida("impressao")).toBe("Imprimiu (ou salvou em PDF)");
    expect(nomeSaida("word")).toBe("Baixou em Word");
    expect(nomeSaida("copia")).toBe("Copiou o texto");
    expect(nomeSaida("pdf")).toBe("Abriu ou baixou em PDF");
    expect(nomeSaida("texto")).toBe("Baixou em texto simples");
    expect(nomeSaida("agenda")).toBe("Levou para a agenda do celular");
    expect(nomeSaida("formato_novo")).toBe("formato_novo");
    expect(nomeSaida("outro")).toBe("Outra saída");
  });

  it("documento que saiu do app", () => {
    expect(nomeDocumento("plano_de_aula")).toBe("Plano de aula");
    expect(nomeDocumento("caderno")).toBe("Caderno pronto (inteiro)");
    expect(nomeDocumento("planejamento_pedagogico")).toBe("Planejamento pedagógico");
    expect(nomeDocumento("documento_novo")).toBe("documento_novo");
    expect(nomeDocumento("outro")).toBe("Não identificado");
  });

  it("motivo da falha de um pedido à Sofia", () => {
    expect(nomeErroIA("incompleta")).toBe("A resposta veio incompleta");
    expect(nomeErroIA("sem_creditos")).toBe("Os créditos acabaram");
    expect(nomeErroIA("rede")).toBe("Sem internet");
    expect(nomeErroIA("outro")).toBe("Outro motivo");
  });

  it("todo motivo que o app anota tem frase (pedidos e conversa com a Sofia)", () => {
    const dosPedidos: TipoErroIA[] = [
      "rede",
      "sem_creditos",
      "creditos_indisponiveis",
      "muitos_pedidos",
      "incompleta",
      "vazia",
      "servidor",
    ];
    // Se o app ganhar um tipo de erro novo, esta lista deixa de compilar com ele.
    const tipoDe = (e: ErroIA): TipoErroIA => e.tipo;
    expect(dosPedidos).toContain(tipoDe(new ErroIA("x", "vazia")));
    const daConversa = [
      motivoDaFalhaDoChat(new SofiaTempoEsgotadoError(), true),
      ...[402, 429, 401, 504, 500].map((status) => motivoDaFalhaDoChat({ status }, true)),
      motivoDaFalhaDoChat(new Error("x"), false),
    ];
    for (const motivo of [...dosPedidos, ...daConversa]) {
      expect(nomeErroIA(motivo), motivo).not.toBe(motivo);
    }
    expect(nomeErroIA("tempo")).toBe("A Sofia demorou demais para responder");
    expect(nomeErroIA("sessao")).toBe("A pessoa precisava entrar de novo");
  });

  it("toda ferramenta que o app anota tem nome", () => {
    const pedidos: Array<[string, Record<string, unknown>]> = [
      ["gerar-atividade", { etapa: "opcoes" }],
      ["gerar-atividade", {}],
      ["gerar-parecer-inclusao", {}],
      ["gerar-pei", {}],
      ["preencher-modelo-pei", {}],
      ["gerar-roteiro-ei", {}],
      ["gerar-trilha", {}],
      ["gerar-plano-semanal-trilha", {}],
      ["analisar-progressao", {}],
      ["detectar-defasagem", {}],
      ["analisar-m6", {}],
      ["gerar-relatorio", {}],
      ["gerar-jogo", {}],
      ["avaliar-alfabetizacao", { modo: "leitura" }],
      ["avaliar-alfabetizacao", { modo: "texto" }],
      ["processar-calendario", {}],
      ["processar-curriculo", {}],
    ];
    for (const [fn, corpo] of pedidos) {
      const codigo = ferramentaDoPedido(fn, corpo);
      expect(nomeFerramenta(codigo), `${fn} (${codigo})`).not.toBe(codigo);
    }
    expect(nomeFerramenta("chat_sofia")).toBe("Conversa com a Sofia");
  });

  it("a lista de alunos da Inclusão é uma parte, separada das abas da ficha", () => {
    expect(nomeParte("inclusao.lista")).toBe("Inclusão: Lista de alunos");
  });

  it("as abas da ficha do aluno aparecem com o nome que a professora vê", () => {
    expect(nomeParte("inclusao.hoje")).toBe("Inclusão: Resumo");
    expect(nomeParte("inclusao.pei")).toBe("Inclusão: PEI");
    expect(nomeParte("inclusao.rel")).toBe("Inclusão: Relatório");
  });

  it("as listas de Pareceres têm nome", () => {
    expect(nomeParte("pareceres.all")).toBe("Pareceres: Todos");
    expect(nomeParte("pareceres.todo")).toBe("Pareceres: A fazer");
    expect(nomeParte("pareceres.draft")).toBe("Pareceres: Rascunho");
    expect(nomeParte("pareceres.review")).toBe("Pareceres: Para revisar");
    expect(nomeParte("pareceres.done")).toBe("Pareceres: Finalizados");
  });

  it("o cadastro inicial diz onde travou", () => {
    expect(nomeAcao("onboarding_concluido")).toBe("Terminou o cadastro inicial");
    expect(nomeAcao("onboarding_sem_nome")).toBe("Cadastro inicial: tentou seguir sem o nome");
    expect(nomeAcao("onboarding_sem_whatsapp")).toBe(
      "Cadastro inicial: tentou seguir sem um WhatsApp válido",
    );
    expect(nomeAcao("onboarding_nao_salvou")).toBe("Cadastro inicial: não conseguiu salvar");
  });

  it("esses passos também viram frase nas visitas de exemplo", () => {
    expect(passoEmPalavras({ t: "parte", n: "planejar.m1" })).toBe("Foi para Planejar: Semana");
    expect(passoEmPalavras({ t: "saida", n: "impressao" })).toBe("Imprimiu (ou salvou em PDF)");
    expect(passoEmPalavras({ t: "ajuste", n: "ajuste_novo" })).toBe("Ajustou: ajuste_novo");
  });
});

// As datas do mapa são do calendário de Brasília, seja qual for o relógio do
// computador de quem abre o painel.
describe("datas do mapa de uso, no dia de Brasília", () => {
  it("mostra o dia de Brasília, não o do horário mundial", () => {
    // 22h01 do dia 28 em Brasília já é dia 29 no horário mundial.
    expect(diaDeBrasilia("2026-12-29T01:01:00+00:00")).toBe("28/12/2026");
    expect(diaDeBrasilia("2026-11-24T03:02:59+00:00")).toBe("24/11/2026");
    expect(diaDeBrasilia("2026-06-15T13:00:00Z")).toBe("15/06/2026");
  });

  it("sem data, ou com data que não dá para ler, não mostra nada", () => {
    expect(diaDeBrasilia(null)).toBeNull();
    expect(diaDeBrasilia(undefined)).toBeNull();
    expect(diaDeBrasilia("")).toBeNull();
    expect(diaDeBrasilia("ontem")).toBeNull();
  });

  it("conta os dias pelo calendário de Brasília", () => {
    const agora = new Date("2026-12-29T10:27:00Z"); // 7h27 do dia 29 em Brasília
    expect(diasDesde("2026-12-29T09:00:00Z", agora)).toBe(0);
    expect(diasDesde("2026-12-29T01:01:00Z", agora)).toBe(1); // 22h01 do dia 28
    expect(diasDesde("2026-11-24T03:02:59Z", agora)).toBe(35);
  });

  it("um minuto antes e um depois da meia-noite de Brasília são dias diferentes", () => {
    expect(diasDesde("2026-12-29T02:59:00Z", new Date("2026-12-29T03:01:00Z"))).toBe(1);
    expect(diasDesde("2026-12-29T03:00:00Z", new Date("2026-12-29T03:01:00Z"))).toBe(0);
  });

  it("data no futuro ou ilegível conta como hoje, nunca negativo", () => {
    const agora = new Date("2026-12-29T10:27:00Z");
    expect(diasDesde("2026-12-31T10:00:00Z", agora)).toBe(0);
    expect(diasDesde("nada", agora)).toBe(0);
  });
});

// O painel manda esta lista ao banco: só endereço dela vira tela no mapa.
describe("lista das telas do app, mandada ao banco", () => {
  it("tem todas as telas com nome, e nenhuma repetida", () => {
    expect([...TELAS_DO_APP].sort()).toEqual(Object.keys(NOME_TELA).sort());
    expect(new Set(TELAS_DO_APP).size).toBe(TELAS_DO_APP.length);
    expect(TELAS_DO_APP).toContain("/");
    expect(TELAS_DO_APP).toContain("/v/:codigo");
  });

  it("não tem tela de entrada nem do painel de administração", () => {
    for (const tela of TELAS_DO_APP) {
      expect(tela).not.toMatch(/^\/(admin|auth|reset-password)(\/|$)/);
    }
  });

  it("só tem endereço no formato que o banco aceita", () => {
    for (const tela of TELAS_DO_APP) {
      expect(
        tela === "/" || tela === "/v/:codigo" || /^\/[a-z0-9-]+(\/[a-z0-9-]+){0,2}$/.test(tela),
      ).toBe(true);
    }
  });
});

// As telas de entrada não contam como tela do mapa, mas aparecem com nome no
// quadro de erros.
describe("telas de entrada", () => {
  it("têm nome", () => {
    expect(nomeTela("/auth")).toBe("Entrar ou criar conta");
    expect(nomeTela("/auth/callback")).toBe("Entrada pelo Google");
    expect(nomeTela("/reset-password")).toBe("Trocar a senha");
  });

  it("não entram na lista de telas mandada ao banco", () => {
    expect(TELAS_DO_APP).not.toContain("/auth");
    expect(TELAS_DO_APP).not.toContain("/reset-password");
  });
});

describe("botões com nome", () => {
  it("atalho do menu e da tela inicial levam o nome da tela", () => {
    expect(nomeAlvo("menu.planejamento")).toBe("Menu: Planejar");
    expect(nomeAlvo("menu.inclusao.pei")).toBe("Menu: PEI / PDI");
    expect(nomeAlvo("menu.inicio")).toBe("Menu: Início");
    expect(nomeAlvo("inicio.relatorios")).toBe("Início: atalho para Pareceres");
  });

  it("os outros botões têm frase própria", () => {
    expect(nomeAlvo("planos.assinar.anual")).toBe("Assinar o plano anual");
    expect(nomeAlvo("planos.assinar.mensal")).toBe("Assinar o plano mensal");
    expect(nomeAlvo("ditado")).toBe("Ditar em vez de digitar");
    expect(nomeAlvo("menu.sofia")).toBe("Menu: abrir a Sofia");
  });

  it("sem nome, mostra o código; sem código, 'Outro botão'", () => {
    expect(nomeAlvo("botao_novo")).toBe("botao_novo");
    expect(nomeAlvo("menu.tela_que_nao_existe")).toBe("menu.tela_que_nao_existe");
    expect(nomeAlvo(null)).toBe("Outro botão");
  });
});

describe("ajustes", () => {
  it("cada ajuste tem a frase dele", () => {
    expect(nomeAjuste("plano.outras_opcoes")).toBe("Plano de aula: pediu outras opções");
    expect(nomeAjuste("plano.edicao")).toBe("Plano de aula: mudou o texto à mão");
    expect(nomeAjuste("parecer.salvar_edicao")).toBe("Parecer: salvou mudanças no texto");
    expect(nomeAjuste("semana.regenerar")).toBe("Planejamento da semana: gerou de novo");
  });

  it("sem frase, mostra o código; sem código, 'Outro ajuste'", () => {
    expect(nomeAjuste("ajuste_novo")).toBe("ajuste_novo");
    expect(nomeAjuste(undefined)).toBe("Outro ajuste");
  });

  it("numa visita de exemplo, o ajuste aparece com a frase", () => {
    expect(passoEmPalavras({ t: "ajuste", n: "plano.variacao" })).toBe(
      "Ajustou: Plano de aula: usou uma variação sugerida",
    );
  });
});

describe("ações novas", () => {
  it("guardar na Minha Biblioteca tem frase", () => {
    expect(nomeAcao("biblioteca_guardado")).toBe("Guardou algo na Minha Biblioteca");
  });

  it("levar um documento do app não é só PDF e Word", () => {
    expect(nomeAcao("documento_exportado")).toBe("Imprimiu, baixou ou copiou um documento");
  });
});
