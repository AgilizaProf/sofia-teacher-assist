import { describe, expect, it } from "vitest";
import catalogoJson from "./catalogo.json";
import {
  atividadesDoCatalogo,
  atividadesParaPlano,
  buscarNoCatalogo,
  type Catalogo,
} from "./catalogo";

const cat = catalogoJson as unknown as Catalogo;

describe("catálogo dos cadernos", () => {
  it("tem os 152 PDFs da pasta Cadernos e o texto de todas as habilidades", () => {
    expect(cat.cadernos).toHaveLength(152);
    const codigos = new Set(cat.cadernos.flatMap((c) => c.fichas.flatMap((f) => f.h)));
    for (const c of codigos) expect(cat.bncc[c], c).toBeTruthy();
  });

  it("junta a mesma ficha de todos os cadernos do ano e disciplina", () => {
    const a = atividadesDoCatalogo(cat).find(
      (x) => x.componente === "Matemática" && x.ano === "3º ano" && x.n === 1,
    );
    expect(a?.titulo).toBe("Os números até 9 999");
    expect(a?.habilidades).toContain("EF03MA01");
    expect(a?.pdfs.map((p) => p.tipo)).toEqual([
      "atividades",
      "conceito",
      "fixacao",
      "pcd",
      "caderno_professor",
    ]);
    expect(a?.pdfs.find((p) => p.tipo === "atividades")?.pagina).toBe(5);
  });

  it("acha pelo código da BNCC", () => {
    const r = buscarNoCatalogo(cat, "EF03CI01");
    expect(r.atividades.length).toBeGreaterThan(0);
    expect(r.atividades.every((a) => a.habilidades.includes("EF03CI01"))).toBe(true);
    expect(r.atividades[0].titulo).toMatch(/som/i);
  });

  it("acha pelo assunto, sem acento e no plural", () => {
    const r = buscarNoCatalogo(cat, "fracoes");
    expect(r.atividades.some((a) => /fra[cç]/i.test(a.titulo))).toBe(true);
  });

  it("entende disciplina e ano e lista os cadernos inteiros", () => {
    const r = buscarNoCatalogo(cat, "matemática 4º ano");
    expect(r.entendido).toMatchObject({ ano: "4º ano", componente: "Matemática" });
    expect(r.cadernos.map((c) => c.arquivo)).toContain("MATEMATICA_4ANO_CADERNO_DE_FIXACAO.pdf");
    expect(r.atividades.every((a) => a.componente === "Matemática")).toBe(true);
    // Primeiro as fichas do 4º ano; os jogos de Matemática (1º ao 5º ano) vêm depois.
    const i = r.atividades.findIndex((a) => a.jogo);
    expect(i).toBeGreaterThan(0);
    expect(r.atividades.slice(0, i).every((a) => a.ano === "4º ano")).toBe(true);
    expect(r.atividades.slice(i).every((a) => a.jogo && a.ano === "1º ao 5º ano")).toBe(true);
  });

  it("busca por tema da Educação Infantil", () => {
    const r = buscarNoCatalogo(cat, "carnaval", { etapa: "infantil" });
    expect(r.cadernos.map((c) => c.arquivo)).toContain("EDUCACAO_INFANTIL_TEMA_CARNAVAL.pdf");
  });

  it("acha os cadernos de jogos novos pelo nome, pelo tema e em qualquer ano", () => {
    const r = buscarNoCatalogo(cat, "caça-palavras frutas");
    expect(r.atividades[0]).toMatchObject({
      titulo: "Frutas",
      caderno: "Caderno de Caça-palavras",
      codigo: "022–024",
      jogo: true,
    });
    expect(r.atividades[0].pdfs[0]).toMatchObject({
      arquivo: "CADERNO_DE_CACA_PALAVRAS.pdf",
      pagina: 16,
      paginas: 2,
    });
    const lp3 = buscarNoCatalogo(cat, "", { ano: "3º ano", componente: "Língua Portuguesa" });
    expect(lp3.cadernos.map((c) => c.arquivo)).toContain("CADERNO_DE_CRUZADINHAS.pdf");
    const jogos = buscarNoCatalogo(cat, "", { componente: "Jogos" });
    expect(jogos.cadernos).toHaveLength(11);
  });

  it("os cadernos de jogos não entram no planejamento", () => {
    const l = atividadesParaPlano(cat, {
      etapa: "fund1",
      ano: "3º ano",
      habilidades: ["EF03LP01"],
    });
    expect(l.some((a) => a.jogo)).toBe(false);
  });

  it("sugere no planejamento só as fichas da habilidade e do ano", () => {
    const l = atividadesParaPlano(cat, {
      etapa: "fund1",
      ano: "2º ano EF",
      habilidades: ["EF02MA01"],
    });
    expect(l.length).toBeGreaterThan(0);
    expect(l.every((a) => a.ano === "2º ano" && a.habilidades.includes("EF02MA01"))).toBe(true);
  });
});

import { pedeAtividade, sugerirParaConversa } from "./catalogo";

describe("atividade pronta dentro da conversa com a Sofia", () => {
  it("acha fichas quando a professora pede do jeito dela", () => {
    const r = sugerirParaConversa(cat, "Crie uma atividade de frações para o 4º ano");
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((a) => a.ano === "4º ano")).toBe(true);
    expect(r[0].titulo.toLowerCase()).toContain("fraç");
  });
  it("acha pelo código da BNCC", () => {
    const r = sugerirParaConversa(cat, "preciso trabalhar a EF03CI01");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].habilidades).toContain("EF03CI01");
  });
  it("não oferece nada quando a conversa não é sobre atividade", () => {
    expect(pedeAtividade("como escrevo um parecer para um aluno com TDAH?")).toBe(false);
    expect(sugerirParaConversa(cat, "como escrevo um parecer para um aluno com TDAH?")).toEqual([]);
    expect(sugerirParaConversa(cat, "quero uma atividade")).toEqual([]);
  });
});

import { fichasDasAtividades, sugestoesDaConversa } from "./catalogo";

describe("atividades prontas e parecidas na conversa", () => {
  it("separa as prontas das parecidas, sem repetir", () => {
    const r = sugestoesDaConversa(cat, "atividade de frações 4º ano");
    expect(r.prontas.length).toBeGreaterThan(0);
    const chaves = new Set(r.prontas.map((a) => a.chave));
    expect(r.parecidas.every((a) => !chaves.has(a.chave))).toBe(true);
  });
  it("imprimir tudo leva todos os cadernos da atividade", () => {
    const r = sugestoesDaConversa(cat, "atividade de frações 4º ano");
    const a = r.prontas[0];
    const fichas = fichasDasAtividades([a]);
    expect(fichas.length).toBe(a.pdfs.length);
    expect(a.pdfs.map((p) => p.tipo)).toEqual(
      expect.arrayContaining(["atividades", "conceito", "fixacao", "pcd", "caderno_professor"]),
    );
  });
});

describe("pedido de atividade escrito sem a palavra atividade", () => {
  it("vale com verbo de pedir ou só com o assunto e o ano", () => {
    expect(pedeAtividade("quero algo sobre frações para o 4º ano")).toBe(true);
    expect(pedeAtividade("frações 4º ano")).toBe(true);
    expect(pedeAtividade("me dá uma sugestão de ciclo da água")).toBe(true);
    expect(sugerirParaConversa(cat, "frações 4º ano").length).toBeGreaterThan(0);
    expect(
      sugerirParaConversa(cat, "quero algo sobre frações para o 4º ano").length,
    ).toBeGreaterThan(0);
  });
  it("não confunde com parecer, plano, prova ou pergunta", () => {
    expect(pedeAtividade("quero um parecer do Bento do 4º ano")).toBe(false);
    expect(pedeAtividade("crie um plano de aula de frações")).toBe(false);
    expect(pedeAtividade("preciso de uma prova do 5º ano")).toBe(false);
    expect(pedeAtividade("o que cai no 4º ano?")).toBe(false);
    expect(pedeAtividade("bom dia")).toBe(false);
  });
});

describe("cadernos de jogos na conversa com a Sofia", () => {
  it("acha o caça-palavras pelo nome e pelo tema", () => {
    const r = sugerirParaConversa(cat, "quero um caça-palavras de frutas para o 2º ano");
    expect(r[0]).toMatchObject({ titulo: "Frutas", caderno: "Caderno de Caça-palavras" });
  });
  it("vale sem verbo de pedir e para qualquer ano", () => {
    expect(pedeAtividade("cruzadinha de animais")).toBe(true);
    const r = sugerirParaConversa(cat, "cruzadinha de animais 4º ano");
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((a) => a.caderno === "Caderno de Cruzadinhas")).toBe(true);
    const s = sugerirParaConversa(cat, "sudoku");
    expect(s[0]?.caderno).toBe("Caderno de Jogos de Matemática");
  });
  it("sem nome de jogo, as fichas do ano vêm antes dos jogos", () => {
    const r = sugerirParaConversa(cat, "atividade de frações para o 4º ano");
    expect(r[0].jogo).toBe(false);
  });
});
