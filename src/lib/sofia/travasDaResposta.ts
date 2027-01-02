// Travas da resposta do chat da Sofia: conferências feitas no servidor,
// depois do modelo e antes de guardar e mostrar o texto (finalizeSofiaChat).
// Não dependem de regra no prompt: são código, dão sempre o mesmo resultado.
//
// Trava 1 — rascunho interno. O chat chama o modelo com o raciocínio
// desligado (custo). Às vezes ele escreve o planejamento dentro da resposta:
// repete o pedido, cita o contexto e as regras, monta um rascunho e só então
// escreve a resposta final (caso real de 1/1/2027, guardado nos testes). A
// regra "SÓ A RESPOSTA FINAL" do prompt reduz, mas não impede.
//
// Trava 2 — texto para a família. Parecer, relatório para as famílias,
// bilhete e recado não levam o bloco de fontes, habilidades, autores e leis
// (princípio 6 da Constituição da Sofia).
//
// Trava 3 — data que não bate com o dia da semana (travaDeDatas.ts). Bilhete
// com "sexta-feira, dia 7 de janeiro" quando 7 de janeiro é quinta: sai a data
// que ninguém informou e fica o dia da semana que a professora escreveu.

import { tirarDataQueNaoBate, type ConversaDoPedido } from "./travaDeDatas";

export type Trava = "rascunho" | "bloco_familia" | "data";

// ───────────────────────── Trava 1: rascunho interno ─────────────────────────

/**
 * Palavras que só existem no prompt ou na fala do modelo consigo mesmo: um
 * texto escrito para a professora não traz nenhuma delas.
 */
const SINAIS_INTERNOS: RegExp[] = [
  /CONTEXTO REAL/,
  /PEDIDO ATUAL/,
  /RESPOSTAS CURTAS/,
  // Só com o complemento: "Preciso seguir meu caminho" pode estar num texto de leitura.
  /Preciso seguir (?:as|os|a|o) (?:regras?|instru[çc][õo]es|orienta[çc][õo]es|diretrizes|princ[íi]pios|formato)/i,
  /oferta de próxima ação/i,
  /usu[aá]ri[oa](?:\(a\))? (?:pediu|quer|solicitou|deseja)\b/i,
];

/** Resposta que começa em minúscula: raciocínio que chegou sem o começo. */
const COMECA_EM_MINUSCULA = /^\s*\p{Ll}/u;

function sinaisInternos(trecho: string, inicioDaResposta: boolean): number {
  let n = SINAIS_INTERNOS.filter((r) => r.test(trecho)).length;
  if (inicioDaResposta && COMECA_EM_MINUSCULA.test(trecho)) n += 1;
  return n;
}

/** Linhas com conteúdo (25 caracteres ou mais), sem espaços sobrando. */
function linhasLongas(trecho: string): string[] {
  return trecho
    .split("\n")
    .map((l) => l.trim().replace(/\s+/g, " "))
    .filter((l) => l.length >= 25);
}

/** O trecho de antes é um rascunho do de depois? (a maior parte das linhas se repete) */
function ehRascunhoDe(antes: string, depois: string): boolean {
  const jaEscritas = new Set(linhasLongas(antes));
  const finais = [...new Set(linhasLongas(depois))];
  const repetidas = finais.filter((l) => jaEscritas.has(l)).length;
  return repetidas >= 3 && repetidas * 2 >= finais.length;
}

/** Posições de cada título "## " (no começo da linha ou colado no texto anterior). */
function titulos(texto: string): number[] {
  const achados: number[] = [];
  for (let i = texto.indexOf("## "); i >= 0; i = texto.indexOf("## ", i + 1)) {
    if (i > 0 && texto[i - 1] === "#") continue; // "### subtítulo"
    if (!/\S/.test(texto[i + 3] ?? "")) continue;
    achados.push(i);
  }
  return achados;
}

/**
 * Onde começa a resposta de verdade, se o que vem antes for rascunho. Só corta
 * com dois sinais: duas palavras internas, ou uma palavra interna e o texto
 * repetido logo depois. Duas versões de uma prova ou dois documentos com
 * linhas em comum não têm palavra interna e ficam como vieram.
 */
function inicioDaRespostaFinal(texto: string, inicioDaResposta: boolean): number {
  for (const i of titulos(texto)) {
    if (i === 0) continue;
    const antes = texto.slice(0, i);
    const sinais = sinaisInternos(antes, inicioDaResposta);
    if (sinais >= 2 || (sinais === 1 && ehRascunhoDe(antes, texto.slice(i)))) return i;
  }
  return -1;
}

/** Trava 1: tira o rascunho interno que o modelo escreveu antes da resposta final. */
export function cortarRascunhoVazado(texto: string): { texto: string; cortou: boolean } {
  let atual = texto;
  // Até 3 cortes: o rascunho pode vir em partes (monólogo, rascunho com título, resposta).
  for (let n = 0; n < 3; n++) {
    const i = inicioDaRespostaFinal(atual, atual === texto);
    if (i < 0) break;
    atual = atual.slice(i);
  }
  const limpo = atual.trim();
  // Se sobrasse quase nada, o corte estaria errado: fica como veio.
  if (atual === texto || limpo.length < 40) return { texto, cortou: false };
  return { texto: limpo, cortou: true };
}

// ─────────────────────── Trava 2: texto para a família ───────────────────────
//
// A trava prefere deixar um bloco sobrando num bilhete a tirar o bloco de um
// documento formal. Por isso só age no começo da resposta, enquanto o texto é
// para a família, e para no primeiro título que pode ser de outro documento.

/** Título de texto que vai para a família. "Parecer técnico" é documento formal. */
const TITULO_PARA_FAMILIA =
  /^(?:parecer(?:es)?(?!\s+t[ée]cnic)|bilhetes?|recados?)\b|^relat[óo]rio\b.{0,25}\b(?:fam[íi]lias?|pais|respons[áa]veis)\b/i;

/** Título de documento formal, que leva o bloco. */
const TITULO_DE_OUTRO_DOCUMENTO =
  /^(?:planos?|planejamentos?|sequ[êe]ncias?|atividades?|listas? de exerc[íi]cios|exerc[íi]cios?|provas?|avalia[çc](?:[ãa]o|[õo]es)|simulados?|rubricas?|adapta[çc](?:[ãa]o|[õo]es)|pei|pdi|roteiros?|projetos?|relat[óo]rios?|parecer(?:es)? t[ée]cnic[oa]s?|jogos?|aulas?)(?!\p{L})/iu;

/**
 * O pedido fala de texto para a família? "Parecer" também é verbo ("para não
 * parecer bronca"), então no singular só vale como nome: com "o", "um", "do"
 * antes, com "descritivo" depois ou abrindo o pedido.
 *
 * É mais rígido que soTextoParaFamilia (bnccNoChat.ts), de propósito: lá um
 * engano só manda ou deixa de mandar a lista da BNCC; aqui tiraria um pedaço
 * da resposta.
 */
const PEDIDO_PARA_FAMILIA = new RegExp(
  [
    String.raw`(?:^|[^\p{L}])(?:pareceres|bilhetes?|recados?)(?!\p{L})`,
    String.raw`(?:^|(?:^|[^\p{L}])(?:um|o|do|no|ao|pelo|este|esse|aquele|meu|seu|nosso|novo|outro|cada)\s+)parecer(?!\p{L})`,
    String.raw`(?:^|[^\p{L}])parecer\s+(?:descritiv|pedag[óo]gic|avaliativ|individua|final|bimestral|trimestral|semestral|anual)`,
    String.raw`(?:^|[^\p{L}])relat[óo]rios?(?!\p{L}).{0,25}[^\p{L}](?:fam[íi]lias?|pais|respons[áa]veis)(?!\p{L})`,
  ].join("|"),
  "iu",
);

/** "Atividade sobre o gênero bilhete" pede uma atividade, não um bilhete. */
const PEDIDO_DE_OUTRO_DOCUMENTO =
  /(?:^|[^\p{L}])(?:planos?|planejamentos?|sequ[êe]ncias?|atividades?|exerc[íi]cios?|provas?|avalia[çc](?:[ãa]o|[õo]es)|simulados?|rubricas?|adapta[çc](?:[ãa]o|[õo]es)|adapt[ea]r?|quest[õo]es|jogos?|pei|pdi|projetos?|roteiros?|aulas?|parecer(?:es)? t[ée]cnic[oa]s?)(?!\p{L})/iu;

/** As quatro linhas do bloco final, com os rótulos das regras e variações próximas. */
const LINHA_DO_BLOCO =
  /^[\s>*•_-]*(?:📎[\s*]*Fontes?|🎯[\s*]*(?:Habilidades?|BNCC)|📚[\s*]*(?:Apoio te[óo]rico|Referencial te[óo]rico|Refer[êe]ncias te[óo]ricas|Autores)|⚖\uFE0F?[\s*]*(?:Base legal|Bases legais|Legisla[çc][ãa]o))(?!\p{L})/iu;

/** Item de lista ou linha recuada: continuação da linha do bloco que está acima. */
const ITEM_DE_LISTA = /^(?:\s*(?:[-*•–]|\d+[.)])\s+|\s{2,}\S)/;

const TITULO_DO_BLOCO = /^[\s>*_#-]*Bloco (?:final|de transpar[êe]ncia)(?!\p{L})/iu;
const TRACO_SEPARADOR = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;

/** Título de documento: "# " ou "## ". Subtítulo "### " é parte do mesmo texto. */
const TITULO_DE_DOCUMENTO = /^\s{0,3}#{1,2}\s+\S/;

/** Texto do título, sem "##", negrito, emoji e espaços antes da primeira letra. */
function semMarcas(linha: string): string {
  return linha.replace(/^[^\p{L}\p{N}]+/u, "").trim();
}

/** O que a professora escreveu, sem o "[Contexto: ...]" que o app põe no fim do pedido. */
function semContexto(pedido: string): string {
  const corte = pedido.indexOf("[Contexto:");
  return (corte >= 0 ? pedido.slice(0, corte) : pedido).trim();
}

/** Trava 2: texto para a família (parecer, bilhete, recado) sai sem o bloco final. */
export function tirarBlocoDeTextoParaFamilia(
  texto: string,
  pedido = "",
): { texto: string; tirou: boolean } {
  const linhas = texto.split("\n");
  const primeira = semMarcas(linhas.find((l) => l.trim()) ?? "");
  const pedidoLimpo = semContexto(pedido);
  const pedidoSoDeFamilia =
    PEDIDO_PARA_FAMILIA.test(pedidoLimpo) && !PEDIDO_DE_OUTRO_DOCUMENTO.test(pedidoLimpo);

  // Começa como texto para a família se o título diz isso ou, sem título que
  // diga outra coisa, se o pedido é só de parecer, bilhete ou recado.
  let familia =
    TITULO_PARA_FAMILIA.test(primeira) ||
    (pedidoSoDeFamilia && !TITULO_DE_OUTRO_DOCUMENTO.test(primeira));
  let jaTeveTitulo = false;
  let acabou = false;

  const fora = new Set<number>();
  let debaixoDoBloco = false;
  linhas.forEach((linha, i) => {
    if (acabou) return;
    if (TITULO_DE_DOCUMENTO.test(linha)) {
      const titulo = semMarcas(linha);
      if (TITULO_PARA_FAMILIA.test(titulo)) {
        // Só o primeiro título liga a trava: "## Recado para as famílias" no
        // fim de um plano de aula é uma seção do plano.
        if (jaTeveTitulo && !familia) acabou = true;
        else familia = true;
      } else if (TITULO_DE_OUTRO_DOCUMENTO.test(titulo)) {
        acabou = true;
      } else if (jaTeveTitulo && !pedidoSoDeFamilia) {
        // Título livre depois do primeiro ("## Caça ao tesouro das frações"):
        // pode ser outro documento. Só segue se o pedido foi só o texto para a família.
        acabou = true;
      }
      jaTeveTitulo = true;
      if (acabou) return;
    }
    if (!familia) return;
    if (LINHA_DO_BLOCO.test(linha)) {
      fora.add(i);
      debaixoDoBloco = true;
    } else if (debaixoDoBloco && linha.trim() && ITEM_DE_LISTA.test(linha)) {
      fora.add(i);
    } else {
      debaixoDoBloco = false;
    }
  });
  if (fora.size === 0) return { texto, tirou: false };

  // Acima do bloco podem sobrar o título "Bloco final" e o traço separador.
  for (const i of [...fora]) {
    let j = i - 1;
    const sobeEmBranco = () => {
      while (j >= 0 && (fora.has(j) || !linhas[j].trim())) j--;
    };
    sobeEmBranco();
    if (j >= 0 && TITULO_DO_BLOCO.test(linhas[j])) {
      fora.add(j);
      sobeEmBranco();
    }
    if (j >= 0 && TRACO_SEPARADOR.test(linhas[j])) fora.add(j);
  }

  const limpo = linhas
    .filter((_, i) => !fora.has(i))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { texto: limpo, tirou: true };
}

/**
 * Aplica as travas na ordem e diz quais agiram. `conversa` é o que se sabe além
 * do último pedido. Sem ela, o pedido vale como tudo o que a professora
 * escreveu e tudo o que o modelo leu.
 */
export function aplicarTravas(
  texto: string,
  pedido = "",
  conversa: Partial<ConversaDoPedido> = {},
): { texto: string; aplicadas: Trava[] } {
  const aplicadas: Trava[] = [];
  const semRascunho = cortarRascunhoVazado(texto);
  if (semRascunho.cortou) aplicadas.push("rascunho");
  const semBloco = tirarBlocoDeTextoParaFamilia(semRascunho.texto, pedido);
  if (semBloco.tirou) aplicadas.push("bloco_familia");
  const semData = tirarDataQueNaoBate(semBloco.texto, {
    ...conversa,
    falas: (conversa.falas ?? [pedido]).map(semContexto),
    visto: conversa.visto ?? pedido,
  });
  if (semData.tirou) aplicadas.push("data");
  return { texto: semData.texto, aplicadas };
}
