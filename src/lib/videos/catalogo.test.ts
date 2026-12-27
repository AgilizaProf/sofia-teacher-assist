import { describe, expect, it } from "vitest";
import { lerChave, ordenarVideos } from "./catalogo";

describe("vídeos: o caminho no R2 vira ano, disciplina, tipo e título", () => {
  it("ano / disciplina / arquivo", () => {
    const v = lerChave("5º ano/Ciências/O ciclo da água.mp4", 10);
    expect(v).toMatchObject({
      ano: "5º ano",
      disciplina: "Ciências",
      titulo: "O ciclo da água",
      tipo: "video",
      tamanho: 10,
    });
  });
  it("pasta de tipo entre a disciplina e o arquivo", () => {
    const d = lerChave("3º ano/História/Documentários/01 - Os povos indígenas.mp4");
    expect(d).toMatchObject({
      ano: "3º ano",
      disciplina: "História",
      tipo: "documentario",
      titulo: "Os povos indígenas",
    });
    const a = lerChave("3º ano/Matemática/Aulas no quadro/02_Frações_equivalentes.mp4");
    expect(a).toMatchObject({
      disciplina: "Matemática",
      tipo: "aula",
      titulo: "Frações equivalentes",
    });
  });
  it("tipo no nome do arquivo", () => {
    expect(lerChave("1º ano/Português/Aula no quadro - Alfabeto.mp4").tipo).toBe("aula");
  });
  it("ordena Infantil, 1º, 2º... 10º", () => {
    const l = ordenarVideos(
      [
        "10º ano/Geografia/a.mp4",
        "2º ano/Arte/b.mp4",
        "Educação Infantil/Linguagem/c.mp4",
        "1º ano/Arte/d.mp4",
      ].map((c) => lerChave(c)),
    );
    expect(l.map((v) => v.ano)).toEqual(["Educação Infantil", "1º ano", "2º ano", "10º ano"]);
  });
});
