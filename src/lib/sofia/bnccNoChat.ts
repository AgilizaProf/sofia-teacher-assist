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
  type Habilidade,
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
    /portugu|leitura|escrita|alfabetiz|letramento|\btextos?\b|ortograf|gramatic|producao textual|\bsilab|\bletras?\b/,
  ],
  [
    "Matemática",
    /matemat|\bfrac|\bnumer|\bsoma|\badic|\bsubtra|\bmultiplic|\bdivis|geometr|\bmedidas?\b|tabuada|problema|\bequac|algebr|porcentag|perimetro|probabilidad|estatistic/,
  ],
  [
    "Ciências",
    /\bciencias?\b|sistema solar|\bplanetas?\b|corpo humano|\banimais\b|\bplantas?\b|\bagua\b|meio ambiente|seres vivos/,
  ],
  ["História", /\bhistoria\b/],
  ["Geografia", /geografia|\bmapas?\b|paisagem|\bbairro|municipio/],
  ["Arte", /\bartes?\b|\bmusica|\bdanca|\bteatro|\bpintura/],
  ["Educação Física", /educacao fisica|\besportes?\b|brincadeiras e jogos|ginastica/],
];

/** O que a professora escreveu, sem o "[Contexto: Turma …]" que a página inicial acrescenta. */
function semContexto(texto: string): string {
  return (texto || "").replace(/\[Contexto:[\s\S]*?\]/g, " ");
}

/** Componentes do pedido, pelo que a professora escreveu. Vazio = não deu para saber. */
export function componentesDoPedido(texto: string): string[] {
  const t = norm(semContexto(texto));
  return COMPONENTES.filter(([, re]) => re.test(t)).map(([nome]) => nome);
}

/**
 * Tamanho máximo da lista do ano dentro do pedido à IA. Antes iam até 140
 * habilidades na ordem do arquivo: do 6º ao 9º ano eram 50 mil caracteres
 * (mais que o dobro de todas as regras da Sofia) só de Língua Portuguesa e
 * Arte, sem nenhuma de História ou Ciências. Agora vão as que falam do
 * assunto e um pouco de cada componente.
 */
export const LISTA_MAX_ITENS = 40;
export const LISTA_MAX_CHARS = 9000;
/** Quanto da lista pode ficar com as habilidades que falam do assunto do pedido. */
const VAGAS_DO_ASSUNTO = 25;
const PARTE_DO_ASSUNTO = 0.6;

/** Palavras do pedido que não dizem o assunto. */
const VAZIAS = new Set(
  (
    "para com uma uns umas que por sobre como mais dos das nos nas aos pelo pela esse essa isso este esta " +
    "quero queria preciso crie criar faca fazer gere gerar monte montar atividade atividades exercicio " +
    "exercicios aula aulas plano turma alunos aluno ano anos ensino fundamental iniciais finais infantil " +
    "medio imprimir gabarito sofia favor pode poderia tema assunto trabalhar ensinar primeiro segundo " +
    "terceiro quarto quinto sexto setimo oitavo nono minutos sequencia didatica prova avaliacao simulado " +
    "projeto roteiro lista questoes rubrica adapte adaptar adaptacao ideias planejamento bimestre semana " +
    "inicio final contexto"
  ).split(" "),
);

/** Tira o plural: "frações" e "fração", "animais" e "animal", "imagens" e "imagem". */
function raiz(p: string): string {
  if (p.length <= 4) return p;
  return p
    .replace(/(oes|aes)$/, "ao")
    .replace(/ais$/, "al")
    .replace(/ns$/, "m")
    .replace(/(es|s)$/, "");
}

function palavras(texto: string): string[] {
  return norm(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(raiz);
}

/** Palavras do assunto do pedido (sem acento, sem plural, sem repetir). */
function termosDoPedido(pedido: string): string[] {
  return [
    ...new Set(
      norm(semContexto(pedido))
        .split(/[^a-z0-9]+/)
        .filter((p) => p.length > 3 && !VAZIAS.has(p))
        .map(raiz),
    ),
  ];
}

const tamanhoNaLista = (h: Habilidade) => h.codigo.length + 2 + h.descricao.length + 1;

/**
 * Escolhe o que vai no pedido à IA quando a lista do ano é grande demais.
 * 1) As habilidades que falam do assunto do pedido, as mais específicas
 *    primeiro: palavra rara vale mais, e palavra que aparece em mais de 30% das
 *    habilidades ("textos" em Língua Portuguesa) não conta.
 * 2) Em rodízio, um pouco de cada grupo do código (EF15LP, EF35LP, EF03LP,
 *    EF03MA...): cada grupo é um componente em uma faixa de anos, então entram
 *    todos os componentes e, em Língua Portuguesa, também as habilidades só
 *    daquele ano. Assim a Sofia tem de onde escolher mesmo quando o pedido não
 *    usa as palavras da BNCC.
 * `parcial` avisa que houve corte.
 */
export function escolherHabilidades(
  todas: Habilidade[],
  pedido: string,
): { habs: Habilidade[]; parcial: boolean } {
  const total = todas.reduce((soma, h) => soma + tamanhoNaLista(h), 0);
  if (todas.length <= LISTA_MAX_ITENS && total <= LISTA_MAX_CHARS)
    return { habs: todas, parcial: false };

  const doTexto = todas.map((h) => new Set(palavras(h.descricao)));
  const peso = new Map<string, number>();
  for (const termo of termosDoPedido(pedido)) {
    const n = doTexto.filter((ps) => ps.has(termo)).length;
    if (n > 0 && n <= todas.length * 0.3) peso.set(termo, 1 / n);
  }
  const itens = todas.map((h, i) => {
    let pontos = 0;
    for (const [termo, valor] of peso) if (doTexto[i].has(termo)) pontos += valor;
    return { h, i, pontos };
  });

  const escolhidas: typeof itens = [];
  const dentro = new Set<number>();
  let chars = 0;
  const tentar = (x: (typeof itens)[number], limiteChars: number) => {
    const t = tamanhoNaLista(x.h);
    if (dentro.has(x.i) || chars + t > limiteChars) return;
    escolhidas.push(x);
    dentro.add(x.i);
    chars += t;
  };

  const doAssunto = itens
    .filter((x) => x.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos || a.i - b.i);
  for (const x of doAssunto) {
    if (escolhidas.length >= VAGAS_DO_ASSUNTO) break;
    tentar(x, LISTA_MAX_CHARS * PARTE_DO_ASSUNTO);
  }

  const filas = new Map<string, typeof itens>();
  for (const x of itens) {
    if (dentro.has(x.i)) continue;
    const grupo = x.h.codigo.slice(0, 6);
    const fila = filas.get(grupo);
    if (fila) fila.push(x);
    else filas.set(grupo, [x]);
  }
  const maiorFila = Math.max(0, ...[...filas.values()].map((f) => f.length));
  for (let k = 0; k < maiorFila && escolhidas.length < LISTA_MAX_ITENS; k++) {
    for (const fila of filas.values()) {
      if (escolhidas.length >= LISTA_MAX_ITENS) break;
      if (fila[k]) tentar(fila[k], LISTA_MAX_CHARS);
    }
  }
  return { habs: escolhidas.map((x) => x.h), parcial: true };
}

const PEDE_BNCC = /\bbncc\b|habilidade|c[oó]digo/i;

/** Texto que vai para a família ou fala de um(a) aluno(a): parecer, bilhete, recado... */
const TEXTO_PARA_FAMILIA =
  /\b(parecer|pareceres|bilhetes?|recados?|comunicados?)\b|\brelat[óo]rios?\b[^.!?\n]{0,60}\b(alun[oa]s?|estudantes?|crian[çc]as?|fam[íi]lias?|pais|respons[áa]ve(?:l|is)|descritivos?|individua(?:l|is)|desenvolvimento)\b/i;
/** Documento pedagógico, que cita habilidade com código. */
const DOCUMENTO_COM_BNCC =
  /\b(planos?|planejamentos?|atividades?|avalia[çc][ãa]o|avalia[çc][õo]es|provas?|simulados?|sequ[êe]ncias?|projetos?|roteiros?|adapta[çc][ãa]o|adapt[ea]r?|gabarito|exerc[íi]cios?|quest[õo]es|rubricas?|pei|pdi)\b/i;

/**
 * O pedido é só de um texto para a família (parecer, bilhete, recado,
 * relatório do aluno)? Esses textos não citam código da BNCC (princípio 6 da
 * Constituição), então a lista do ano, que é o maior pedaço do pedido (até
 * 140 habilidades, cerca de 7 mil tokens), só encareceria a mensagem.
 */
export function soTextoParaFamilia(texto: string): boolean {
  const t = texto || "";
  return TEXTO_PARA_FAMILIA.test(t) && !DOCUMENTO_COM_BNCC.test(t) && !PEDE_BNCC.test(t);
}

/**
 * Bloco extra para o prompt do chat, ou "" quando o pedido não precisa.
 * - Códigos citados pela professora: texto oficial de cada um (ou aviso de
 *   que não existe na BNCC).
 * - Pedido de documento (plano, atividade, avaliação...) ou sobre a BNCC: lista
 *   oficial das habilidades do ano, para a Sofia escolher dali. Texto só para
 *   a família (parecer, bilhete) não recebe a lista: ver soTextoParaFamilia.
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

  if ((opts.pedidoDeDocumento && !soTextoParaFamilia(texto)) || PEDE_BNCC.test(texto)) {
    const ano = anoDoPedido(texto, opts.contexto);
    if (ano) {
      const comps = componentesDoPedido(texto);
      // Pergunta sobre as habilidades de um componente ("quais são as de
      // Matemática do 4º ano?"): a lista do componente inteira, como sempre foi.
      // Nos outros casos (documento, ou pergunta sem componente), a seleção.
      const { habs, parcial } =
        !opts.pedidoDeDocumento && comps.length
          ? { habs: habilidadesDoAno(ano, comps, 80), parcial: false }
          : escolherHabilidades(habilidadesDoAno(ano, comps, 1000), texto);
      if (habs.length) {
        const rotulo = ehEducacaoInfantil(ano)
          ? "OBJETIVOS DE APRENDIZAGEM DA BNCC"
          : "HABILIDADES OFICIAIS DA BNCC";
        partes.push(
          "",
          `${rotulo} PARA ${ano.toUpperCase()}${comps.length ? ` (${comps.join(", ")})` : ""}${parcial ? " — SELEÇÃO, COM AS MAIS LIGADAS AO PEDIDO PRIMEIRO" : ""}:`,
          listaParaPrompt(habs),
          "",
          `REGRA DA BNCC NESTA RESPOSTA: ao citar habilidades, use SOMENTE códigos desta lista (ou os citados acima e os do bloco PEDIDO ATUAL), escolha os que combinam de fato com o tema e copie a descrição exatamente como está aqui. ${parcial ? "A lista é uma seleção do ano: se nenhuma habilidade dela combinar com o tema, ou se" : "Se"} o pedido for de outro ano que não está na lista, cite a habilidade pela descrição e marque "(confira o código na BNCC)".`,
        );
      }
    }
  }

  return partes.join("\n").trim();
}
