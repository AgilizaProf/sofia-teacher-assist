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

export const CAMINHO_INDICE = join(
  raiz,
  "supabase",
  "functions",
  "abrir-ficha",
  "_gerado",
  "indice.ts",
);

/**
 * Uma linha por atividade: [ano, componente, título, tema, ficha de atividades, ficha de conceito].
 * Cada ficha é [arquivo, página inicial, quantas páginas] ou null. Para o WhatsApp
 * contar as prontas e mandar o PDF.
 */
export function atividadesDoCatalogo(cat) {
  const mapa = new Map();
  for (const c of cat.cadernos) {
    const grupo =
      c.etapa === "infantil" || c.tipo === "jogos"
        ? c.arquivo
        : `${c.etapa}|${c.ano}|${c.componente}`;
    for (const f of c.fichas) {
      const chave = `${grupo}#${f.n}`;
      let a = mapa.get(chave);
      if (!a) {
        a = [c.ano, c.componente, f.t ?? "", f.tema ?? c.tema ?? "", null, null];
        mapa.set(chave, a);
      }
      if (c.tipo === "atividades" && f.t) a[2] = f.t;
      if (!a[3] && f.tema) a[3] = f.tema;
      const ficha = f.p ? [c.arquivo, f.p, f.np ?? 1] : null;
      if (c.tipo === "atividades" && ficha && !a[4]) a[4] = ficha;
      if (c.tipo === "conceito" && ficha && !a[5]) a[5] = ficha;
    }
  }
  return [...mapa.values()];
}

export function textoDasAtividades(cat) {
  return (
    "// ARQUIVO GERADO por scripts/gerar-indice-fichas.mjs. Não edite aqui.\n" +
    "// Uma linha por atividade pronta: [ano, componente, título, tema, ficha de atividades, ficha de conceito].\n" +
    "// Ficha: [arquivo, página inicial, quantas páginas] ou null.\n" +
    "export type Ficha = [string, number, number] | null;\n" +
    "export const ATIVIDADES: Array<[string, string, string, string, Ficha, Ficha]> = " +
    JSON.stringify(atividadesDoCatalogo(cat)) +
    ";\n"
  );
}

export const CAMINHO_ATIVIDADES = join(
  raiz,
  "supabase",
  "functions",
  "whatsapp-webhook",
  "_gerado",
  "atividades.ts",
);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cat = JSON.parse(
    readFileSync(join(raiz, "src", "lib", "cadernos", "catalogo.json"), "utf8"),
  );
  mkdirSync(dirname(CAMINHO_INDICE), { recursive: true });
  writeFileSync(CAMINHO_INDICE, textoDoIndice(cat));
  console.log("Índice gerado:", CAMINHO_INDICE);
  mkdirSync(dirname(CAMINHO_ATIVIDADES), { recursive: true });
  writeFileSync(CAMINHO_ATIVIDADES, textoDasAtividades(cat));
  console.log("Atividades geradas:", CAMINHO_ATIVIDADES);
}
