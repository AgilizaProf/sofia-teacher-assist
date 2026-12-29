import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  comContagem,
  desdeAContagem,
  lerInicio,
  mudouAContagem,
  naContagem,
  notaContagem,
} from "./contagem";

// O banco destes testes é de mentira: responde o que o teste mandar. O que
// interessa aqui é quando o painel pergunta de novo, não o que o banco calcula.
const banco = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: banco.rpc } }));

// A virada para 1º de janeiro de 2027, à meia-noite de Brasília.
const VIRADA = "2027-01-01T03:00:00.000Z";
const COM = { inicio: VIRADA, ok: true };
const SEM = { inicio: null, ok: true };
const NAO_LIDO = { inicio: null, ok: false };

describe("início da contagem que chega do banco", () => {
  it("uma data é o início em vigor", () => {
    expect(lerInicio("2027-01-01T03:00:00+00:00")).toEqual(COM);
    expect(lerInicio("2027-01-01T00:00:00-03:00")).toEqual(COM);
  });

  it("vazio quer dizer que não há início em vigor: o painel conta desde o primeiro registro", () => {
    expect(lerInicio(null)).toEqual(SEM);
  });

  it("resposta que não é data nem vazio não vale como início, e fica anotado que não deu para ler", () => {
    for (const resposta of [undefined, "", "ontem", "-infinity", [], {}, 0, true]) {
      expect(lerInicio(resposta)).toEqual(NAO_LIDO);
    }
  });
});

describe("de quando em diante uma conta do painel vale", () => {
  it("sem início em vigor, vale o começo que a tela pediu", () => {
    expect(desdeAContagem("2026-12-01T00:00:00.000Z", SEM)).toBe("2026-12-01T00:00:00.000Z");
    expect(desdeAContagem(null, SEM)).toBeNull();
    expect(desdeAContagem(undefined, NAO_LIDO)).toBeNull();
  });

  it("com início em vigor, o período não passa para antes dele", () => {
    // "Últimos 7 dias" pedido em 2 de janeiro: o começo cairia em dezembro.
    expect(desdeAContagem("2026-12-26T12:00:00.000Z", COM)).toBe(VIRADA);
    // Sem período pedido (desde sempre), vale o início.
    expect(desdeAContagem(null, COM)).toBe(VIRADA);
  });

  it("período que começa depois do início continua valendo", () => {
    expect(desdeAContagem("2027-02-01T00:00:00.000Z", COM)).toBe("2027-02-01T00:00:00.000Z");
    expect(desdeAContagem(new Date("2027-02-01T00:00:00Z"), COM)).toBe("2027-02-01T00:00:00.000Z");
  });

  it("começo que não dá para ler como data não derruba a conta", () => {
    expect(desdeAContagem("não é data", COM)).toBe(VIRADA);
    expect(desdeAContagem("não é data", SEM)).toBeNull();
  });
});

describe("consulta do painel a partir do início da contagem", () => {
  const consulta = () => {
    const filtros: [string, string][] = [];
    const q = {
      filtros,
      gte(coluna: string, valor: string) {
        filtros.push([coluna, valor]);
        return q;
      },
    };
    return q;
  };

  it("com início em vigor, só entra o que veio do início em diante", () => {
    const q = consulta();
    expect(naContagem(q, COM)).toBe(q);
    expect(q.filtros).toEqual([["created_at", VIRADA]]);
  });

  it("junto com o período da tela, vale o que começar depois", () => {
    const antes = consulta();
    naContagem(antes, COM, "2026-12-26T12:00:00.000Z");
    expect(antes.filtros).toEqual([["created_at", VIRADA]]);
    const depois = consulta();
    naContagem(depois, COM, "2027-02-01T00:00:00.000Z");
    expect(depois.filtros).toEqual([["created_at", "2027-02-01T00:00:00.000Z"]]);
  });

  it("sem início em vigor, fica só o período da tela", () => {
    const q = consulta();
    naContagem(q, SEM, "2026-12-26T12:00:00.000Z");
    expect(q.filtros).toEqual([["created_at", "2026-12-26T12:00:00.000Z"]]);
  });

  it("sem início e sem período, não mexe na consulta", () => {
    const q = consulta();
    expect(naContagem(q, SEM)).toBe(q);
    expect(q.filtros).toEqual([]);
  });

  it("vale para outra coluna de data", () => {
    const q = consulta();
    naContagem(q, COM, null, "criado_em");
    expect(q.filtros).toEqual([["criado_em", VIRADA]]);
  });
});

describe("aviso curto no topo das telas", () => {
  it("diz desde quando o painel está contando, no dia de Brasília", () => {
    expect(notaContagem(COM)).toBe("contando desde 01/01/2027");
    // 23h de 31 de dezembro em Brasília já é dia 1º no horário mundial.
    expect(notaContagem({ inicio: "2027-01-01T02:00:00.000Z", ok: true })).toBe(
      "contando desde 31/12/2026",
    );
  });

  // Na Visão geral e em Usuários há números que não são contagem (pessoas
  // cadastradas, planos): lá a frase diz que é o uso que conta do início.
  it("nas telas que também mostram contas e planos, diz que é o uso que conta do início", () => {
    expect(notaContagem(COM, "uso")).toBe("uso contado desde 01/01/2027");
    expect(comContagem("3 cadastrados", COM, "uso")).toBe(
      "3 cadastrados · uso contado desde 01/01/2027",
    );
  });

  it("não diz nada sem início em vigor nem enquanto carrega", () => {
    expect(notaContagem(SEM)).toBe("");
    expect(notaContagem(null)).toBe("");
    expect(notaContagem(SEM, "uso")).toBe("");
    expect(comContagem("3 cadastrados", null, "uso")).toBe("3 cadastrados");
  });

  it("avisa quando o início não pôde ser lido e os números podem incluir o que veio antes", () => {
    expect(notaContagem(NAO_LIDO)).toBe(
      "período anterior incluído (início da contagem indisponível)",
    );
  });

  it("entra depois do subtítulo da tela, quando há o que dizer", () => {
    expect(comContagem("Últimos 30 dias", COM)).toBe("Últimos 30 dias · contando desde 01/01/2027");
    expect(comContagem("Últimos 30 dias", SEM)).toBe("Últimos 30 dias");
    expect(comContagem("Últimos 30 dias", null)).toBe("Últimos 30 dias");
  });
});

// O painel pode ficar aberto na hora em que um início chega (a virada do ano).
// A resposta do banco vale por alguns minutos: depois disso a tela seguinte
// pergunta de novo, e a tela que ficou aberta se atualiza sozinha.
describe("painel que fica aberto enquanto um início chega", () => {
  const responde = (data: unknown) => banco.rpc.mockResolvedValueOnce({ data, error: null });
  const falha = () =>
    banco.rpc.mockResolvedValueOnce({ data: null, error: { message: "fora do ar" } });
  let carregarContagem: typeof import("./contagem").carregarContagem;

  beforeEach(async () => {
    vi.resetModules(); // cada teste começa com o painel recém-aberto
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T23:50:00-03:00"));
    banco.rpc.mockReset();
    ({ carregarContagem } = await import("./contagem"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a tela aberta logo em seguida aproveita a resposta, sem perguntar de novo ao banco", async () => {
    responde(null);
    expect(await carregarContagem()).toEqual(SEM);
    vi.setSystemTime(new Date("2026-12-31T23:51:00-03:00"));
    expect(await carregarContagem()).toEqual(SEM);
    expect(banco.rpc).toHaveBeenCalledTimes(1);
  });

  it("minutos depois pergunta de novo: passada a virada, a tela seguinte já conta do início", async () => {
    responde(null);
    expect(await carregarContagem()).toEqual(SEM);
    vi.setSystemTime(new Date("2027-01-01T00:01:00-03:00"));
    responde("2027-01-01T03:00:00+00:00");
    expect(await carregarContagem()).toEqual(COM);
    expect(banco.rpc).toHaveBeenCalledTimes(2);
  });

  it("se a primeira leitura falha, a tela seguinte tenta de novo na hora", async () => {
    falha();
    expect(await carregarContagem()).toEqual(NAO_LIDO);
    banco.rpc.mockRejectedValueOnce(new Error("sem rede"));
    expect(await carregarContagem()).toEqual(NAO_LIDO);
    responde("2027-01-01T03:00:00+00:00");
    expect(await carregarContagem()).toEqual(COM);
    expect(banco.rpc).toHaveBeenCalledTimes(3);
  });

  it("leitura nova que falha não derruba a conta: vale a última que deu certo, até a tela seguinte", async () => {
    responde("2027-01-01T03:00:00+00:00");
    expect(await carregarContagem()).toEqual(COM);
    vi.setSystemTime(new Date("2027-01-01T00:30:00-03:00"));
    falha();
    expect(await carregarContagem()).toEqual(COM);
    // A tela seguinte pergunta de novo na hora; o início tinha sido tirado.
    responde(null);
    expect(await carregarContagem()).toEqual(SEM);
    expect(banco.rpc).toHaveBeenCalledTimes(3);
  });
});

describe("tela aberta: quando ela precisa se atualizar sozinha", () => {
  it("quando o início em vigor muda depois que a tela abriu", () => {
    expect(mudouAContagem(SEM, COM)).toBe(true); // chegou um início
    expect(mudouAContagem(COM, SEM)).toBe(true); // o início foi tirado: o histórico volta
    expect(mudouAContagem(COM, { inicio: "2027-07-01T03:00:00.000Z", ok: true })).toBe(true);
  });

  it("não quando o início continua o mesmo", () => {
    expect(mudouAContagem(SEM, { ...SEM })).toBe(false);
    expect(mudouAContagem(COM, { ...COM })).toBe(false);
  });

  it("nem quando uma das leituras falhou, ou a tela ainda está carregando", () => {
    expect(mudouAContagem(NAO_LIDO, COM)).toBe(false);
    expect(mudouAContagem(COM, NAO_LIDO)).toBe(false);
    expect(mudouAContagem(null, COM)).toBe(false);
  });
});

// As contas do painel saem de três lugares: das telas que leem o registro de
// uso direto, do servidor (indicações) e das funções do banco. Em todos, a
// leitura tem de respeitar o início da contagem. Estes testes acusam a leitura
// nova que esquecer disso.
describe("toda conta do painel respeita o início da contagem", () => {
  const telasDoPainel = readdirSync("src/routes")
    .filter((nome) => /^admin\..*\.tsx$/.test(nome))
    .map((nome) => join("src/routes", nome));
  const vezes = (texto: string, padrao: RegExp) => (texto.match(padrao) ?? []).length;

  it("as telas leem o registro de uso sempre do início em diante", () => {
    let leituras = 0;
    const foraDaContagem: string[] = [];
    for (const tela of telasDoPainel) {
      const fonte = readFileSync(tela, "utf8");
      const todas = vezes(fonte, /\.from\("activity_events"\)/g);
      const naRegra = vezes(
        fonte,
        /naContagem\(\s*(?:semInternasEventos\(\s*)?supabase\s*\.from\("activity_events"\)/g,
      );
      leituras += todas;
      if (todas !== naRegra) foraDaContagem.push(`${tela}: ${todas - naRegra}`);
    }
    // Visão geral (3), Usuários (2), O que acontece agora, Caminho do usuário e Quem volta.
    expect(leituras).toBeGreaterThanOrEqual(8);
    expect(foraDaContagem).toEqual([]);
  });

  it("as telas não leem direto as visitas nem a página de vendas: essas contas são do banco", () => {
    const diretas = telasDoPainel.filter((tela) =>
      /\.from\("(page_visits|landing_eventos)"\)/.test(readFileSync(tela, "utf8")),
    );
    expect(diretas).toEqual([]);
  });

  it("os links de indicação são contados do início em diante", () => {
    const fonte = readFileSync("src/lib/admin/indicacoes.functions.ts", "utf8");
    expect(vezes(fonte, /\.from\("referral_events"\)/g)).toBe(1);
    expect(vezes(fonte, /naContagem\(\s*supabaseAdmin\s*\.from\("referral_events"\)/g)).toBe(1);
  });

  it("as funções do painel no banco contam do início em diante, na versão mais nova de cada uma", () => {
    const pasta = "supabase/migrations";
    const migracoes = readdirSync(pasta)
      .filter((nome) => nome.endsWith(".sql"))
      .sort();
    for (const funcao of ["landing_painel", "admin_conversao", "admin_mapa_de_uso"]) {
      const cabecalho = `create or replace function public.${funcao}(`;
      const ultima = migracoes
        .filter((nome) => readFileSync(join(pasta, nome), "utf8").includes(cabecalho))
        .pop();
      expect(ultima, `nenhuma migração define ${funcao}`).toBeTruthy();
      const texto = readFileSync(join(pasta, ultima as string), "utf8");
      const comeco = texto.lastIndexOf(cabecalho);
      const corpo = texto.slice(comeco, texto.indexOf("\n$$;", comeco));
      expect(corpo.length, `${funcao} em ${ultima}`).toBeGreaterThan(500);
      expect(corpo, `${funcao} em ${ultima} não usa o início da contagem`).toContain(
        "public.inicio_da_contagem()",
      );
    }
  });
});
