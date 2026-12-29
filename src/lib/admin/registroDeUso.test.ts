import { describe, expect, it } from "vitest";
import { detalhesDoPedido, parteRepetida } from "./registroDeUso";

describe("registro de uso das telas", () => {
  it("a mesma parte da tela, aberta de novo em seguida, conta uma vez só", () => {
    const antes = { parte: "planejar.m1", em: 10_000 };
    expect(parteRepetida(antes, "planejar.m1", 10_400)).toBe(true);
    expect(parteRepetida(antes, "planejar.m1", 11_999)).toBe(true);
  });

  it("outra parte, ou a mesma depois de um tempo, conta de novo", () => {
    const antes = { parte: "planejar.m1", em: 10_000 };
    expect(parteRepetida(antes, "planejar.m4", 10_400)).toBe(false);
    expect(parteRepetida(antes, "planejar.m1", 12_000)).toBe(false);
    expect(parteRepetida(null, "planejar.m1", 10_000)).toBe(false);
  });

  it("do pedido à Sofia, vai o nome da ferramenta, se deu certo, o motivo e o tempo", () => {
    expect(detalhesDoPedido({ ferramenta: "parecer", ok: true, ms: 4200 })).toEqual({
      ferramenta: "parecer",
      ok: true,
      ms: 4200,
    });
    expect(
      detalhesDoPedido({ ferramenta: "parecer", ok: false, erro: "sem_creditos", ms: 310 }),
    ).toEqual({ ferramenta: "parecer", ok: false, erro: "sem_creditos", ms: 310 });
  });
});
