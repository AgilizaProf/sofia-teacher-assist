import { describe, expect, it } from "vitest";
import { aparelho, contaRecemCriada, leituraDaSessao } from "./origemLanding";

const AGORA = Date.parse("2026-12-27T15:00:00Z");
const ha = (min: number) => new Date(AGORA - min * 60_000).toISOString();

describe("conta recém-criada (primeiro login)", () => {
  it("Google: criada e logada no mesmo instante", () => {
    const u = { created_at: ha(0), email_confirmed_at: ha(0), last_sign_in_at: ha(0) };
    expect(contaRecemCriada(u, AGORA)).toBe(true);
  });
  it("vale mesmo com o relógio do aparelho errado em meia hora", () => {
    const u = { created_at: ha(0), email_confirmed_at: ha(0), last_sign_in_at: ha(0) };
    expect(contaRecemCriada(u, AGORA - 30 * 60_000)).toBe(true);
    expect(contaRecemCriada(u, AGORA + 30 * 60_000)).toBe(true);
  });
  it("e-mail: confirmou duas horas depois de se cadastrar", () => {
    const u = { created_at: ha(125), email_confirmed_at: ha(1), last_sign_in_at: ha(1) };
    expect(contaRecemCriada(u, AGORA)).toBe(true);
  });
  it("e-mail: confirmou em quatro minutos", () => {
    const u = { created_at: ha(4), email_confirmed_at: ha(0), last_sign_in_at: ha(0) };
    expect(contaRecemCriada(u, AGORA)).toBe(true);
  });
  it("login de volta, horas depois, não é conta nova", () => {
    const u = { created_at: ha(180), email_confirmed_at: ha(180), last_sign_in_at: ha(0) };
    expect(contaRecemCriada(u, AGORA)).toBe(false);
  });
  it("conta antiga que nunca saiu não vira nova", () => {
    const u = {
      created_at: ha(90 * 1440),
      email_confirmed_at: ha(90 * 1440),
      last_sign_in_at: ha(90 * 1440),
    };
    expect(contaRecemCriada(u, AGORA)).toBe(false);
  });
  it("conta antiga que só confirmou o e-mail agora não vira nova", () => {
    const u = { created_at: ha(60 * 1440), email_confirmed_at: ha(0), last_sign_in_at: ha(0) };
    expect(contaRecemCriada(u, AGORA)).toBe(false);
  });
  it("sem o horário do último login, vale a regra dos 5 minutos", () => {
    expect(contaRecemCriada({ created_at: ha(3) }, AGORA)).toBe(true);
    expect(contaRecemCriada({ created_at: ha(8) }, AGORA)).toBe(false);
  });
  it("sem usuário ou sem data não é conta nova", () => {
    expect(contaRecemCriada(null, AGORA)).toBe(false);
    expect(contaRecemCriada({}, AGORA)).toBe(false);
    expect(contaRecemCriada({ created_at: "data ruim" }, AGORA)).toBe(false);
  });
});

describe("o que o aviso de sessão do Supabase significa para a medição", () => {
  it("login feito agora: SIGNED_IN de quem não era o usuário desta aba", () => {
    expect(leituraDaSessao("SIGNED_IN", "ana", null)).toBe("entrou");
    expect(leituraDaSessao("SIGNED_IN", "ana", "bia")).toBe("entrou");
  });
  it("SIGNED_IN repetido do mesmo usuário (a aba voltou ao foco) não conta de novo", () => {
    expect(leituraDaSessao("SIGNED_IN", "ana", "ana")).toBeNull();
  });
  it("sessão que ficou pronta antes de o app começar a ouvir (volta do Google, link de confirmação)", () => {
    expect(leituraDaSessao("INITIAL_SESSION", "ana", null)).toBe("ja-estava");
  });
  it("vale mesmo quando o app já sabia quem era o usuário ao receber o aviso", () => {
    expect(leituraDaSessao("INITIAL_SESSION", "ana", "ana")).toBe("ja-estava");
  });
  it("sem usuário não há o que contar", () => {
    expect(leituraDaSessao("INITIAL_SESSION", null, null)).toBeNull();
    expect(leituraDaSessao("SIGNED_IN", null, "ana")).toBeNull();
  });
  it("renovação de token, troca de dados, nova senha e saída não contam", () => {
    for (const aviso of ["TOKEN_REFRESHED", "USER_UPDATED", "PASSWORD_RECOVERY", "SIGNED_OUT"]) {
      expect(leituraDaSessao(aviso, "ana", null)).toBeNull();
      expect(leituraDaSessao(aviso, "ana", "ana")).toBeNull();
    }
  });
});

describe("aparelho, sistema e navegador", () => {
  it("iPhone é iOS, não macOS", () => {
    const ua =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
    expect(aparelho(ua)).toEqual({ dispositivo: "celular", sistema: "iOS", navegador: "Safari" });
  });
  it("reconhece o navegador de dentro do Instagram e do Facebook", () => {
    const ig =
      "Mozilla/5.0 (Linux; Android 13; SM-A546E Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Instagram 340.0.0.25.110 Android";
    const fb =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.30.109]";
    expect(aparelho(ig)).toEqual({
      dispositivo: "celular",
      sistema: "Android",
      navegador: "Instagram",
    });
    expect(aparelho(fb)).toEqual({ dispositivo: "celular", sistema: "iOS", navegador: "Facebook" });
  });
  it("computador com Chrome e com Edge", () => {
    const chrome =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    expect(aparelho(chrome)).toEqual({
      dispositivo: "computador",
      sistema: "Windows",
      navegador: "Chrome",
    });
    expect(aparelho(chrome + " Edg/126.0.0.0").navegador).toBe("Edge");
  });
});
