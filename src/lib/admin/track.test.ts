import { describe, expect, it } from "vitest";
import { eventoParaGravar, limparDetalhes } from "./track";

const CONTA = "c0000000-0000-4000-8000-000000000001";

describe("limparDetalhes: o evento leva só código do app, número ou sim/não", () => {
  it("guarda código, número e sim/não nas chaves conhecidas", () => {
    expect(
      limparDetalhes("ia_resultado", {
        ferramenta: "atividade_plano",
        ok: false,
        erro: "sem_creditos",
        ms: 1830,
      }),
    ).toEqual({ ferramenta: "atividade_plano", ok: false, erro: "sem_creditos", ms: 1830 });
    expect(limparDetalhes("uso_parte", { parte: "planejar.m1" })).toEqual({ parte: "planejar.m1" });
    expect(
      limparDetalhes("parecer_inclusao_gerado", {
        formato: "topicos",
        tem_pei: true,
        num_registros: 4,
      }),
    ).toEqual({ formato: "topicos", tem_pei: true, num_registros: 4 });
  });

  it("não guarda texto digitado, mesmo em chave conhecida", () => {
    const limpo = limparDetalhes("plano_aula_gerado", {
      modo: "regular",
      tipo: "Texto Solto",
      formato: "com espaço",
      motivo: "Çedilha",
      origem: "MAIÚSCULA",
      parte: "a".repeat(61),
      alvo: "",
      erro: " sem_creditos ",
    });
    expect(limpo).toEqual({ modo: "regular" });
  });

  it("não guarda chave fora da lista, nem com valor em forma de código", () => {
    const limpo = limparDetalhes("plano_aula_gerado", {
      titulo: "fracoes",
      tema: "sistema_solar",
      campo_novo: "valor",
      outra: 3,
      modo: "pcd",
    });
    expect(limpo).toEqual({ modo: "pcd" });
  });

  it("não guarda lista, objeto, vazio nem número que não é número", () => {
    const limpo = limparDetalhes("trilha_gerada", {
      semanas: Number.NaN,
      semana: Number.POSITIVE_INFINITY,
      ordem: null,
      tipo: undefined,
      modo: ["regular"],
      formato: { a: 1 },
      arquivo_bytes: 2048,
    });
    expect(limpo).toEqual({ arquivo_bytes: 2048 });
  });

  it("quem saiu fica anotado só na saída do app, e só se for o código de uma conta", () => {
    expect(limparDetalhes("auth_logout", { user_id: CONTA })).toEqual({ user_id: CONTA });
    expect(limparDetalhes("auth_logout", { user_id: "texto solto" })).toEqual({});
    expect(limparDetalhes("auth_login", { user_id: CONTA, provider: "google" })).toEqual({
      provider: "google",
    });
  });

  it("a origem da conta nova leva só as etiquetas de campanha", () => {
    const limpo = limparDetalhes("auth_signup", {
      provider: "email",
      campo_novo: "valor",
      origem: {
        lp: "v-123",
        utm_source: "Instagram",
        utm_campaign: "Volta às aulas",
        em: "2026-12-29T10:00:00.000Z",
        outra: "não entra",
        utm_medium: 7,
        utm_content: "x".repeat(300),
      },
    });
    expect(limpo).toEqual({
      provider: "email",
      origem: {
        lp: "v-123",
        utm_source: "Instagram",
        utm_campaign: "Volta às aulas",
        em: "2026-12-29T10:00:00.000Z",
        utm_content: "x".repeat(200),
      },
    });
  });

  it("origem vazia não vira campo; fora do cadastro, origem é um código", () => {
    expect(limparDetalhes("auth_signup", { provider: "google", origem: {} })).toEqual({
      provider: "google",
    });
    expect(limparDetalhes("plano_aula_salvo", { origem: "trilha", semana: 3 })).toEqual({
      origem: "trilha",
      semana: 3,
    });
    expect(limparDetalhes("plano_aula_salvo", { origem: { lp: "v-123" } })).toEqual({});
  });

  it("sem detalhes, devolve vazio", () => {
    expect(limparDetalhes("turma_criada", undefined)).toEqual({});
    expect(limparDetalhes("turma_criada", null)).toEqual({});
  });
});

describe("eventoParaGravar: o que vai para o banco", () => {
  it("monta a linha com os detalhes limpos", () => {
    expect(eventoParaGravar("turma_criada", { ano: "5º ano", turno: "Manhã" }, CONTA)).toEqual({
      event_type: "turma_criada",
      metadata: {},
    });
  });

  it("nome de evento que não é código do app não é anotado", () => {
    expect(eventoParaGravar("Texto Solto", {}, CONTA)).toBeNull();
    expect(eventoParaGravar("", {}, CONTA)).toBeNull();
    expect(eventoParaGravar("a".repeat(61), {}, CONTA)).toBeNull();
  });

  it("o registro de uso das telas só vale para quem está com a conta aberta", () => {
    for (const evento of [
      "uso_parte",
      "uso_clique",
      "ia_resultado",
      "documento_exportado",
      "ajuste",
    ]) {
      expect(eventoParaGravar(evento, {}, null)).toBeNull();
      expect(eventoParaGravar(evento, {}, CONTA)).not.toBeNull();
    }
  });

  it("os eventos de entrada e saída continuam valendo sem conta aberta", () => {
    expect(eventoParaGravar("auth_logout", { user_id: CONTA }, null)).toEqual({
      event_type: "auth_logout",
      metadata: { user_id: CONTA },
    });
  });
});
