import { afterEach, describe, expect, it, vi } from "vitest";
import { clearLocalAppData, limpezasFeitas } from "./clearLocalData";

/** Um navegador de mentira, só com o armazenamento do aparelho. */
function navegador(inicial: Record<string, string>) {
  const tudo = new Map(Object.entries(inicial));
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return tudo.size;
      },
      key: (i: number) => [...tudo.keys()][i] ?? null,
      getItem: (k: string) => tudo.get(k) ?? null,
      setItem: (k: string, v: string) => void tudo.set(k, v),
      removeItem: (k: string) => void tudo.delete(k),
    },
  });
  return tudo;
}

afterEach(() => vi.unstubAllGlobals());

describe("clearLocalAppData", () => {
  it("apaga do aparelho tudo o que é do app e deixa o resto", () => {
    const tudo = navegador({
      "aprof:inc_reg": "{}",
      "aprof:inc_reg:pend": "conta-da-ana",
      agp_cookies: "{}",
    });
    clearLocalAppData();
    expect([...tudo.keys()]).toEqual(["agp_cookies"]);
  });

  it("conta cada limpeza, para quem estava no meio de um envio saber que o aparelho foi limpo", () => {
    navegador({});
    const antes = limpezasFeitas();
    clearLocalAppData();
    expect(limpezasFeitas()).toBe(antes + 1);
  });
});
