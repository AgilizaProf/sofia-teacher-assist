// BNCC oficial no chat da Sofia.
//
// No teste como professora nova (21/12/2026), o chat citava códigos certos
// com a descrição errada (ex.: EF03LP03 descrito como "ler narrativas", quando
// a BNCC diz "dígrafos lh, nh, ch") e escolhia códigos fora do tema. As
// funções que geram planos já recebem a lista oficial (bnccOficial.ts); aqui o
// chat passa a receber o mesmo: o texto literal dos códigos que a professora
// citou e as habilidades oficiais do ano do pedido, para escolher da lista em
// vez de lembrar de cabeça.

import {
  ehEducacaoInfantil,
  habilidadesDoAno,
  listaParaPrompt,
  textoOficial,
} from "../../../supabase/functions/_shared/bnccOficial.ts";

const CODIGO_RE = /\bE[FI]\d{2}[A-Z]{2}\d{2}\b/gi;

/** Códigos BNCC citados no texto (sem repetir, em maiúsculas). */
export function codigosCitados(texto: string): string[] {
  const achados = (texto || "").match(CODIGO_RE) ?? [];
  return [...new Set(achados.map((c) => c.toUpperCase()))];
}

function norm(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const ORDINAIS: Record<string, number> = {
  primeiro: 1,
  segundo: 2,
  terceiro: 3,
  quarto: 4,
  quinto: 5,
  sexto: 6,
  setimo: 7,
  oitavo: 8,
  nono: 9,
};

/**
 * Ano do pedido: primeiro o que a professora escreveu ("4º ano", "quarto
 * ano", "pré II"); se não houver, o da turma do contexto.
 * Devolve no formato que bnccOficial entende ("4º ano" ou "Pré II"), ou "".
 */
export function anoDoPedido(...fontes: Array<string | undefined>): string {
  for (const fonte of fontes) {
    const t = norm(fonte || "");
    if (!t) continue;
    const m = t.match(/\b([1-9])\s*(?:º|°|o|a|ª)?\s*ano\b/);
    if (m) return `${m[1]}º ano`;
    const o = t.match(
      /\b(primeiro|segundo|terceiro|quarto|quinto|sexto|setimo|oitavo|nono)\s+ano\b/,
    );
    if (o) return `${ORDINAIS[o[1]]}º ano`;
    if (/\bpre\s*(i|ii|1|2|escola)\b|\bpre-escola\b/.test(t)) return "Pré-escola";
    if (/\bcreche\b|\bmaternal\b|\bbercario\b/.test(t)) return "Creche";
    if (/educacao infantil/.test(t)) return "Pré-escola";
  }
  return "";
}

const COMPONENTES: Array<[string, RegExp]> = [
  [
    "Língua Portuguesa",
    /portugu|leitura|escrita|alfabetiz|texto|ortograf|gramatic|produ[cç][aã]o textual|silab|letra/,
  ],
  [
    "Matemática",
    /matemat|fra[cç]|numer|soma|adi[cç]|subtra|multiplic|divis|geometr|medida|tabuada|problema/,
  ],
  [
    "Ciências",
    /ciencia|sistema solar|planeta|corpo humano|animais|plantas|agua|meio ambiente|seres vivos/,
  ],
  ["História", /historia/],
  ["Geografia", /geografia|mapa|paisagem|bairro|municipio/],
  ["Arte", /\barte\b|artes|musica|danca|teatro|pintura/],
  ["Educação Física", /educacao fisica|esporte|brincadeiras e jogos|ginastica/],
];

/** Componentes do pedido, pelo que a professora escreveu. Vazio = não deu para saber. */
export function componentesDoPedido(texto: string): string[] {
  const t = norm(texto);
  return COMPONENTES.filter(([, re]) => re.test(t)).map(([nome]) => nome);
}

const PEDE_BNCC = /\bbncc\b|habilidade|c[oó]digo/i;

/**
 * Bloco extra para o prompt do chat, ou "" quando o pedido não precisa.
 * - Códigos citados pela professora: texto oficial de cada um (ou aviso de
 *   que não existe na BNCC).
 * - Pedido de documento (plano, atividade, parecer...) ou sobre a BNCC: lista
 *   oficial das habilidades do ano, para a Sofia escolher dali.
 */
export function blocoBnccDoChat(opts: {
  ultimaMensagem: string;
  pedidoDeDocumento: boolean;
  contexto?: string;
}): string {
  const texto = opts.ultimaMensagem || "";
  const partes: string[] = [];

  const citados = codigosCitados(texto);
  if (citados.length) {
    const linhas = citados.slice(0, 12).map((c) => {
      const oficial = textoOficial(c);
      return oficial ? `${c}: ${oficial}` : `${c}: este código NÃO existe na BNCC.`;
    });
    partes.push(
      "TEXTO OFICIAL DOS CÓDIGOS BNCC CITADOS NA MENSAGEM (copie literalmente; não reescreva nem invente outro texto):",
      ...linhas,
    );
  }

  if (opts.pedidoDeDocumento || PEDE_BNCC.test(texto)) {
    const ano = anoDoPedido(texto, opts.contexto);
    if (ano) {
      const comps = componentesDoPedido(texto);
      const limite = comps.length ? 80 : 140;
      const habs = habilidadesDoAno(ano, comps, limite);
      if (habs.length) {
        const rotulo = ehEducacaoInfantil(ano)
          ? "OBJETIVOS DE APRENDIZAGEM DA BNCC"
          : "HABILIDADES OFICIAIS DA BNCC";
        partes.push(
          "",
          `${rotulo} PARA ${ano.toUpperCase()}${comps.length ? ` (${comps.join(", ")})` : ""}:`,
          listaParaPrompt(habs),
          "",
          'REGRA DA BNCC NESTA RESPOSTA: ao citar habilidades, use SOMENTE códigos desta lista (ou os citados acima), escolha os que combinam de fato com o tema e copie a descrição exatamente como está aqui. Se o pedido for de outro ano que não está na lista, cite a habilidade pela descrição e marque "(confira o código na BNCC)".',
        );
      }
    }
  }

  return partes.join("\n").trim();
}
