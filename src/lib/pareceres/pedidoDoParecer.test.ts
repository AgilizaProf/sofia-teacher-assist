import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALFA_VAZIO } from "@/lib/alfabetizacao/tipos";
import {
  informacoesDoAluno,
  montarPedidoDoParecer,
  parecerParaGuardar,
  historicoComParecer,
  type DadosDoParecer,
} from "./pedidoDoParecer";
// @ts-expect-error script em .mjs, sem tipos
import { SAIDA, empacotar } from "../../../scripts/gerar-pedido-parecer.mjs";

// O WhatsApp da Sofia monta o parecer com uma cópia empacotada deste módulo.
// Se o módulo mudar e a cópia não, o parecer do WhatsApp sai diferente do app.
describe("cópia do WhatsApp", () => {
  it("está igual ao módulo (rode: node scripts/gerar-pedido-parecer.mjs)", async () => {
    expect(readFileSync(SAIDA, "utf8")).toBe(await empacotar());
  });
});

const base = (extra: Partial<DadosDoParecer> = {}): DadosDoParecer => ({
  isEi: false,
  alunos: [
    { id: "db:u1", name: "João Silva", classRef: "3º ano A", pcd: "TEA", notes: "Usa abafador." },
    { id: "db:u2", name: "Bia Souza", classRef: "Pré II", pcd: "nao", anoEscolar: "pre-2" },
  ],
  turmas: [{ name: "3º ano A", grade: "3", school: "EM Sol" }],
  curriculosAtivos: [],
  yearOverride: {},
  bnccByAluno: { "db:u1": { "0.0": "co", "0.1": "ed" } },
  bnccObsByAluno: { "db:u1": "Participa muito das rodas." },
  anamByStudent: {},
  peiByStudent: { u1: { objetivos: "Ler palavras simples" } },
  regByStudent: {
    u1: [
      { when: "2026-11-01", cat: "ped", body: "Leu o próprio nome." },
      { when: "2026-11-03", cat: "com", body: "Ajudou um colega." },
    ],
  },
  acharPeiPdi: () => undefined,
  anotacoesCelular: [
    {
      id: "w1",
      data: "2026-12-01T10:00:00Z",
      texto: "João contou até 30.",
      alunoId: "u1",
      alunoNome: "João Silva",
    },
  ],
  diarioEntradas: [
    { title: "Roda", text: "Conversa sobre o bairro", alunoIds: ["db:u1"], date: "2026-12-02" },
  ],
  alfaDados: ALFA_VAZIO,
  provas: [],
  parecerHist: {},
  tipoPeriodo: "Bimestral",
  tipoPeriodoByTurma: {},
  periodoByAluno: {},
  hoje: new Date(2026, 11, 29),
  ...extra,
});

describe("montagem do parecer", () => {
  it("monta o pedido como a tela de Pareceres", () => {
    const d = base();
    const p = montarPedidoDoParecer(
      d,
      { id: "db:u1", nome: "João Silva", turma: "3º ano A", pcd: "TEA" },
      "topicos",
    );
    expect(p.body.aluno).toBe("João Silva");
    expect(p.body.formato).toBe("topicos");
    expect(p.body.intervalo).toBe("4º bimestre · 2026");
    expect(p.body.nivel_ensino).toBe("Ensino Fundamental");
    expect(p.body.observacoesProfessor).toBe("Participa muito das rodas.");
    expect(p.body.avaliacaoBncc).toContain("Língua Portuguesa");
    expect(p.body.avaliacaoBncc).toContain(": Consolidada");
    expect(p.body.peiResumo).toContain("Objetivos: Ler palavras simples");
    expect(p.body.temPeiReal).toBe(true);
    expect(p.body.registros.map((r) => r.body)).toEqual(
      expect.arrayContaining(["Leu o próprio nome.", "Ajudou um colega.", "João contou até 30."]),
    );
    expect(p.body.curriculo_municipal).toBeNull();
    expect(p.body.descricaoCobranca).toBe("Parecer descritivo — João Silva");
  });

  it("Educação Infantil vai pelos Campos de Experiência", () => {
    const p = montarPedidoDoParecer(
      base(),
      { id: "db:u2", nome: "Bia Souza", turma: "Pré II", pcd: "" },
      "topicos",
    );
    expect(p.body.tipo_relatorio).toBe("parecer_descritivo");
    expect(p.body.avaliacaoBncc).toContain("O eu, o outro e o nós");
    expect(p.body.temPeiReal).toBe(false);
  });

  it("conta as informações escritas sobre o aluno", () => {
    const d = base();
    // 2 registros da ficha + 1 anotação do WhatsApp + 1 do diário + observação
    expect(
      informacoesDoAluno(d, { id: "db:u1", nome: "João Silva", turma: "3º ano A", pcd: "TEA" }),
    ).toBe(5);
    expect(
      informacoesDoAluno(d, { id: "db:u2", nome: "Bia Souza", turma: "Pré II", pcd: "" }),
    ).toBe(0);
  });

  it("grava no histórico um parecer por período", () => {
    const d = base();
    const p = montarPedidoDoParecer(
      d,
      { id: "db:u1", nome: "João Silva", turma: "3º ano A", pcd: "TEA" },
      "topicos",
    );
    const guardado = parecerParaGuardar({ resumo: "Novo" }, p, "topicos", new Date(2026, 11, 29));
    expect(guardado.periodoLabel).toBe("4º bimestre · 2026");
    const h = historicoComParecer(
      { "db:u1": [{ resumo: "Antigo", periodoLabel: "4º bimestre · 2026" }] },
      "db:u1",
      guardado,
    );
    expect(h["db:u1"]).toEqual([guardado]);
  });
});

describe("dados lidos da conta (como o WhatsApp lê)", () => {
  const linhaAluno = (id: string, nome: string, turma: string, condicao: string | null) => ({
    id,
    user_id: "p1",
    nome,
    idade: null,
    client_id: null,
    condicao,
    nivel: null,
    faixa_etaria: null,
    turma,
    observacoes: "Usa abafador.",
    aee: null,
    nivel_suporte: null,
    cid: null,
    cids: null,
    data: null,
    created_at: "2026-02-01T00:00:00Z",
    updated_at: "2026-02-01T00:00:00Z",
  });
  const guardados = {
    snapshots: {
      rel_bncc_obs: { "db:u1": "Participa muito das rodas." },
      inc_reg: { u1: [{ when: "2026-11-01", cat: "ped", body: "Leu o próprio nome." }] },
      plan_m6_entries: [
        { title: "Roda", text: "Conversa", alunoIds: ["db:u1"], date: "2026-12-02" },
      ],
      dash_schools: [{ name: "EM Sol" }],
    },
    alunos: [linhaAluno("u1", "João Silva", "3º ano A", "TEA")],
    turmas: [
      {
        id: "t1",
        user_id: "p1",
        nome: "3º ano A",
        escola: "EM Sol",
        ano: "3",
        turno: "manhã",
        qtd_alunos: null,
        curriculo_id: null,
        data: null,
        created_at: "",
        updated_at: "",
      },
    ],
    curriculos: [],
    peiPdi: [],
    entradas: [
      {
        id: "w1",
        recebido_em: "2026-12-01T10:00:00Z",
        texto: "João contou até 30.",
        aluno_id: "u1",
        aluno_nome: "João Silva",
        destino_final: "ficha",
        payload: {},
      },
      // Pedidos (parecer, vídeo...) não contam como informação sobre o aluno.
      {
        id: "w2",
        recebido_em: "2026-12-05T10:00:00Z",
        texto: "manda o parecer do João",
        aluno_id: "u1",
        aluno_nome: null,
        destino_final: "planejamento",
        payload: { pedido: "parecer" },
      },
      {
        id: "w3",
        recebido_em: "2026-12-06T10:00:00Z",
        texto: "Hoje a turma plantou feijão.",
        aluno_id: null,
        aluno_nome: null,
        destino_final: "diario",
        payload: {},
      },
    ],
    perfil: { etapa_ensino: "fundamental_1", nivel_ensino: null },
  };

  it("o app e a cópia do WhatsApp montam o mesmo pedido", async () => {
    const src = await import("./paraOWhatsapp");
    // @ts-expect-error cópia gerada, sem tipos
    const wa = await import("../../../supabase/functions/_shared/_gerado/pedido-parecer.js");
    const aluno = { id: "db:u1", nome: "João Silva", turma: "3º ano A", pcd: "TEA" };
    const montar = (m: typeof src) => {
      const d = m.dadosDoParecerGuardados(guardados);
      d.hoje = new Date(2026, 11, 29);
      return {
        n: m.informacoesDoAluno(d, aluno),
        body: m.montarPedidoDoParecer(d, aluno, "topicos").body,
        ident: m.identificacaoParaImprimir(d, aluno, guardados.snapshots.dash_schools),
      };
    };
    const app = montar(src);
    expect(montar(wa)).toEqual(app);
    // inc_reg (PCD) + WhatsApp do aluno + diário marcado + observação = 4.
    expect(app.n).toBe(4);
    expect(app.body.registros.map((r) => r.body)).not.toContain("manda o parecer do João");
    expect(app.body.avaliacaoBncc).toContain("plantou feijão");
    expect(app.ident).toMatchObject({
      turma: "3º ano A",
      escola: "EM Sol",
      periodo: "4º bimestre",
      pcd: "TEA",
      observacoes: "Usa abafador.",
    });
  });
});
