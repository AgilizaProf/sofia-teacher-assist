import { describe, expect, it } from "vitest";
import {
  foraDaInclusao,
  paraTirarDaInclusao,
  paraTrazerParaAInclusao,
  quemJaExiste,
  semOAluno,
} from "./cadastroDoAluno";

const aluno = (id: string, name: string, turma: string, pcd?: string) => ({ id, name, turma, pcd });

describe("foraDaInclusao: quem está só na lista da turma", () => {
  it("só o aluno marcado como sem deficiência fica fora da Inclusão", () => {
    expect(foraDaInclusao({ pcd: "nao" })).toBe(true);
    expect(foraDaInclusao({ pcd: " Nao " })).toBe(true);
    expect(foraDaInclusao({ pcd: "" })).toBe(false);
    expect(foraDaInclusao({ pcd: "TEA" })).toBe(false);
    expect(foraDaInclusao({})).toBe(false);
  });
});

describe("quemJaExiste: o cadastro da Inclusão reconhece o aluno que já está na turma", () => {
  const alunos = [
    aluno("lucas", "Lucas Andrade", "3º ano A"),
    aluno("joao", "João Pedro Lima", "3º ano A", "nao"),
    aluno("ana-a", "Ana Clara Souza", "3º ano A", "nao"),
    aluno("ana-b", "Ana Clara Souza", "4º ano B", "nao"),
  ];

  it("nome novo: ninguém existe, é um cadastro novo", () => {
    expect(quemJaExiste(alunos, "Rafael Dias", "3º ano A")).toEqual({ tipo: "ninguem" });
  });

  it("mesmo nome e mesma turma de um aluno da turma: é ele, e pode ser trazido para a Inclusão", () => {
    expect(quemJaExiste(alunos, "João Pedro Lima", "3º ano A")).toEqual({
      tipo: "na_turma",
      aluno: alunos[1],
    });
  });

  it("não liga para maiúsculas nem para espaços sobrando", () => {
    expect(quemJaExiste(alunos, "  joão   pedro lima ", " 3º ANO a ")).toEqual({
      tipo: "na_turma",
      aluno: alunos[1],
    });
  });

  it("sem informar a turma, reconhece o aluno da turma quando só existe um com esse nome", () => {
    expect(quemJaExiste(alunos, "João Pedro Lima", "")).toEqual({
      tipo: "na_turma",
      aluno: alunos[1],
    });
  });

  it("sem informar a turma e com dois alunos de mesmo nome, não adivinha qual é", () => {
    expect(quemJaExiste(alunos, "Ana Clara Souza", "")).toEqual({ tipo: "ninguem" });
    expect(quemJaExiste(alunos, "Ana Clara Souza", "4º ano B")).toEqual({
      tipo: "na_turma",
      aluno: alunos[3],
    });
  });

  it("mesmo nome em outra turma é outro aluno", () => {
    expect(quemJaExiste(alunos, "João Pedro Lima", "5º ano C")).toEqual({ tipo: "ninguem" });
  });

  it("mesmo nome e mesma turma de quem já está na Inclusão: é repetido", () => {
    expect(quemJaExiste(alunos, "Lucas Andrade", "3º ano A")).toEqual({
      tipo: "repetido",
      aluno: alunos[0],
    });
  });

  it("sem informar a turma, quem já está na Inclusão em outra turma não trava o cadastro", () => {
    expect(quemJaExiste(alunos, "Lucas Andrade", "")).toEqual({ tipo: "ninguem" });
  });

  it("aluno sem turma é comparado como Sem turma", () => {
    const semTurma = [aluno("bia", "Bia Lopes", "Sem turma", "nao")];
    expect(quemJaExiste(semTurma, "Bia Lopes", "")).toEqual({
      tipo: "na_turma",
      aluno: semTurma[0],
    });
  });

  it("ao editar, o próprio aluno não conta, e bater com outro aluno é sempre repetido", () => {
    expect(quemJaExiste(alunos, "Lucas Andrade", "3º ano A", "lucas")).toEqual({ tipo: "ninguem" });
    expect(quemJaExiste(alunos, "João Pedro Lima", "3º ano A", "lucas")).toEqual({
      tipo: "repetido",
      aluno: alunos[1],
    });
    expect(quemJaExiste(alunos, "João Pedro Lima", "", "lucas")).toEqual({ tipo: "ninguem" });
  });
});

describe("paraTrazerParaAInclusao: o que muda no aluno da turma que entra na Inclusão", () => {
  const doCadastro = {
    anoEscolar: "3º Ano EF",
    diag: "TEA",
    cid: "CID F84.0",
    cids: ["F84.0"],
    aee: "AEE 2x/sem",
  };

  it("leva o diagnóstico, os CIDs e o AEE do cadastro e tira a marca de sem deficiência", () => {
    expect(paraTrazerParaAInclusao(doCadastro)).toEqual({ ...doCadastro, pcd: "" });
  });

  it("não mexe no nome nem na turma, e não apaga o ano escolar que o aluno já tinha", () => {
    const muda = paraTrazerParaAInclusao({ ...doCadastro, anoEscolar: "" });
    expect(muda).toEqual({
      diag: "TEA",
      cid: "CID F84.0",
      cids: ["F84.0"],
      aee: "AEE 2x/sem",
      pcd: "",
    });
    expect(muda).not.toHaveProperty("name");
    expect(muda).not.toHaveProperty("turma");
    expect(muda).not.toHaveProperty("anoEscolar");
  });
});

describe("tirar o aluno da Inclusão ou apagar a ficha dele", () => {
  it("quem sai da Inclusão volta a ser só aluno da turma, sem diagnóstico, CID e AEE", () => {
    expect(paraTirarDaInclusao()).toEqual({ pcd: "nao", diag: "", cid: "", cids: [], aee: "" });
  });

  it("quem sai e entra de novo passa pelo cadastro como aluno da turma", () => {
    const lucas = {
      id: "lucas",
      name: "Lucas Andrade",
      turma: "3º ano A",
      ...paraTirarDaInclusao(),
    };
    expect(foraDaInclusao(lucas)).toBe(true);
    expect(quemJaExiste([lucas], "Lucas Andrade", "3º ano A")).toEqual({
      tipo: "na_turma",
      aluno: lucas,
    });
  });

  it("apagar a ficha tira só o que é daquele aluno", () => {
    const registros = { lucas: ["a", "b"], maria: ["c"] };
    expect(semOAluno(registros, "lucas")).toEqual({ maria: ["c"] });
    expect(registros).toEqual({ lucas: ["a", "b"], maria: ["c"] });
  });

  it("aluno que não tem nada guardado: devolve o mesmo objeto, para não regravar à toa", () => {
    const registros = { maria: ["c"] };
    expect(semOAluno(registros, "lucas")).toBe(registros);
  });
});
