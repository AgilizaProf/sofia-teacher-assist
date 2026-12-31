import { describe, expect, it } from "vitest";
import {
  contarPeisPorAluno,
  exAlunosComPei,
  peiMaisNovoPorAluno,
  peisDoAluno,
  peisSemAluno,
  proximaVersao,
} from "./peiSalvos";

const salvo = (id: string, aluno: string, bimestre = "1º bimestre", versao = 1) => ({
  id,
  aluno_client_id: aluno,
  aluno_nome: `Aluno ${aluno}`,
  bimestre,
  versao,
});

describe("PEIs salvos por aluno (página PEI / PDI)", () => {
  const salvos = [
    salvo("p3", "lucas", "2º bimestre", 1),
    salvo("p2", "lucas", "1º bimestre", 2),
    salvo("p1", "lucas", "1º bimestre", 1),
    salvo("p4", "maria"),
    salvo("p5", "saiu-da-lista"),
  ];

  it("dentro do aluno aparecem só os PEIs dele, na ordem em que vieram", () => {
    expect(peisDoAluno(salvos, "lucas").map((p) => p.id)).toEqual(["p3", "p2", "p1"]);
    expect(peisDoAluno(salvos, "maria").map((p) => p.id)).toEqual(["p4"]);
  });

  it("aluno sem PEI salvo tem lista vazia, e sem aluno acessado não aparece nada", () => {
    expect(peisDoAluno(salvos, "pedro")).toEqual([]);
    expect(peisDoAluno(salvos, "")).toEqual([]);
  });

  it("conta quantos PEIs salvos cada aluno tem, para mostrar na lista de alunos", () => {
    const conta = contarPeisPorAluno(salvos);
    expect(conta.get("lucas")).toBe(3);
    expect(conta.get("maria")).toBe(1);
    expect(conta.get("pedro")).toBeUndefined();
  });

  it("separa os PEIs de quem não está mais na lista de alunos, para não sumirem", () => {
    const alunos = [{ id: "lucas" }, { id: "maria" }, { id: "pedro" }];
    expect(peisSemAluno(salvos, alunos).map((p) => p.id)).toEqual(["p5"]);
    expect(peisSemAluno(salvos, [])).toHaveLength(5);
  });

  it("junta os PEIs de quem saiu da lista por aluno, com o nome que foi salvo", () => {
    const alunos = [{ id: "lucas" }];
    const antigos = [
      { ...salvo("p9", "rafael", "2º bimestre"), aluno_nome: "Rafael Souza" },
      salvo("p4", "maria"),
      { ...salvo("p8", "rafael", "1º bimestre"), aluno_nome: "Rafael S." },
      salvo("p1", "lucas"),
    ];
    expect(exAlunosComPei(antigos, alunos)).toEqual([
      { id: "rafael", name: "Rafael Souza", quantos: 2 },
      { id: "maria", name: "Aluno maria", quantos: 1 },
    ]);
    expect(exAlunosComPei(antigos, [{ id: "lucas" }, { id: "maria" }, { id: "rafael" }])).toEqual(
      [],
    );
  });

  it("a próxima versão conta só o mesmo aluno e o mesmo período", () => {
    expect(proximaVersao(salvos, "lucas", "1º bimestre")).toBe(3);
    expect(proximaVersao(salvos, "lucas", "2º bimestre")).toBe(2);
    expect(proximaVersao(salvos, "lucas", "3º bimestre")).toBe(1);
    expect(proximaVersao(salvos, "maria", "1º bimestre")).toBe(2);
    expect(proximaVersao([], "maria", "1º bimestre")).toBe(1);
  });

  it("o PEI mais novo de cada aluno é o primeiro que veio dele", () => {
    const maisNovo = peiMaisNovoPorAluno(salvos);
    expect(maisNovo.get("lucas")?.id).toBe("p3");
    expect(maisNovo.get("maria")?.id).toBe("p4");
    expect(maisNovo.has("sem-pei-salvo")).toBe(false);
    expect(peiMaisNovoPorAluno([]).size).toBe(0);
  });
});
