import { describe, expect, it, vi } from "vitest";
import {
  aoPedirPreferencias,
  avisoNaRota,
  escolhaDoLink,
  interpretarEscolha,
  maisRecente,
  pedirPreferencias,
} from "./cookies";
import { enderecoComCredencial } from "./tracking";

const AGORA = Date.parse("2026-12-27T15:00:00Z");
const DIA = 864e5;
const seg = (ms: number) => Math.floor(ms / 1000);
const LANDING = "https://www.agilizaprof.com.br/";

describe("escolha guardada no navegador", () => {
  it("lê um aceite e uma recusa", () => {
    expect(interpretarEscolha(`sim.${AGORA - DIA}`, AGORA)).toEqual({
      aceitou: true,
      em: AGORA - DIA,
    });
    expect(interpretarEscolha(`nao.${AGORA - DIA}`, AGORA)).toEqual({
      aceitou: false,
      em: AGORA - DIA,
    });
  });
  it("vale por 6 meses: 179 dias ainda vale, 181 dias não", () => {
    expect(interpretarEscolha(`sim.${AGORA - 179 * DIA}`, AGORA)?.aceitou).toBe(true);
    expect(interpretarEscolha(`sim.${AGORA - 181 * DIA}`, AGORA)).toBeNull();
    expect(interpretarEscolha(`nao.${AGORA - 181 * DIA}`, AGORA)).toBeNull();
  });
  it("data no futuro não vale", () => {
    expect(interpretarEscolha(`sim.${AGORA + 3 * DIA}`, AGORA)).toBeNull();
  });
  it("valor vazio, sem data ou desconhecido não é escolha", () => {
    expect(interpretarEscolha(null, AGORA)).toBeNull();
    expect(interpretarEscolha("", AGORA)).toBeNull();
    expect(interpretarEscolha("sim", AGORA)).toBeNull();
    expect(interpretarEscolha(`talvez.${AGORA}`, AGORA)).toBeNull();
    expect(interpretarEscolha(`sim.${AGORA}x`, AGORA)).toBeNull();
  });
});

describe("escolha que vem da página de vendas no link (ck)", () => {
  const quando = AGORA - 60_000;
  it("aceite vale para quem acabou de sair da página de vendas", () => {
    const esperado = { aceitou: true, em: seg(quando) * 1000 };
    expect(escolhaDoLink(`?modo=cadastro&ck=1.${seg(quando)}`, LANDING, AGORA)).toEqual(esperado);
    expect(escolhaDoLink(`?ck=1.${seg(quando)}`, "https://agilizaprof.com.br/", AGORA)).toEqual(
      esperado,
    );
  });
  it("aceite num link copiado (sem vir da página de vendas) não vale", () => {
    expect(escolhaDoLink(`?ck=1.${seg(quando)}`, "", AGORA)).toBeNull();
    expect(escolhaDoLink(`?ck=1.${seg(quando)}`, "https://l.instagram.com/", AGORA)).toBeNull();
    expect(
      escolhaDoLink(`?ck=1.${seg(quando)}`, "https://exemplo.com/?x=agilizaprof.com.br", AGORA),
    ).toBeNull();
    expect(
      escolhaDoLink(`?ck=1.${seg(quando)}`, "https://agilizaprof.com.br.exemplo.com/", AGORA),
    ).toBeNull();
  });
  it("recusa vale de qualquer lugar", () => {
    expect(escolhaDoLink(`?ck=0.${seg(quando)}`, "", AGORA)).toEqual({
      aceitou: false,
      em: seg(quando) * 1000,
    });
  });
  it("sem ck, com valor estranho, vencido ou no futuro não é escolha", () => {
    expect(escolhaDoLink("?modo=cadastro", LANDING, AGORA)).toBeNull();
    expect(escolhaDoLink("?ck=1", LANDING, AGORA)).toBeNull();
    expect(escolhaDoLink("?ck=sim", LANDING, AGORA)).toBeNull();
    expect(escolhaDoLink(`?ck=2.${seg(quando)}`, LANDING, AGORA)).toBeNull();
    expect(escolhaDoLink(`?ck=1.${seg(AGORA - 181 * DIA)}`, LANDING, AGORA)).toBeNull();
    expect(escolhaDoLink(`?ck=1.${seg(AGORA + 3 * DIA)}`, LANDING, AGORA)).toBeNull();
  });
});

describe("entre a escolha guardada e a do link, vale a mais recente", () => {
  const antiga = { aceitou: true, em: AGORA - 5 * DIA };
  const nova = { aceitou: false, em: AGORA - DIA };
  it("fica com a mais nova, em qualquer ordem", () => {
    expect(maisRecente(antiga, nova)).toBe(nova);
    expect(maisRecente(nova, antiga)).toBe(nova);
  });
  it("com uma só, fica com ela; sem nenhuma, não há escolha", () => {
    expect(maisRecente(antiga, null)).toBe(antiga);
    expect(maisRecente(null, nova)).toBe(nova);
    expect(maisRecente(null, null)).toBeNull();
  });
});

describe("endereço com código de acesso: nada vai ao Meta enquanto ele estiver ali", () => {
  it("link de confirmação de e-mail e de recuperação de senha (código depois do #)", () => {
    expect(enderecoComCredencial("", "#access_token=abc&refresh_token=def&type=signup")).toBe(true);
    expect(enderecoComCredencial("", "#access_token=abc&type=recovery")).toBe(true);
  });
  it("volta do login e links com código na busca", () => {
    expect(enderecoComCredencial("?code=abc123", "")).toBe(true);
    expect(enderecoComCredencial("?token_hash=abc&type=recovery", "")).toBe(true);
    expect(enderecoComCredencial("?modo=cadastro&token=abc", "")).toBe(true);
  });
  it("endereços comuns do funil passam", () => {
    expect(enderecoComCredencial("", "")).toBe(false);
    expect(
      enderecoComCredencial(
        "?modo=cadastro&lp=1111&utm_source=instagram&fbclid=IwAR0&ck=1.1766847600",
        "",
      ),
    ).toBe(false);
    expect(enderecoComCredencial("?ref=ABC123", "#cookies")).toBe(false);
    expect(enderecoComCredencial("?codigo=ABC123&barcode=1", "")).toBe(false);
  });
});

describe("onde o aviso aparece no app", () => {
  it("nas telas de entrada: login e cadastro, nova senha, termos e privacidade", () => {
    for (const rota of ["/auth", "/auth/", "/reset-password", "/termos", "/privacidade"]) {
      expect(avisoNaRota(rota), rota).toBe(true);
    }
  });
  it("não aparece na volta do login nem nas telas de dentro do app", () => {
    for (const rota of [
      "/",
      "",
      "/auth/callback",
      "/onboarding",
      "/configuracoes",
      "/indicacoes",
      "/pagamento-confirmado-anual",
      "/alunos",
      "/planejamento",
      "/privacidade/outra",
      "/ABC123",
    ]) {
      expect(avisoNaRota(rota), rota).toBe(false);
    }
  });
});

describe("pedido para rever a escolha (botão Preferências de cookies)", () => {
  it("avisa quem está ouvindo, até cancelar", () => {
    const abrir = vi.fn();
    const cancelar = aoPedirPreferencias(abrir);
    pedirPreferencias();
    expect(abrir).toHaveBeenCalledTimes(1);
    cancelar();
    pedirPreferencias();
    expect(abrir).toHaveBeenCalledTimes(1);
  });
});
