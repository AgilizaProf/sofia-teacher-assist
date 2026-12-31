import { describe, expect, it } from "vitest";
import catalogoJson from "./catalogo.json";
import { atividadesDoCatalogo, type Catalogo } from "./catalogo";
import { anosDoCatalogo, JOGOS, opcoesDoAno } from "./passos";

const todas = atividadesDoCatalogo(catalogoJson as unknown as Catalogo);

describe("passo a passo dos cadernos", () => {
  it("mostra a Educação Infantil e do 1º ao 5º ano, nessa ordem", () => {
    expect(anosDoCatalogo(todas).map(([a]) => a)).toEqual([
      "Educação Infantil",
      "1º ano",
      "2º ano",
      "3º ano",
      "4º ano",
      "5º ano",
    ]);
  });

  it("no 3º ano, as disciplinas vêm primeiro e os jogos por último", () => {
    const ops = opcoesDoAno(todas, "3º ano");
    expect(ops[0].nome).toBe("Língua Portuguesa");
    expect(ops.at(-1)?.nome).toBe(JOGOS);
    const mat = ops.find((o) => o.nome === "Matemática")!;
    const fichas = todas.filter(mat.filtro);
    expect(fichas.length).toBe(mat.n);
    expect(fichas.every((a) => a.ano === "3º ano" && a.componente === "Matemática")).toBe(true);
  });

  it("na Educação Infantil, o passo 2 é o tema", () => {
    const ops = opcoesDoAno(todas, "Educação Infantil");
    expect(ops.map((o) => o.nome)).toContain("Carnaval");
    expect(ops.some((o) => o.nome === JOGOS)).toBe(false);
  });
});
