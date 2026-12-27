import { describe, expect, it } from "vitest";
import { temProPago } from "./acessoPro";

const agora = new Date("2027-01-10T12:00:00-03:00");
const futuro = "2027-03-13T23:59:59-03:00";
const passado = "2027-01-01T00:00:00-03:00";

describe("temProPago: quem abre cadernos e vídeos", () => {
  it("período grátis (promoção do cadastro) não abre", () => {
    expect(
      temProPago(
        {
          plano: "pro",
          source: "admin_grant",
          status: "active",
          current_period_end: futuro,
          granted_by: null,
        },
        agora,
      ),
    ).toBe(false);
  });
  it("PRO dado por um admin abre enquanto vale", () => {
    const sub = { plano: "pro", source: "admin_grant", status: "active", granted_by: "u-admin" };
    expect(temProPago({ ...sub, current_period_end: futuro }, agora)).toBe(true);
    expect(temProPago({ ...sub, current_period_end: passado }, agora)).toBe(false);
  });
  it("PRO pago pelo Mercado Pago abre, e cancelado vale até o fim do período", () => {
    const sub = { plano: "pro", source: "mercadopago", current_period_end: futuro };
    expect(temProPago({ ...sub, status: "active" }, agora)).toBe(true);
    expect(temProPago({ ...sub, status: "canceled" }, agora)).toBe(true);
    expect(temProPago({ ...sub, status: "canceled", current_period_end: passado }, agora)).toBe(
      false,
    );
    expect(temProPago({ ...sub, status: "paused" }, agora)).toBe(false);
  });
  it("Free ou sem assinatura não abre", () => {
    expect(temProPago(null, agora)).toBe(false);
    expect(temProPago({ plano: "free", source: "signup", status: "active" }, agora)).toBe(false);
  });
});
