import { describe, expect, it } from "vitest";
import {
  anotacoesDoAluno,
  categoriaDaAnotacao,
  comoRegistros,
  ehPedido,
  juntarRegistros,
  registrosComCelular,
  type AnotacaoCelular,
} from "./anotacoes";

const LISTA: AnotacaoCelular[] = [
  {
    id: "a",
    data: "2026-12-10T13:00:00Z",
    texto: "Leu a palavra bola",
    alunoId: "1",
    alunoNome: "Bento Xavier",
  },
  {
    id: "b",
    data: "2026-12-12T13:00:00Z",
    texto: "A mãe veio conversar",
    alunoId: "1",
    alunoNome: "Bento Xavier",
  },
  {
    id: "c",
    data: "2026-12-11T13:00:00Z",
    texto: "Chorou na entrada",
    alunoId: "2",
    alunoNome: "Lia Souza",
  },
  {
    id: "d",
    data: "2026-12-11T13:00:00Z",
    texto: "Fez a tarefa",
    alunoId: null,
    alunoNome: "Lia Souza",
  },
];

describe("anotações do celular na ficha do aluno", () => {
  it("separa por aluno, pelo id (com ou sem db:) e pelo nome quando não há id", () => {
    expect(anotacoesDoAluno(LISTA, "1").map((o) => o.id)).toEqual(["a", "b"]);
    expect(anotacoesDoAluno(LISTA, "db:1").map((o) => o.id)).toEqual(["a", "b"]);
    expect(anotacoesDoAluno(LISTA, "2", "lia souza").map((o) => o.id)).toEqual(["c", "d"]);
    expect(anotacoesDoAluno(LISTA, "9", "Outro")).toEqual([]);
  });
  it("vira registro da ficha, com a categoria pelas palavras", () => {
    const regs = comoRegistros(anotacoesDoAluno(LISTA, "1"));
    expect(regs.map((r) => r.cat)).toEqual(["ped", "fam"]);
    expect(regs[0].who).toBe("Pelo WhatsApp");
    expect(regs[0].when).toMatch(/^\d{2}\/\d{2}\/2026 · \d{2}:\d{2}$/);
    expect(categoriaDaAnotacao("Chorou e se recusou a entrar")).toBe("com");
    expect(categoriaDaAnotacao("Tapou os ouvidos com o barulho")).toBe("sen");
  });
  it("entra junto com os registros do app, do mais novo para o mais antigo", () => {
    const doApp = [
      { id: "r1", when: "11/12/2026 · 09:00", body: "do app" },
      { id: "r0", when: "01/12/2026 · 09:00", body: "antigo" },
    ];
    const tudo = registrosComCelular(doApp, LISTA, "1", "Bento Xavier");
    expect(tudo.map((r) => r.id)).toEqual(["wa:b", "r1", "wa:a", "r0"]);
    expect(juntarRegistros(doApp, [])).toBe(doApp);
    expect(
      registrosComCelular<{ id: string; when?: string }>(undefined, LISTA, "2").map((r) => r.id),
    ).toEqual(["wa:c"]);
  });
  it("pedido de atividade não é anotação", () => {
    expect(ehPedido({ pedido: "atividade" })).toBe(true);
    expect(ehPedido({ origem: "whatsapp" })).toBe(false);
    expect(ehPedido(null)).toBe(false);
  });
});
