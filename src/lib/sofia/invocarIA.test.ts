import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it, expect, vi } from "vitest";
import {
  invocarIA,
  aoTerminarPedido,
  ferramentaDoPedido,
  type ResultadoDoPedido,
  erroDeInvoke,
  mensagemAmigavel,
  ErroIA,
  temConteudo,
  MSG_INCOMPLETA,
  MSG_VAZIA,
  MSG_SEM_CONEXAO,
  MSG_SEM_CREDITOS,
  MSG_MUITOS_PEDIDOS,
  MSG_CREDITOS_INDISPONIVEIS,
  MSG_PADRAO,
  MSG_INSTAVEL,
  type ClienteFunctions,
} from "./invocarIA";

function cliente(res: { data?: unknown; error?: unknown } | (() => never)): ClienteFunctions {
  return {
    functions: {
      invoke: async () => {
        if (typeof res === "function") return res();
        return { data: res.data ?? null, error: res.error ?? null };
      },
    },
  };
}

// Simula o FunctionsHttpError do supabase-js: mensagem genérica em inglês e
// o Response verdadeiro em `context`.
function httpError(status: number, corpo: unknown) {
  const e = new Error("Edge Function returned a non-2xx status code") as Error & {
    context: Response;
  };
  e.name = "FunctionsHttpError";
  e.context = new Response(typeof corpo === "string" ? corpo : JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
  return e;
}

async function falha(p: Promise<unknown>): Promise<ErroIA> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ErroIA);
    return e as ErroIA;
  }
  throw new Error("esperava erro");
}

describe("invocarIA", () => {
  it("devolve os dados quando a resposta é válida", async () => {
    const d = await invocarIA<{ parecer: { texto: string } }>("gerar-parecer-inclusao", {
      client: cliente({ data: { parecer: { texto: "Ana avançou." } } }),
      validar: (x) => !!x.parecer?.texto,
    });
    expect(d.parecer.texto).toBe("Ana avançou.");
  });

  it("HTTP 200 com ok:false vira erro com a mensagem do servidor", async () => {
    const e = await falha(
      invocarIA("gerar-pei", {
        client: cliente({
          data: {
            ok: false,
            error: "Estou com muitas conversas agora. Tente em instantes.",
            upstreamStatus: 429,
          },
        }),
      }),
    );
    expect(e.message).toBe("Estou com muitas conversas agora. Tente em instantes.");
    expect(e.tipo).toBe("muitos_pedidos");
  });

  it("HTTP 200 com { error } técnico não mostra texto técnico", async () => {
    const e = await falha(
      invocarIA("gerar-pei", {
        client: cliente({ data: { error: "TypeError: Cannot read properties of undefined" } }),
      }),
    );
    expect(e.message).toBe(MSG_PADRAO);
  });

  it("lê o corpo do Response em FunctionsHttpError (402)", async () => {
    const e = await falha(
      invocarIA("gerar-atividade", {
        client: cliente({
          error: httpError(402, {
            error: "Créditos da IA esgotados. Adicione créditos em Settings → Workspace → Usage.",
          }),
        }),
      }),
    );
    expect(e.message).toBe(MSG_SEM_CREDITOS);
    expect(e.message).not.toMatch(/non-2xx|Settings/);
    expect(e.tipo).toBe("sem_creditos");
  });

  it("lê a mensagem amigável do corpo em 422", async () => {
    const e = await falha(
      invocarIA("processar-calendario", {
        client: cliente({
          error: httpError(422, {
            error: "Nenhum evento encontrado. Verifique se o PDF é um calendário escolar.",
          }),
        }),
      }),
    );
    expect(e.message).toBe("Nenhum evento encontrado. Verifique se o PDF é um calendário escolar.");
  });

  it("429 sem corpo legível usa a mensagem de muitos pedidos", async () => {
    const e = await falha(
      invocarIA("gerar-trilha", { client: cliente({ error: httpError(429, "") }) }),
    );
    expect(e.message).toBe(MSG_MUITOS_PEDIDOS);
  });

  it("prefere `message` quando `error` é um código", async () => {
    const e = await falha(
      invocarIA("gerar-parecer-inclusao", {
        client: cliente({
          error: httpError(400, {
            ok: false,
            error: "formato_obrigatorio",
            message: "Selecione o formato do relatório antes de gerar.",
          }),
        }),
      }),
    );
    expect(e.message).toBe("Selecione o formato do relatório antes de gerar.");
  });

  it("falha ao conferir créditos tem mensagem própria (não é 'sem créditos')", async () => {
    const e = await falha(
      invocarIA("gerar-pei", {
        client: cliente({
          data: { ok: false, creditCheckFailed: true, error: "x", upstreamStatus: 503 },
        }),
      }),
    );
    expect(e.message).toBe(MSG_CREDITOS_INDISPONIVEIS);
    expect(e.tipo).toBe("creditos_indisponiveis");
  });

  it("bloqueio por créditos usa mensagem do servidor quando é amigável", async () => {
    const e = await falha(
      invocarIA("gerar-pei", {
        client: cliente({
          data: {
            ok: false,
            blocked: true,
            error: "Créditos insuficientes para esta ação (precisa de 20, você tem 3).",
          },
        }),
      }),
    );
    expect(e.tipo).toBe("sem_creditos");
    expect(e.message).toMatch(/precisa de 20/);
  });

  it("erro de rede sem internet vira mensagem de conexão", async () => {
    const err = new Error("Failed to fetch");
    err.name = "FunctionsFetchError";
    vi.stubGlobal("navigator", { onLine: false });
    const e = await falha(invocarIA("gerar-pei", { client: cliente({ error: err }) }));
    vi.unstubAllGlobals();
    expect(e.message).toBe(MSG_SEM_CONEXAO);
  });

  it("falha de rede com internet ligada culpa o servidor, não a professora", async () => {
    const err = new Error("Failed to fetch");
    err.name = "FunctionsFetchError";
    const e = await falha(invocarIA("gerar-pei", { client: cliente({ error: err }) }));
    expect(e.message).toBe(MSG_INSTAVEL);
  });

  it("exceção lançada pelo invoke também é tratada", async () => {
    const e = await falha(
      invocarIA("gerar-pei", {
        client: cliente(() => {
          throw new TypeError("fetch failed");
        }),
      }),
    );
    expect(e.message).toBe(MSG_INSTAVEL);
  });

  it("resposta vazia (null, {}, '') é erro", async () => {
    for (const data of [null, {}, ""]) {
      const e = await falha(invocarIA("gerar-pei", { client: cliente({ data }) }));
      expect(e.message).toBe(MSG_VAZIA);
    }
  });

  it("resposta truncada avisa em vez de devolver", async () => {
    const e1 = await falha(
      invocarIA("gerar-pei", { client: cliente({ data: { pei: { a: 1 }, truncated: true } }) }),
    );
    expect(e1.message).toBe(MSG_INCOMPLETA);
    const e2 = await falha(
      invocarIA("gerar-trilha", {
        client: cliente({ data: { trilha: { _truncated: true, _raw: "{" } } }),
      }),
    );
    expect(e2.tipo).toBe("incompleta");
  });

  it("aceitarIncompleta deixa passar", async () => {
    const d = await invocarIA<{ truncated: boolean }>("x", {
      client: cliente({ data: { a: 1, truncated: true } }),
      aceitarIncompleta: true,
    });
    expect(d.truncated).toBe(true);
  });

  it("validar=false bloqueia conteúdo vazio (ex.: PEI {})", async () => {
    const e = await falha(
      invocarIA<{ pei: Record<string, unknown> }>("gerar-pei", {
        client: cliente({ data: { pei: {}, model: "m" } }),
        validar: (d) => temConteudo(d.pei),
      }),
    );
    expect(e.message).toBe(MSG_VAZIA);
  });

  it("validar pode devolver mensagem própria", async () => {
    const e = await falha(
      invocarIA<{ trilha: { semanas?: unknown[] } }>("gerar-trilha", {
        client: cliente({ data: { trilha: { semanas: [] } } }),
        validar: (d) =>
          d.trilha.semanas?.length ? true : "A trilha veio sem semanas. Gere de novo.",
      }),
    );
    expect(e.message).toBe("A trilha veio sem semanas. Gere de novo.");
  });
});

describe("erroDeInvoke / mensagemAmigavel", () => {
  it("contexto antigo (objeto com error) ainda funciona", async () => {
    const e = await erroDeInvoke({
      message: "Edge Function returned a non-2xx status code",
      context: { error: "Documento não reconhecido como calendário escolar." },
    });
    expect(e.message).toBe("Documento não reconhecido como calendário escolar.");
  });

  it("mensagemAmigavel esconde texto técnico", () => {
    expect(mensagemAmigavel(new Error("Edge Function returned a non-2xx status code"))).toBe(
      MSG_PADRAO,
    );
    expect(mensagemAmigavel(new Error("Failed to fetch"))).toBe(MSG_SEM_CONEXAO);
    expect(mensagemAmigavel(new Error("Escolha uma turma."))).toBe("Escolha uma turma.");
  });
});

describe("temConteudo", () => {
  it("ignora campos internos e vazios", () => {
    expect(temConteudo({})).toBe(false);
    expect(temConteudo({ _raw: "x", a: "", b: [] })).toBe(false);
    expect(temConteudo({ a: { b: "texto" } })).toBe(true);
  });
});

describe("mensagemAmigavel (inglês do banco)", () => {
  it("não mostra erro do Postgres em inglês", () => {
    expect(
      mensagemAmigavel(new Error('new row violates row-level security policy for table "x"')),
    ).toBe(MSG_PADRAO);
    expect(mensagemAmigavel(new Error("permission denied for table trilhas"))).toBe(MSG_PADRAO);
  });
});

// O registro de uso (Admin > Uso e IA > Mapa de uso) conta o que cada pedido deu.
describe("resultado de cada pedido, para o registro de uso", () => {
  function ouvir() {
    const visto: ResultadoDoPedido[] = [];
    const desligar = aoTerminarPedido((r) => visto.push(r));
    return { visto, desligar };
  }

  it("avisa quando deu certo, com o nome da ferramenta e o tempo que levou", async () => {
    const { visto, desligar } = ouvir();
    await invocarIA("gerar-trilha", { client: cliente({ data: { trilha: { semanas: [1] } } }) });
    desligar();
    expect(visto).toHaveLength(1);
    expect(visto[0].ferramenta).toBe("trilha_geracao");
    expect(visto[0].ok).toBe(true);
    expect(visto[0].erro).toBeUndefined();
    expect(Number.isFinite(visto[0].ms) && visto[0].ms >= 0).toBe(true);
  });

  it("avisa quando não deu certo, com o motivo", async () => {
    const casos: Array<[string, Parameters<typeof cliente>[0], string, object?]> = [
      [
        "sem créditos (402)",
        { error: httpError(402, { error: "Créditos insuficientes." }) },
        "sem_creditos",
      ],
      ["sem créditos (bloqueado)", { data: { ok: false, blocked: true } }, "sem_creditos"],
      [
        "créditos sem conferir",
        { data: { ok: false, creditCheckFailed: true } },
        "creditos_indisponiveis",
      ],
      ["muitos pedidos", { data: { ok: false, upstreamStatus: 429 } }, "muitos_pedidos"],
      ["servidor", { error: httpError(500, { error: "boom" }) }, "servidor"],
      ["resposta vazia", { data: {} }, "vazia"],
      ["resposta cortada", { data: { plano: { titulo: "x", _truncated: true } } }, "incompleta"],
      ["conteúdo que não serve", { data: { plano: {} } }, "vazia", { validar: () => false }],
      [
        "função fora do ar",
        () => {
          const e = new Error("Failed to fetch");
          e.name = "FunctionsFetchError";
          throw e;
        },
        "servidor",
      ],
    ];
    for (const [nome, resposta, motivo, extra] of casos) {
      const { visto, desligar } = ouvir();
      await falha(invocarIA("gerar-pei", { client: cliente(resposta), ...extra }));
      desligar();
      expect(visto, nome).toHaveLength(1);
      expect(visto[0], nome).toMatchObject({ ferramenta: "pei", ok: false, erro: motivo });
    }
  });

  it("o aviso não leva nada do pedido nem da resposta", async () => {
    const { visto, desligar } = ouvir();
    await invocarIA("gerar-atividade", {
      client: cliente({ data: { plano: { titulo: "Texto Solto" } } }),
      body: { etapa: "opcoes", tema: "Texto Solto", turma: "Texto Solto" },
    });
    desligar();
    expect(Object.keys(visto[0]).sort()).toEqual(["ferramenta", "ms", "ok"]);
    expect(JSON.stringify(visto[0])).not.toContain("Texto Solto");
  });

  it("depois de desligado, não avisa mais", async () => {
    const { visto, desligar } = ouvir();
    desligar();
    await invocarIA("gerar-trilha", { client: cliente({ data: { trilha: { semanas: [1] } } }) });
    expect(visto).toHaveLength(0);
  });

  it("falha que não diz o motivo também conta como falha", async () => {
    const { visto, desligar } = ouvir();
    await expect(
      invocarIA("gerar-trilha", {
        client: cliente({ data: { trilha: { semanas: [1] } } }),
        validar: () => {
          throw undefined;
        },
      }),
    ).rejects.toBeUndefined();
    desligar();
    expect(visto).toHaveLength(1);
    expect(visto[0].ok).toBe(false);
    expect(visto[0].erro).toBe("servidor");
  });

  it("um problema em quem ouve não derruba o pedido", async () => {
    const desligar = aoTerminarPedido(() => {
      throw new Error("registro fora do ar");
    });
    const d = await invocarIA<{ trilha: unknown }>("gerar-trilha", {
      client: cliente({ data: { trilha: { semanas: [1] } } }),
    });
    desligar();
    expect(d.trilha).toEqual({ semanas: [1] });
  });
});

describe("ferramentaDoPedido: o mesmo nome que o servidor anota", () => {
  // [função, corpo do pedido, nome anotado]
  const PEDIDOS: Array<[string, Record<string, unknown>, string]> = [
    ["gerar-atividade", { etapa: "opcoes" }, "atividade_opcoes"],
    ["gerar-atividade", {}, "atividade_plano"],
    ["gerar-atividade", { modo: "pcd" }, "atividade_plano"],
    ["gerar-parecer-inclusao", {}, "parecer"],
    ["gerar-pei", {}, "pei"],
    ["preencher-modelo-pei", {}, "pei"],
    ["gerar-roteiro-ei", {}, "roteiro_ei"],
    ["gerar-trilha", {}, "trilha_geracao"],
    ["gerar-plano-semanal-trilha", {}, "trilha_semana"],
    ["analisar-progressao", {}, "trilha_progressao"],
    ["detectar-defasagem", {}, "trilha_defasagem"],
    ["analisar-m6", {}, "diario_analise"],
    ["gerar-relatorio", {}, "relatorio_bimestral"],
    ["gerar-jogo", {}, "jogo_conteudo"],
    ["avaliar-alfabetizacao", { modo: "leitura" }, "leitura_fluencia"],
    ["avaliar-alfabetizacao", { modo: "texto" }, "correcao_texto"],
    ["processar-calendario", {}, "processar-calendario"],
    ["processar-curriculo", {}, "processar-curriculo"],
  ];

  it("dá o nome da ferramenta pelo que foi pedido", () => {
    for (const [fn, corpo, nome] of PEDIDOS) {
      expect(ferramentaDoPedido(fn, corpo), `${fn} ${JSON.stringify(corpo)}`).toBe(nome);
    }
  });

  it("função sem nome próprio entra com o nome dela; o que não é nome de função vira 'outro'", () => {
    expect(ferramentaDoPedido("funcao-nova", { qualquer: 1 })).toBe("funcao-nova");
    expect(ferramentaDoPedido("Texto Solto", {})).toBe("outro");
    expect(ferramentaDoPedido("gerar-atividade", null)).toBe("atividade_plano");
    expect(ferramentaDoPedido("gerar-atividade", "texto")).toBe("atividade_plano");
  });

  it("cada nome é o que a função do servidor anota (se o servidor mudar, mude aqui)", () => {
    const pasta = fileURLToPath(new URL("../../../supabase/functions", import.meta.url));
    for (const [fn, , nome] of PEDIDOS) {
      const arquivo = `${pasta}/${fn}/index.ts`;
      expect(existsSync(arquivo), `${fn}: a função existe no servidor`).toBe(true);
      expect(readFileSync(arquivo, "utf8"), `${fn} anota "${nome}"`).toContain(`"${nome}"`);
    }
  });
});
