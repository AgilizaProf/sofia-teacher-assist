import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import catalogoJson from "./catalogo.json";
import {
  CAMINHO_ATIVIDADES,
  CAMINHO_INDICE,
  textoDasAtividades,
  textoDoIndice,
  // @ts-expect-error script em .mjs, sem tipos
} from "../../../scripts/gerar-indice-fichas.mjs";

// A função abrir-ficha (Supabase) tem uma cópia resumida do catálogo: em que
// páginas de cada caderno fica cada ficha. Se o catálogo mudar e o índice não,
// a professora abre a página errada. Este teste falha quando isso acontece.
describe("índice das fichas (função abrir-ficha)", () => {
  it("está igual ao catálogo (rode: node scripts/gerar-indice-fichas.mjs)", () => {
    expect(readFileSync(CAMINHO_INDICE, "utf8")).toBe(textoDoIndice(catalogoJson));
  });
  it("a lista de atividades do WhatsApp está igual ao catálogo", () => {
    expect(readFileSync(CAMINHO_ATIVIDADES, "utf8")).toBe(textoDasAtividades(catalogoJson));
  });
});
