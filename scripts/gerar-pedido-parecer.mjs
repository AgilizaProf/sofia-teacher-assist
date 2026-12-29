#!/usr/bin/env node
// Empacota src/lib/pareceres/paraOWhatsapp.ts (a montagem do parecer que a
// tela de Pareceres usa) num arquivo só, para o WhatsApp da Sofia montar o
// parecer com o MESMO código do app.
//
// Uso, sempre que a montagem (ou o que ela importa) mudar:
//   node scripts/gerar-pedido-parecer.mjs
// (o teste src/lib/pareceres/pedidoDoParecer.test.ts falha se esquecer).
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SAIDA = join(raiz, "supabase/functions/_shared/_gerado/pedido-parecer.js");

export async function empacotar() {
  const r = await build({
    entryPoints: [join(raiz, "src/lib/pareceres/paraOWhatsapp.ts")],
    bundle: true,
    write: false,
    format: "esm",
    platform: "neutral",
    target: "es2022",
    alias: { "@": join(raiz, "src") },
    legalComments: "none",
    logLevel: "silent",
  });
  return (
    "// ARQUIVO GERADO por scripts/gerar-pedido-parecer.mjs a partir de\n" +
    "// src/lib/pareceres/paraOWhatsapp.ts. Não edite aqui.\n" +
    "// deno-lint-ignore-file\n" +
    "// @ts-nocheck\n" +
    r.outputFiles[0].text
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(SAIDA, await empacotar());
  console.log("ok:", SAIDA);
}
