import { describe, expect, it } from "vitest";
import {
  anamneseDoCartao,
  eixosPreenchidos,
  linhaDoAluno,
  objetivoConcluido,
  objetivosDoCartao,
  peiNaFicha,
  proximoPasso,
} from "./fichaDoAluno";

describe("linhaDoAluno: os dados do aluno numa linha só", () => {
  it("junta idade, turma, CID e AEE, sem repetir o ano que a turma já diz", () => {
    expect(
      linhaDoAluno({
        age: "8 anos",
        anoEscolar: "3º Ano EF",
        turma: "3º ano A",
        cid: "CID F84.0",
        aee: "AEE 2x/sem · Mediadora: Carla",
      }),
    ).toBe("8 anos · Turma 3º ano A · CID F84.0 · AEE 2x/sem · Mediadora: Carla");
  });

  it("mostra o ano escolar quando a turma não diz o ano", () => {
    expect(
      linhaDoAluno({
        age: "—",
        anoEscolar: "3º Ano EF",
        turma: "B",
        cid: "CID não informado",
        aee: "AEE a definir",
      }),
    ).toBe("3º Ano EF · Turma B · CID não informado · AEE a definir");
  });

  it("aluno sem turma e sem mais nada: diz só que está sem turma", () => {
    expect(linhaDoAluno({ age: "—", turma: "Sem turma", cid: "", aee: "" })).toBe("Sem turma");
    expect(linhaDoAluno({})).toBe("Sem turma");
  });

  it("aluno sem turma, mas com ano escolar: não fala da turma", () => {
    expect(
      linhaDoAluno({ age: "5 anos", anoEscolar: "Educação Infantil", turma: "Sem turma" }),
    ).toBe("5 anos · Educação Infantil");
  });
});

describe("proximoPasso: um passo de cada vez (anamnese, PEI, registros)", () => {
  const novo = {
    nome: "Lucas",
    eixosFeitos: 0,
    eixosTotal: 14,
    peiPartes: 0,
    peiTotal: 8,
    registros: 0,
  };
  const estados = (p: ReturnType<typeof proximoPasso>) => p.passos.map((x) => [x.nome, x.estado]);

  it("aluno novo: começa pela anamnese", () => {
    const p = proximoPasso(novo);
    expect(p.etapa).toBe("anamnese");
    expect(p.titulo).toBe("Próximo passo: conhecer Lucas");
    expect(p.texto).toBe(
      "Responda a anamnese. Com ela, a Sofia escreve o PEI e sugere adaptações para Lucas.",
    );
    expect(p.botao).toBe("Começar a anamnese");
    expect(estados(p)).toEqual([
      ["Anamnese", "agora"],
      ["PEI", "depois"],
      ["Registros", "depois"],
    ]);
    expect(p.passos.map((x) => x.detalhe)).toEqual([
      "0 de 14 respondidas · uns 10 minutos",
      "A Sofia escreve, você revisa",
      "Anote o que acontece nas aulas",
    ]);
  });

  it("anamnese começada: o passo é terminar a anamnese", () => {
    const p = proximoPasso({ ...novo, eixosFeitos: 3 });
    expect(p.etapa).toBe("anamnese");
    expect(p.titulo).toBe("Próximo passo: terminar a anamnese");
    expect(p.texto).toBe(
      "Faltam 11 das 14 partes. Com a anamnese completa, a Sofia adapta melhor as aulas de Lucas.",
    );
    expect(p.botao).toBe("Continuar a anamnese");
    expect(p.passos[0].detalhe).toBe("3 de 14 respondidas");
  });

  it("falta uma parte só: fala no singular", () => {
    const p = proximoPasso({ ...novo, eixosFeitos: 13 });
    expect(p.texto).toBe(
      "Falta 1 das 14 partes. Com a anamnese completa, a Sofia adapta melhor as aulas de Lucas.",
    );
  });

  it("anamnese completa e PEI ainda vazio: o passo é o PEI", () => {
    const p = proximoPasso({ ...novo, eixosFeitos: 14 });
    expect(p.etapa).toBe("pei");
    expect(p.titulo).toBe("Próximo passo: o PEI de Lucas");
    expect(p.texto).toBe(
      "A anamnese está completa. Agora é a vez do PEI: a Sofia escreve com você e você revisa.",
    );
    expect(p.botao).toBe("Abrir o PEI");
    expect(estados(p)).toEqual([
      ["Anamnese", "feito"],
      ["PEI", "agora"],
      ["Registros", "depois"],
    ]);
    expect(p.passos[0].detalhe).toBe("Completa");
  });

  it("PEI com 3 de 8 partes: o resumo diz 3 de 8, igual ao topo da ficha", () => {
    const p = proximoPasso({ ...novo, eixosFeitos: 14, peiPartes: 3 });
    expect(p.etapa).toBe("pei");
    expect(p.titulo).toBe("Próximo passo: terminar o PEI");
    expect(p.texto).toBe("O PEI tem 3 de 8 partes preenchidas. Falta pouco para ficar completo.");
    expect(p.botao).toBe("Continuar o PEI");
    expect(p.passos[1].detalhe).toBe("3 de 8 partes");
  });

  it("anamnese pela metade não esconde o PEI já começado", () => {
    const p = proximoPasso({ ...novo, eixosFeitos: 1, peiPartes: 3 });
    expect(p.etapa).toBe("anamnese");
    expect(p.passos[1]).toMatchObject({ nome: "PEI", detalhe: "3 de 8 partes", estado: "depois" });
  });

  it("PEI completo não é mais pedido, mesmo com a anamnese por terminar", () => {
    const p = proximoPasso({ ...novo, eixosFeitos: 3, peiPartes: 8 });
    expect(p.etapa).toBe("anamnese");
    expect(p.passos[1]).toMatchObject({ nome: "PEI", detalhe: "Completo", estado: "feito" });
  });

  it("anamnese e PEI completos: o passo é registrar as aulas", () => {
    const p = proximoPasso({ ...novo, eixosFeitos: 14, peiPartes: 8 });
    expect(p.etapa).toBe("registros");
    expect(p.titulo).toBe("Próximo passo: registrar as aulas");
    expect(p.texto).toBe(
      "A anamnese e o PEI estão completos. Anote o que acontece nas aulas para acompanhar a evolução de Lucas.",
    );
    expect(p.botao).toBe("Novo registro");
    expect(estados(p)).toEqual([
      ["Anamnese", "feito"],
      ["PEI", "feito"],
      ["Registros", "agora"],
    ]);
  });

  it("PEI escrito com a Sofia conta como feito: com a anamnese completa, o passo é registrar", () => {
    const p = proximoPasso({ ...novo, eixosFeitos: 14, peiDaSofia: true });
    expect(p.etapa).toBe("registros");
    expect(p.passos[1]).toMatchObject({
      nome: "PEI",
      detalhe: "Escrito com a Sofia",
      estado: "feito",
    });
  });

  it("PEI da ficha completo continua dizendo Completo, mesmo com um PEI escrito com a Sofia", () => {
    const p = proximoPasso({ ...novo, eixosFeitos: 14, peiPartes: 8, peiDaSofia: true });
    expect(p.passos[1]).toMatchObject({ nome: "PEI", detalhe: "Completo", estado: "feito" });
  });

  it("conta os registros no singular e no plural", () => {
    expect(proximoPasso({ ...novo, registros: 1 }).passos[2].detalhe).toBe("1 registro");
    expect(proximoPasso({ ...novo, registros: 5 }).passos[2].detalhe).toBe("5 registros");
  });
});

describe("contadores do cartão do aluno, sem depender do botão Salvar", () => {
  const eixo = (s: string, obs = "") => ({ items: [{ s }, { s: "naoObservado" }], obs });

  it("eixosPreenchidos conta o eixo com uma marcação ou com observação escrita", () => {
    expect(
      eixosPreenchidos([
        eixo("consolidado"),
        eixo("naoObservado", "Lê com apoio."),
        eixo("naoObservado", "   "),
        eixo("naoObservado"),
      ]),
    ).toBe(2);
    expect(eixosPreenchidos(undefined)).toBe(0);
  });

  it("anamnese do cartão vem do que está preenchido agora", () => {
    const eixos = [eixo("consolidado"), ...Array.from({ length: 13 }, () => eixo("naoObservado"))];
    expect(anamneseDoCartao(eixos, "0/14")).toBe("1/14");
  });

  it("sem anamnese neste aparelho, vale o número guardado no aluno", () => {
    expect(anamneseDoCartao(undefined, "5/14")).toBe("5/14");
    expect(anamneseDoCartao([], "5/14")).toBe("5/14");
    expect(anamneseDoCartao(undefined, "")).toBe("0/14");
  });

  it("objetivo realizado (ou atingido, no modelo antigo) conta como concluído", () => {
    expect(objetivoConcluido("realizado")).toBe(true);
    expect(objetivoConcluido("atingido")).toBe(true);
    expect(objetivoConcluido("em_construcao")).toBe(false);
    expect(objetivoConcluido("a_fazer")).toBe(false);
  });

  it("objetivos do cartão: realizados sobre o total, com a cor certa", () => {
    const guardado = { trend: "—", trendTone: "muted" as const };
    expect(objetivosDoCartao(["realizado", "a_fazer"], guardado)).toEqual({
      trend: "1/2",
      trendTone: "ok",
    });
    expect(objetivosDoCartao(["realizado", "a_fazer", "em_construcao"], guardado)).toEqual({
      trend: "1/3",
      trendTone: "warn",
    });
    expect(objetivosDoCartao([], { trend: "2/4", trendTone: "ok" })).toEqual({
      trend: "—",
      trendTone: "muted",
    });
  });

  it("sem PEI neste aparelho, valem os objetivos guardados no aluno", () => {
    expect(objetivosDoCartao(null, { trend: "2/4", trendTone: "ok" })).toEqual({
      trend: "2/4",
      trendTone: "ok",
    });
  });

  it("devolve só a conta dos objetivos, mesmo quando recebe o aluno inteiro", () => {
    // O cartão junta este resultado aos dados do aluno: se viessem outros
    // campos junto, eles apagariam a anamnese e os registros contados na hora.
    const aluno = { anamnese: "0/14", registros: "0", trend: "2/4", trendTone: "ok" as const };
    expect(objetivosDoCartao(null, aluno)).toEqual({ trend: "2/4", trendTone: "ok" });
  });
});

describe("peiNaFicha: o PEI da ficha e o PEI escrito com a Sofia contam juntos", () => {
  const daSofia = { bimestre: "1º bimestre", versao: 2, gerado_em: "2026-12-10T15:00:00.000Z" };
  const daFicha = { total: 8, atualizadoEm: "2026-11-10T12:00:00.000Z" };

  it("sem PEI nenhum: não há aviso no topo e a aba diz que não começou", () => {
    expect(peiNaFicha({ partes: 0, total: 8 })).toEqual({
      pronto: false,
      aviso: null,
      situacao: ["Ainda não começado"],
    });
  });

  it("PEI da ficha em construção: diz quantas partes, igual ao topo", () => {
    expect(peiNaFicha({ ...daFicha, partes: 3 })).toEqual({
      pronto: false,
      aviso: {
        texto: "PEI em construção (3 de 8)",
        quando: "atualizado em 10/11/2026",
        tom: "andamento",
      },
      situacao: ["Em construção: 3 de 8 partes preenchidas · atualizado em 10/11/2026"],
    });
  });

  it("PEI da ficha completo", () => {
    expect(peiNaFicha({ ...daFicha, partes: 8 })).toEqual({
      pronto: true,
      aviso: { texto: "PEI completo", quando: "atualizado em 10/11/2026", tom: "ok" },
      situacao: ["Completo · atualizado em 10/11/2026"],
    });
  });

  it("PEI da ficha sem data de atualização: não inventa a data", () => {
    expect(peiNaFicha({ partes: 3, total: 8 })).toEqual({
      pronto: false,
      aviso: { texto: "PEI em construção (3 de 8)", quando: "", tom: "andamento" },
      situacao: ["Em construção: 3 de 8 partes preenchidas"],
    });
  });

  it("PEI escrito com a Sofia e ficha vazia: está pronto, e a aba não diz que não começou", () => {
    expect(peiNaFicha({ partes: 0, total: 8, daSofia })).toEqual({
      pronto: true,
      aviso: { texto: "PEI escrito com a Sofia", quando: "salvo em 10/12/2026", tom: "ok" },
      situacao: ["Escrito com a Sofia: 1º bimestre · versão 2 · salvo em 10/12/2026"],
    });
  });

  it("os dois: o topo fala do PEI escrito com a Sofia e a aba mostra os dois", () => {
    expect(peiNaFicha({ ...daFicha, partes: 3, daSofia })).toEqual({
      pronto: true,
      aviso: { texto: "PEI escrito com a Sofia", quando: "salvo em 10/12/2026", tom: "ok" },
      situacao: [
        "Em construção: 3 de 8 partes preenchidas · atualizado em 10/11/2026",
        "Escrito com a Sofia: 1º bimestre · versão 2 · salvo em 10/12/2026",
      ],
    });
  });

  it("ficha completa e PEI escrito com a Sofia: o topo continua dizendo PEI completo", () => {
    expect(peiNaFicha({ ...daFicha, partes: 8, daSofia })).toEqual({
      pronto: true,
      aviso: { texto: "PEI completo", quando: "atualizado em 10/11/2026", tom: "ok" },
      situacao: [
        "Completo · atualizado em 10/11/2026",
        "Escrito com a Sofia: 1º bimestre · versão 2 · salvo em 10/12/2026",
      ],
    });
  });

  it("PEI escrito com a Sofia sem a data em que foi salvo", () => {
    expect(
      peiNaFicha({ partes: 0, total: 8, daSofia: { bimestre: "2º semestre", versao: 1 } }),
    ).toEqual({
      pronto: true,
      aviso: { texto: "PEI escrito com a Sofia", quando: "", tom: "ok" },
      situacao: ["Escrito com a Sofia: 2º semestre · versão 1"],
    });
  });
});
