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
    expect(ehPedido({ pedido: "video" })).toBe(true);
    expect(ehPedido({ pedido: "parecer" })).toBe(true);
    expect(ehPedido({ origem: "whatsapp" })).toBe(false);
    expect(ehPedido(null)).toBe(false);
  });
});

import { comoDiario, ehDaTurma, ehDoWhatsapp, juntarDiario } from "./anotacoes";

describe("anotação da turma no Diário de bordo", () => {
  const daTurma: AnotacaoCelular[] = [
    {
      id: "t1",
      data: "2026-12-12T13:00:00Z",
      texto: "A turma foi muito bem na roda de leitura hoje",
      alunoId: null,
      alunoNome: null,
    },
  ];
  it("vira entrada do diário, marcada como vinda do WhatsApp", () => {
    const [e] = comoDiario(daTurma, "5º ano A");
    expect(e.id).toBe("wa:t1");
    expect(ehDoWhatsapp(e.id)).toBe(true);
    expect(ehDoWhatsapp("e-1765500000000")).toBe(false);
    expect(e.title).toBe("A turma foi muito bem na");
    expect(e.tags).toEqual(["pelo WhatsApp"]);
    expect(e.turma).toBe("5º ano A");
    expect(e.criadoEm).toBe("2026-12-12T13:00:00Z");
  });
  it("entra na ordem certa junto com o que foi escrito no app", () => {
    const doApp = [
      { id: `e-${new Date("2026-12-13T12:00:00Z").getTime()}`, title: "novo" },
      { id: "e-x", criadoEm: "2026-12-01T12:00:00Z", title: "antigo" },
    ];
    const tudo = juntarDiario<{ id?: string; criadoEm?: string }>(doApp, comoDiario(daTurma));
    expect(tudo.map((e) => e.id)).toEqual([doApp[0].id, "wa:t1", "e-x"]);
    expect(juntarDiario(doApp, [])).toBe(doApp);
  });
  it("só conta como da turma o que não tem aluno, não é pedido e não foi para a Agenda", () => {
    const base = { aluno_id: null, aluno_nome: null, destino_final: "diario", payload: {} };
    expect(ehDaTurma(base)).toBe(true);
    expect(ehDaTurma({ ...base, aluno_nome: "Bento" })).toBe(false);
    expect(ehDaTurma({ ...base, destino_final: "agenda" })).toBe(false);
    expect(ehDaTurma({ ...base, payload: { pedido: "aula" } })).toBe(false);
  });
});

import { faltaTurma, rotuloDaTurma, turmaDoPayload } from "./anotacoes";

describe("turma da anotação", () => {
  it("lê a turma guardada com a mensagem e usa no diário", () => {
    expect(turmaDoPayload({ turma: " 5º ano B " })).toBe("5º ano B");
    expect(turmaDoPayload({})).toBe("");
    expect(faltaTurma({ falta_turma: true })).toBe(true);
    expect(faltaTurma({ turma: "5º ano B" })).toBe(false);
    const [e] = comoDiario(
      [
        {
          id: "t",
          data: "2026-12-12T13:00:00Z",
          texto: "foi bem",
          alunoId: null,
          alunoNome: null,
          turma: "5º ano B",
        },
      ],
      "outra",
    );
    expect(e.turma).toBe("5º ano B");
  });
  it("usa o mesmo rótulo do seletor de turmas do Diário", () => {
    const rotulos = ["5º ano A · manhã", "5º ano B · tarde", "Maternal 2"];
    expect(rotuloDaTurma("5º ano B", rotulos)).toBe("5º ano B · tarde");
    expect(rotuloDaTurma("maternal 2", rotulos)).toBe("Maternal 2");
    expect(rotuloDaTurma("9º ano", rotulos)).toBe("9º ano");
    expect(rotuloDaTurma("", rotulos)).toBe("");
  });
});
