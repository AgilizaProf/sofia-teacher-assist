import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CUSTOS } from "./policy";

// As funções do Supabase (Deno) têm uma cópia da tabela de créditos em
// supabase/functions/_shared/cobranca.ts. O app mostra os preços de
// src/lib/creditos/policy.ts. Se as duas divergirem, a professora vê um preço
// e paga outro. Este teste falha quando isso acontece.
function custosDasFuncoes(): Record<string, number> {
  const arquivo = resolve(process.cwd(), "supabase/functions/_shared/cobranca.ts");
  const texto = readFileSync(arquivo, "utf8");
  const bloco = /export const CUSTOS = \{([\s\S]*?)\} as const;/.exec(texto);
  if (!bloco) throw new Error("Não achei CUSTOS em cobranca.ts");
  const custos: Record<string, number> = {};
  for (const m of bloco[1].matchAll(/^\s*(\w+):\s*(\d+)\s*,/gm)) custos[m[1]] = Number(m[2]);
  return custos;
}

describe("tabela de créditos", () => {
  it("as funções do Supabase cobram o mesmo que o app mostra", () => {
    const funcoes = custosDasFuncoes();
    expect(Object.keys(funcoes).length).toBeGreaterThan(0);
    for (const [chave, valor] of Object.entries(funcoes)) {
      expect(CUSTOS, `chave ${chave} não existe em policy.ts`).toHaveProperty(chave);
      expect(valor, `preço de ${chave}`).toBe(CUSTOS[chave as keyof typeof CUSTOS]);
    }
  });
});
