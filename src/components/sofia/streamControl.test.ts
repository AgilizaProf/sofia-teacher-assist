import { describe, it, expect } from "vitest";
import {
  comControle,
  motivoDaFalhaDoChat,
  SofiaCanceladaError,
  SofiaTempoEsgotadoError,
} from "./streamControl";

async function* lento(pausas: number[]) {
  for (const [i, ms] of pausas.entries()) {
    await new Promise((r) => setTimeout(r, ms));
    yield i;
  }
}

async function coletar(it: AsyncIterable<number>) {
  const out: number[] = [];
  for await (const v of it) out.push(v);
  return out;
}

describe("comControle (N7)", () => {
  it("passa os pedaços normalmente", async () => {
    const c = new AbortController();
    expect(
      await coletar(comControle(lento([1, 1, 1]), { signal: c.signal, tempoLimiteMs: 200 })),
    ).toEqual([0, 1, 2]);
  });

  it("tempo limite sem dados", async () => {
    const c = new AbortController();
    await expect(
      coletar(comControle(lento([1, 300]), { signal: c.signal, tempoLimiteMs: 50 })),
    ).rejects.toBeInstanceOf(SofiaTempoEsgotadoError);
  });

  it("Parar interrompe na hora", async () => {
    const c = new AbortController();
    setTimeout(() => c.abort(), 20);
    const t0 = Date.now();
    await expect(
      coletar(comControle(lento([1, 1000]), { signal: c.signal, tempoLimiteMs: 5000 })),
    ).rejects.toBeInstanceOf(SofiaCanceladaError);
    expect(Date.now() - t0).toBeLessThan(500);
  });
});

// O registro de uso anota por que a conversa não deu certo, em uma palavra.
describe("motivoDaFalhaDoChat", () => {
  const erro = (status?: number) => Object.assign(new Error("Texto Solto"), { status });

  it("dá o motivo pelo que o servidor respondeu", () => {
    expect(motivoDaFalhaDoChat(erro(402), true)).toBe("sem_creditos");
    expect(motivoDaFalhaDoChat(erro(429), true)).toBe("muitos_pedidos");
    expect(motivoDaFalhaDoChat(erro(401), true)).toBe("sessao");
    expect(motivoDaFalhaDoChat(erro(504), true)).toBe("tempo");
    expect(motivoDaFalhaDoChat(erro(500), true)).toBe("servidor");
  });

  it("resposta que não chegou a tempo é 'tempo'", () => {
    expect(motivoDaFalhaDoChat(new SofiaTempoEsgotadoError(), true)).toBe("tempo");
  });

  it("sem resposta do servidor: sem internet é 'rede'; com internet é 'servidor'", () => {
    expect(motivoDaFalhaDoChat(erro(), false)).toBe("rede");
    expect(motivoDaFalhaDoChat(erro(), true)).toBe("servidor");
    expect(motivoDaFalhaDoChat("qualquer coisa", true)).toBe("servidor");
    expect(motivoDaFalhaDoChat(null, true)).toBe("servidor");
  });

  it("nunca devolve o texto do erro", () => {
    for (const e of [erro(402), erro(), new SofiaTempoEsgotadoError(), "Texto Solto"]) {
      expect(motivoDaFalhaDoChat(e, true)).toMatch(/^[a-z_]+$/);
    }
  });
});
