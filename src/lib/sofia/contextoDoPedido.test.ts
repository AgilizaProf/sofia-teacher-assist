import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMPONENTES, itensBncc } from "@/lib/pei/bncc";
import { habilidadesDoAssunto, nivelDoPedido, nomeCompletoDoNivel } from "./contextoDoPedido";

const dados = JSON.parse(
  readFileSync(new URL("../../../public/bncc/bncc.json", import.meta.url), "utf8"),
);

function habs(ano: number, texto: string) {
  const nivel = { etapa: "ef" as const, ano };
  const porComponente = COMPONENTES.ef.map((c) => ({
    nome: c.nome,
    itens: itensBncc(dados, nivel, c.k),
  }));
  return habilidadesDoAssunto(porComponente, texto).map((h) => h.cod);
}

describe("nivelDoPedido", () => {
  it("lê o ano escrito em número ou por extenso", () => {
    expect(nivelDoPedido("Quero uma atividade de fração para o quinto ano.")).toEqual({
      etapa: "ef",
      ano: 5,
    });
    expect(nivelDoPedido("frações no 4º ano")).toEqual({ etapa: "ef", ano: 4 });
    expect(nivelDoPedido("atividade para o 7 ano")).toEqual({ etapa: "ef", ano: 7 });
  });
  it("não confunde idade nem quantidade com o ano escolar", () => {
    expect(nivelDoPedido("atividade para crianças de 5 anos")).toBeNull();
    expect(nivelDoPedido("quero 2 atividades de leitura")).toBeNull();
    expect(nivelDoPedido("como cadastro um aluno?")).toBeNull();
  });
  it("reconhece Educação Infantil e Ensino Médio", () => {
    expect(nivelDoPedido("brincadeira para o maternal")).toEqual({ etapa: "ei", grupo: 2 });
    expect(nivelDoPedido("atividade para o Pré II")).toEqual({ etapa: "ei", grupo: 3 });
    expect(nivelDoPedido("lista para a 2ª série do ensino médio")).toEqual({ etapa: "em" });
  });
  it("escreve o nível por extenso", () => {
    expect(nomeCompletoDoNivel({ etapa: "ef", ano: 5 })).toBe(
      "5º ano do Ensino Fundamental — Anos Iniciais",
    );
    expect(nomeCompletoDoNivel({ etapa: "ef", ano: 6 })).toContain("Anos Finais");
  });
});

describe("habilidadesDoAssunto", () => {
  it("acha as habilidades oficiais de frações do 4º e do 5º ano", () => {
    expect(habs(4, "atividade de frações para o quarto ano")).toContain("EF04MA09");
    expect(habs(5, "Quero uma atividade de fração para o quinto ano")).toContain("EF05MA03");
  });
  it("acha divisão no 5º ano e não traz nada sem assunto", () => {
    expect(habs(5, "divisão para o quinto ano")).toContain("EF05MA08");
    expect(habs(5, "quero uma atividade para o quinto ano")).toEqual([]);
  });
});

import { nivelDoPedido as nivel } from "./contextoDoPedido";

describe("pedido da página inicial com a turma no contexto", () => {
  it("o ano que a professora escreveu vale mais que a turma selecionada", () => {
    expect(
      nivel(
        "Frações para o quarto ano.\n\n[Contexto: Turma: PRÉ 2 (pre-2) · Currículo da rede: Maricá]",
      ),
    ).toEqual({ etapa: "ef", ano: 4 });
  });
  it("sem ano no pedido, vale a turma do contexto", () => {
    expect(nivel("Atividade de cores.\n\n[Contexto: Turma: PRÉ 2 (pre-2)]")).toEqual({
      etapa: "ei",
      grupo: 3,
    });
  });
});
