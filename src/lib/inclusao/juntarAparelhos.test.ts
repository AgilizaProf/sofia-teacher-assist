import { describe, expect, it } from "vitest";
import { JUNCOES_DA_INCLUSAO } from "./juntarAparelhos";

const juntar = (
  chave: string,
  base: unknown,
  aparelho: unknown,
  conta: unknown,
  preferir: "aparelho" | "conta" = "aparelho",
) => JUNCOES_DA_INCLUSAO[chave](base, aparelho, conta, preferir);

const reg = (id: string, body = id) => ({
  id,
  when: "30/12/2026 · 10:00",
  who: "Você",
  cat: "ped",
  body,
});

describe("juntar o que foi feito em dois aparelhos na Inclusão", () => {
  it("cobre os dados de cada aluno: registros, anamnese, PEI, planos e parecer", () => {
    expect(Object.keys(JUNCOES_DA_INCLUSAO).sort()).toEqual([
      "inc_anam",
      "inc_anam_obs_geral",
      "inc_parecer",
      "inc_pei",
      "inc_plans",
      "inc_reg",
    ]);
  });

  it("registros: os feitos no celular e os feitos no computador ficam todos, do mesmo aluno e de alunos diferentes", () => {
    const base = { lucas: [reg("antigo")] };
    const computador = { lucas: [reg("do computador"), reg("antigo")], maria: [reg("da maria")] };
    const celular = { lucas: [reg("do celular"), reg("antigo")], joao: [reg("do joão")] };
    expect(juntar("inc_reg", base, computador, celular)).toEqual({
      lucas: [reg("do computador"), reg("do celular"), reg("antigo")],
      maria: [reg("da maria")],
      joao: [reg("do joão")],
    });
  });

  it("planos de aula: o apagado num aparelho some, o novo do outro fica e o corrigido fica corrigido", () => {
    const plano = (id: string, titulo = id) => ({
      id,
      alunoId: "lucas",
      titulo,
      materiais: ["lápis"],
    });
    const base = { lucas: [plano("p2"), plano("p1")] };
    const computador = { lucas: [plano("p1", "p1 corrigido")] };
    const celular = { lucas: [plano("p3"), plano("p2"), plano("p1")] };
    expect(juntar("inc_plans", base, computador, celular)).toEqual({
      lucas: [plano("p3"), plano("p1", "p1 corrigido")],
    });
  });

  it("observação geral da anamnese: a de cada aluno vem do aparelho que a mudou", () => {
    const base = { lucas: "gosta de música", maria: "" };
    const computador = { lucas: "gosta de música e de desenhar", maria: "" };
    const celular = { lucas: "gosta de música", maria: "chega cansada" };
    expect(juntar("inc_anam_obs_geral", base, computador, celular)).toEqual({
      lucas: "gosta de música e de desenhar",
      maria: "chega cansada",
    });
  });

  it("anamnese: o que foi marcado num item no celular e em outro item no computador ficam os dois", () => {
    const anamnese = (leitura: string, nome: string, obs: string) => [
      {
        l: "Desempenho Acadêmico",
        items: [
          { d: "Leitura de palavras", s: leitura },
          { d: "Escrita do próprio nome", s: nome },
        ],
        obs,
      },
      {
        l: "Aspectos Pedagógicos",
        items: [{ d: "Permanece na atividade", s: "naoObservado" }],
        obs: "",
      },
    ];
    const base = { lucas: anamnese("naoObservado", "naoObservado", "") };
    const computador = { lucas: anamnese("consolidado", "naoObservado", "") };
    const celular = { lucas: anamnese("naoObservado", "emDesenvolvimento", "copia do quadro") };
    expect(juntar("inc_anam", base, computador, celular)).toEqual({
      lucas: anamnese("consolidado", "emDesenvolvimento", "copia do quadro"),
    });
  });
});

describe("juntar o PEI", () => {
  const pei = (campos: Record<string, unknown>, atualizadoEm: string) => ({
    lucas: { potencialidades: "desenha bem", objetivosLongoPrazo: "ler", ...campos, atualizadoEm },
  });
  const ANTES = "2026-12-01T10:00:00.000Z";
  const CEDO = "2026-12-30T08:00:00.000Z";
  const TARDE = "2026-12-30T09:00:00.000Z";

  it("partes diferentes escritas em cada aparelho ficam as duas, com a data da última vez que foi salvo", () => {
    const computador = pei({ potencialidades: "desenha e canta bem" }, TARDE);
    const celular = pei({ objetivosLongoPrazo: "ler e escrever" }, CEDO);
    expect(juntar("inc_pei", pei({}, ANTES), computador, celular)).toEqual(
      pei({ potencialidades: "desenha e canta bem", objetivosLongoPrazo: "ler e escrever" }, TARDE),
    );
  });

  it("a mesma parte escrita nos dois aparelhos: vale a do PEI salvo por último, seja qual for o aparelho", () => {
    const computador = pei({ potencialidades: "do computador" }, CEDO);
    const celular = pei({ potencialidades: "do celular" }, TARDE);
    const base = pei({}, ANTES);
    expect(juntar("inc_pei", base, computador, celular, "aparelho")).toEqual(celular);
    expect(juntar("inc_pei", base, celular, computador, "conta")).toEqual(celular);
  });

  it("sem data de salvamento em nenhum dos dois, a mesma parte vale a do lado preferido", () => {
    const computador = { lucas: { potencialidades: "do computador" } };
    const celular = { lucas: { potencialidades: "do celular" } };
    expect(juntar("inc_pei", {}, computador, celular, "aparelho")).toEqual(computador);
    expect(juntar("inc_pei", {}, computador, celular, "conta")).toEqual(celular);
  });

  it("meta marcada como realizada num aparelho e reescrita no outro: ficam as duas mudanças", () => {
    const metas = (texto: string, status: string) => ({
      metasCurtoPrazo: [{ id: "m1", texto, status }],
    });
    const base = pei(metas("ler sílabas", "a_fazer"), ANTES);
    const computador = pei(metas("ler sílabas simples", "a_fazer"), CEDO);
    const celular = pei(metas("ler sílabas", "realizado"), TARDE);
    expect(juntar("inc_pei", base, computador, celular)).toEqual(
      pei(metas("ler sílabas simples", "realizado"), TARDE),
    );
  });

  it("PEI de alunos diferentes, um feito em cada aparelho, ficam os dois", () => {
    const computador = { lucas: { potencialidades: "a", atualizadoEm: CEDO } };
    const celular = { maria: { potencialidades: "b", atualizadoEm: TARDE } };
    expect(juntar("inc_pei", {}, computador, celular)).toEqual({ ...computador, ...celular });
  });
});

describe("juntar o parecer", () => {
  it("o parecer é um texto só: não mistura os dois, vale inteiro o do lado preferido", () => {
    const base = { lucas: { resumo: "antigo", pedagogico: "antigo" } };
    const computador = { lucas: { resumo: "novo do computador", pedagogico: "antigo" } };
    const celular = { lucas: { resumo: "antigo", pedagogico: "novo do celular" } };
    expect(juntar("inc_parecer", base, computador, celular, "aparelho")).toEqual(computador);
    expect(juntar("inc_parecer", base, computador, celular, "conta")).toEqual(celular);
  });

  it("parecer gerado só num aparelho fica, e o de outro aluno gerado no outro aparelho também", () => {
    const base = { lucas: { resumo: "antigo" } };
    const computador = { lucas: { resumo: "antigo" }, maria: { resumo: "da maria" } };
    const celular = { lucas: { resumo: "novo do lucas" } };
    expect(juntar("inc_parecer", base, computador, celular)).toEqual({
      lucas: { resumo: "novo do lucas" },
      maria: { resumo: "da maria" },
    });
  });
});
