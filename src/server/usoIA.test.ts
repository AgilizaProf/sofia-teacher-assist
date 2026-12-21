import { describe, it, expect } from "vitest";
import { caracteresEnviados, custoBrl, estimarTokens, lerUso } from "./usoIA";

describe("uso de IA do chat", () => {
  it("lê o usage do provedor", () => {
    expect(lerUso({ usage: { prompt_tokens: 7500, completion_tokens: 600 } })).toEqual({
      entrada: 7500,
      saida: 600,
    });
    expect(lerUso({ choices: [] })).toBeNull();
    expect(lerUso({ usage: { prompt_tokens: 0, completion_tokens: 0 } })).toBeNull();
  });

  it("calcula o custo do Flash-Lite em reais", () => {
    // 1M de entrada (US$ 0,10) + 1M de saída (US$ 0,40) = US$ 0,50 × 5,3
    expect(custoBrl("google/gemini-2.5-flash-lite", 1_000_000, 1_000_000)).toBeCloseTo(2.65, 5);
  });

  it("estima pelo tamanho do texto, com imagem", () => {
    expect(estimarTokens(4000)).toBe(1000);
    expect(
      caracteresEnviados([
        { content: "abcd" },
        { content: [{ type: "text", text: "ab" }, { type: "image_url" }] },
      ]),
    ).toBe(4 + 2 + 258 * 4);
  });
});

import { creditosPeloCusto } from "@/lib/creditos/policy";

describe("créditos do chat pelo custo real", () => {
  it("arredonda para cima, no mínimo 1", () => {
    expect(creditosPeloCusto(0)).toBe(1);
    expect(creditosPeloCusto(0.001)).toBe(1);
    expect(creditosPeloCusto(0.00277)).toBe(1);
    expect(creditosPeloCusto(0.003)).toBe(2);
    // ~6,5 mil tokens de entrada + 2 mil de saída no Flash-Lite ≈ R$ 0,0077 → 3 créditos
    expect(creditosPeloCusto(custoBrl("google/gemini-2.5-flash-lite", 6500, 2000))).toBe(3);
  });
});
