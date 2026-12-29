import { describe, expect, it } from "vitest";
import {
  comNota,
  envolveInterna,
  EVENTOS_SO_DO_MAPA,
  FILTRO_SEM_DETALHES_DO_MAPA,
  filtroSemInternas,
  filtrosEventosSemInternas,
  notaInternas,
  pessoasDe,
  semInternas,
  semInternasEventos,
} from "./contasInternas";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("filtro que tira as contas internas de uma consulta", () => {
  it("sem contas internas, não há filtro", () => {
    expect(filtroSemInternas([])).toBeNull();
  });
  it("tira as contas internas e mantém as linhas sem conta", () => {
    expect(filtroSemInternas([A, B])).toBe(`user_id.is.null,user_id.not.in.(${A},${B})`);
  });
  it("vale para outra coluna de conta", () => {
    expect(filtroSemInternas([A], "referrer_user_id")).toBe(
      `referrer_user_id.is.null,referrer_user_id.not.in.(${A})`,
    );
  });
  it("ignora o que não for código de conta, para não quebrar a consulta", () => {
    expect(filtroSemInternas(["", "x),user_id.is.null", A])).toBe(
      `user_id.is.null,user_id.not.in.(${A})`,
    );
    expect(filtroSemInternas(["não é código"])).toBeNull();
  });
});

describe("consulta sem as contas internas", () => {
  const consulta = () => {
    const filtros: string[] = [];
    const q = {
      filtros,
      or(f: string) {
        filtros.push(f);
        return q;
      },
    };
    return q;
  };
  it("aplica o filtro quando há contas internas", () => {
    const q = consulta();
    expect(semInternas(q, [A])).toBe(q);
    expect(q.filtros).toEqual([`user_id.is.null,user_id.not.in.(${A})`]);
  });
  it("não mexe na consulta quando não há contas internas", () => {
    const q = consulta();
    expect(semInternas(q, [])).toBe(q);
    expect(q.filtros).toEqual([]);
  });
});

describe("registro de uso (activity_events) sem as contas internas", () => {
  it("sem contas internas, não há filtro", () => {
    expect(filtrosEventosSemInternas([])).toEqual([]);
    expect(filtrosEventosSemInternas(["não é código"])).toEqual([]);
  });
  it("tira os eventos da conta, as saídas dela e as saídas sem ninguém anotado", () => {
    expect(filtrosEventosSemInternas([A, B])).toEqual([
      // eventos gravados com a conta
      `user_id.is.null,user_id.not.in.(${A},${B})`,
      // a saída do app é gravada sem conta; quem saiu fica anotado em metadata.user_id
      `metadata->>user_id.is.null,metadata->>user_id.not.in.(${A},${B})`,
      // saída sem ninguém anotado: pode ser de uma conta interna, então não conta
      "event_type.neq.auth_logout,user_id.not.is.null,metadata->>user_id.not.is.null",
    ]);
  });
  it("aplica os filtros na consulta, um por vez (o banco exige todos)", () => {
    const filtros: string[] = [];
    const q = {
      or(f: string) {
        filtros.push(f);
        return q;
      },
    };
    expect(semInternasEventos(q, [A])).toBe(q);
    expect(filtros).toEqual([FILTRO_SEM_DETALHES_DO_MAPA, ...filtrosEventosSemInternas([A])]);
    expect(filtros).toHaveLength(4);
  });
  it("sem contas internas, só os detalhes do mapa ficam de fora", () => {
    const filtros: string[] = [];
    const q = {
      or(f: string) {
        filtros.push(f);
        return q;
      },
    };
    expect(semInternasEventos(q, [])).toBe(q);
    expect(filtros).toEqual([FILTRO_SEM_DETALHES_DO_MAPA]);
  });
});

// As abas abertas, os botões tocados, o resultado de cada pedido à Sofia e os
// ajustes têm quadro próprio no Mapa de uso. Nas outras telas do painel, "usar
// o app" continua sendo entrar, criar e gerar: esses detalhes não entram.
describe("detalhes de uso que só o Mapa de uso mostra", () => {
  it("são as abas, os botões, o resultado dos pedidos e os ajustes", () => {
    expect([...EVENTOS_SO_DO_MAPA].sort()).toEqual([
      "ajuste",
      "ia_resultado",
      "uso_clique",
      "uso_parte",
    ]);
  });
  it("o filtro tira esses eventos e deixa os outros (o que saiu do app continua valendo)", () => {
    expect(FILTRO_SEM_DETALHES_DO_MAPA).toBe(
      "event_type.not.in.(uso_parte,uso_clique,ia_resultado,ajuste)",
    );
    expect(FILTRO_SEM_DETALHES_DO_MAPA).not.toContain("documento_exportado");
  });
});

describe("pessoas de uma lista de eventos", () => {
  it("conta cada conta uma vez e não trata linha sem conta como uma pessoa", () => {
    const pessoas = pessoasDe([
      { user_id: A },
      { user_id: null },
      { user_id: A },
      { user_id: B },
      { user_id: null },
    ]);
    expect([...pessoas].sort()).toEqual([A, B]);
    expect(pessoasDe([{ user_id: null }]).size).toBe(0);
    expect(pessoasDe([]).size).toBe(0);
  });
});

describe("linha que envolve uma conta interna (indicações)", () => {
  const colunas = ["referrer_user_id", "referred_user_id"] as const;
  it("vale para quem indicou e para quem foi indicado", () => {
    expect(envolveInterna({ referrer_user_id: A, referred_user_id: B }, [A], colunas)).toBe(true);
    expect(envolveInterna({ referrer_user_id: B, referred_user_id: A }, [A], colunas)).toBe(true);
  });
  it("linha só de clientes, ou sem conta anotada, fica", () => {
    expect(envolveInterna({ referrer_user_id: B, referred_user_id: null }, [A], colunas)).toBe(
      false,
    );
    expect(envolveInterna({ referrer_user_id: null, referred_user_id: null }, [A], colunas)).toBe(
      false,
    );
    expect(envolveInterna({ referrer_user_id: A, referred_user_id: B }, [], colunas)).toBe(false);
  });
});

describe("aviso curto no topo das telas", () => {
  it("diz quantas contas internas e de teste ficaram de fora", () => {
    expect(notaInternas({ ids: [A, B], ok: true })).toBe("sem as 2 contas internas e de teste");
    expect(notaInternas({ ids: [A], ok: true })).toBe("sem 1 conta interna ou de teste");
  });
  it("não diz nada quando não há contas internas nem enquanto carrega", () => {
    expect(notaInternas({ ids: [], ok: true })).toBe("");
    expect(notaInternas(null)).toBe("");
  });
  it("entra depois do subtítulo da tela, quando há o que dizer", () => {
    expect(comNota("Últimos 30 dias", { ids: [A, B], ok: true })).toBe(
      "Últimos 30 dias · sem as 2 contas internas e de teste",
    );
    expect(comNota("Últimos 30 dias", { ids: [], ok: true })).toBe("Últimos 30 dias");
    expect(comNota("Últimos 30 dias", null)).toBe("Últimos 30 dias");
  });
  it("avisa quando a lista não pôde ser lida e os números incluem todo mundo", () => {
    expect(notaInternas({ ids: [], ok: false })).toBe(
      "contas internas e de teste incluídas (lista indisponível)",
    );
  });
});
