import { describe, it, expect } from "vitest";
import { caracteresEnviados, custoBrl, estimarTokens, lerUso } from "./usoIA";

describe("uso de IA do chat", () => {
  it("lê o usage do provedor", () => {
    expect(lerUso({ usage: { prompt_tokens: 7500, completion_tokens: 600 } })).toEqual({
      entrada: 7500,
      saida: 600,
      emCache: 0,
    });
    expect(lerUso({ choices: [] })).toBeNull();
    expect(lerUso({ usage: { prompt_tokens: 0, completion_tokens: 0 } })).toBeNull();
  });

  it("conta o raciocínio do modelo como saída (ele só aparece no total)", () => {
    // Exemplo real do Gemini: 758 de entrada, 102 de resposta e 865 de raciocínio.
    expect(
      lerUso({ usage: { prompt_tokens: 758, completion_tokens: 102, total_tokens: 1725 } }),
    ).toEqual({ entrada: 758, saida: 967, emCache: 0 });
    // Sem raciocínio, o total é a soma: nada muda.
    expect(
      lerUso({ usage: { prompt_tokens: 7500, completion_tokens: 600, total_tokens: 8100 } }),
    ).toEqual({ entrada: 7500, saida: 600, emCache: 0 });
  });

  it("lê a parte da entrada que veio do cache, sem passar da entrada", () => {
    const uso = (cached_tokens: unknown) =>
      lerUso({
        usage: {
          prompt_tokens: 7000,
          completion_tokens: 100,
          prompt_tokens_details: { cached_tokens },
        },
      });
    expect(uso(5500)?.emCache).toBe(5500);
    expect(uso(9000)?.emCache).toBe(7000);
    expect(uso(-3)?.emCache).toBe(0);
    expect(uso("x")?.emCache).toBe(0);
    expect(
      lerUso({
        usage: { prompt_tokens: 7000, completion_tokens: 100, prompt_tokens_details: null },
      }),
    ).toEqual({ entrada: 7000, saida: 100, emCache: 0 });
  });

  it("cobra a entrada em cache a 10% do preço", () => {
    // Flash-Lite: 1M de entrada, tudo em cache = US$ 0,01 × 5,3
    expect(custoBrl("google/gemini-2.5-flash-lite", 1_000_000, 0, 1_000_000)).toBeCloseTo(0.053, 5);
    // Metade em cache: 0,5M × 0,10 + 0,5M × 0,01 = US$ 0,055 × 5,3
    expect(custoBrl("google/gemini-2.5-flash-lite", 1_000_000, 0, 500_000)).toBeCloseTo(0.2915, 5);
    // Cache maior que a entrada não deixa o custo negativo.
    expect(custoBrl("google/gemini-2.5-flash-lite", 1000, 0, 5000)).toBeCloseTo(0.000053, 6);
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
