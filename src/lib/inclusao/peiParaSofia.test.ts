import { describe, expect, it } from "vitest";
import { resumoDoPeiParaSofia } from "@/components/inclusao/PEIFormModal";

describe("resumoDoPeiParaSofia: o PEI que vai nos pedidos à Sofia", () => {
  it("PEI só com o que veio do cadastro (diagnóstico, CID e série) não é PEI", () => {
    expect(
      resumoDoPeiParaSofia({
        diagnostico: "TEA",
        cid: "F84.0",
        serie: "3º Ano EF",
        atualizadoEm: "2026-12-30T12:00:00.000Z",
      }),
    ).toBe("");
  });

  it("sem PEI, nada vai", () => {
    expect(resumoDoPeiParaSofia(null)).toBe("");
    expect(resumoDoPeiParaSofia({})).toBe("");
  });

  it("PEI com algo escrito pela professora vai inteiro, com o diagnóstico", () => {
    const texto = resumoDoPeiParaSofia({
      diagnostico: "TEA",
      cid: "F84.0",
      potencialidades: "Memória visual muito boa.",
    });
    expect(texto).toContain("Diagnóstico: TEA (CID F84.0)");
    expect(texto).toContain("Memória visual muito boa.");
  });
});
