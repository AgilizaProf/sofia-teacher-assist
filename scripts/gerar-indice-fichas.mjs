#!/usr/bin/env node
// Gera o índice que a função abrir-ficha usa para saber em que páginas de
// cada caderno fica cada ficha. A fonte é src/lib/cadernos/catalogo.json.
//
// Uso, sempre que o catálogo mudar:
//   node scripts/gerar-indice-fichas.mjs
// (o teste src/lib/cadernos/indice-fichas.test.ts falha se esquecer).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");

/** arquivo -> { página inicial: quantas páginas }. */
export function indiceDoCatalogo(cat) {
  const indice = {};
  for (const c of cat.cadernos) {
    const fichas = {};
    for (const f of c.fichas) {
      if (!f.p) continue;
      fichas[f.p] = Math.max(fichas[f.p] ?? 1, f.np ?? 1);
    }
    indice[c.arquivo] = fichas;
  }
  return indice;
}

export function textoDoIndice(cat) {
  return (
    "// ARQUIVO GERADO por scripts/gerar-indice-fichas.mjs. Não edite aqui.\n" +
    `export const VERSAO = ${JSON.stringify(cat.versao)};\n` +
    "// arquivo -> { página onde a ficha começa: quantas páginas ela tem }\n" +
    "export const INDICE: Record<string, Record<string, number>> = " +
    JSON.stringify(indiceDoCatalogo(cat)) +
    ";\n"
  );
}

export const CAMINHO_INDICE = join(raiz, "supabase", "functions", "abrir-ficha", "_gerado", "indice.ts");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cat = JSON.parse(readFileSync(join(raiz, "src", "lib", "cadernos", "catalogo.json"), "utf8"));
  mkdirSync(dirname(CAMINHO_INDICE), { recursive: true });
  writeFileSync(CAMINHO_INDICE, textoDoIndice(cat));
  console.log("Índice gerado:", CAMINHO_INDICE);
}
