import { describe, expect, it } from "vitest";
import { linkWhatsappSofia, numeroFormatado } from "./numero";

describe("número do WhatsApp da Sofia", () => {
  it("formata celular e fixo com DDD", () => {
    expect(numeroFormatado("5521999991234")).toBe("(21) 99999-1234");
    expect(numeroFormatado("552133331234")).toBe("(21) 3333-1234");
  });
  it("monta o link do wa.me só com dígitos", () => {
    expect(linkWhatsappSofia("+55 (21) 99999-1234")).toBe("https://wa.me/5521999991234");
  });
});
