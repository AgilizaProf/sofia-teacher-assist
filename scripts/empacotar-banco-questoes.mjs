#!/usr/bin/env node
// Empacota o banco de questões (o arquivo .bin, gzip do JSON) dentro das edge
// functions banco-questoes-1, -2 e -3, que só entregam para quem está logado.
//
// Por que: o banco tem as 52 mil questões com gabarito. Em
// public/ferramentas/dados/ qualquer pessoa baixava o arquivo sem login, só
// sabendo o endereço. Agora ele não fica mais no site.
//
// Por que em partes: uma função publicada tem limite de tamanho, e o banco
// inteiro (em base64) passa dele. Cada parte fica bem abaixo do limite.
//
// Uso, sempre que o banco mudar:
//   node scripts/empacotar-banco-questoes.mjs caminho/para/banco-<versao>.bin
// e troque VERSAO_BANCO em public/ferramentas/questoes.html pelo mesmo
// <versao> (é o que faz os aparelhos baixarem o banco novo em vez de usar a
// cópia guardada).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PARTES = 3; // mesmo número que PARTES_BANCO em src/pages/Ferramenta.tsx

const arquivo = process.argv[2];
if (!arquivo) {
  console.error("Uso: node scripts/empacotar-banco-questoes.mjs caminho/para/banco-<versao>.bin");
  process.exit(1);
}
const versao = basename(arquivo).replace(/^banco-/, "").replace(/\.bin$/, "");
const bytes = readFileSync(arquivo);
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const tamanho = Math.ceil(bytes.length / PARTES);

for (let n = 1; n <= PARTES; n++) {
  const pedaco = bytes.subarray((n - 1) * tamanho, n * tamanho);
  const pasta = join(raiz, "supabase", "functions", `banco-questoes-${n}`);
  mkdirSync(join(pasta, "_gerado"), { recursive: true });
  const ts =
    "// ARQUIVO GERADO por scripts/empacotar-banco-questoes.mjs. Não edite aqui.\n" +
    `export const VERSAO = ${JSON.stringify(versao)};\n` +
    `export const PARTE_BASE64 = ${JSON.stringify(pedaco.toString("base64"))};\n`;
  writeFileSync(join(pasta, "_gerado", "parte.ts"), ts);
  writeFileSync(
    join(pasta, "index.ts"),
    `// Parte ${n} de ${PARTES} do banco de questões. Veja _shared/banco-questoes.ts.\n` +
      `import { servirParteDoBanco } from "../_shared/banco-questoes.ts";\n` +
      `import { PARTE_BASE64, VERSAO } from "./_gerado/parte.ts";\n\n` +
      `servirParteDoBanco(PARTE_BASE64, VERSAO, "${n}/${PARTES}");\n`,
  );
  console.log(`parte ${n}: ${(pedaco.length / 1e6).toFixed(2)} MB (${(ts.length / 1e6).toFixed(2)} MB no arquivo gerado)`);
}
console.log(`banco ${versao}: ${(bytes.length / 1e6).toFixed(1)} MB em ${PARTES} partes`);
