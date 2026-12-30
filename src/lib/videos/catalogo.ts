// Vídeos do plano PRO: documentários e aulas no quadro.
//
// Os arquivos ficam no Cloudflare R2, em pastas ano / disciplina / arquivo
// (como estão no computador do Pedro, em Vídeos > ano > disciplina). A função
// abrir-video lista o bucket e dá um link de 1 hora para quem é PRO. Aqui o
// caminho de cada arquivo vira ano, disciplina, tipo e título, sem catálogo
// para manter à mão.

import { supabase } from "@/integrations/supabase/client";

export type TipoVideo = "documentario" | "aula" | "video";

export const NOME_TIPO_VIDEO: Record<TipoVideo, string> = {
  documentario: "Documentário",
  aula: "Aula no quadro",
  video: "Vídeo",
};

export type Video = {
  chave: string;
  ano: string;
  disciplina: string;
  tipo: TipoVideo;
  titulo: string;
  tamanho: number;
};

const EH_ANO = /(\bano\b|infantil|\bei\b|\bef\b|maternal|pr[eé]|creche|\d+\s*[ºo°]?\s*ano)/i;

function limparTitulo(arquivo: string): string {
  const t = arquivo
    .replace(/\.[a-z0-9]+$/i, "")
    // Documentários: "historia_4ano_chegada" -> "chegada".
    .replace(/^[a-z]+_\d{1,2}ano_/i, "")
    .replace(/^\s*\d{1,3}\s*[-.–)_]\s*/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+-\s+/g, " – ")
    .replace(/\s+/g, " ")
    .trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function tipoDe(partes: string[]): TipoVideo {
  const t = partes.join(" / ");
  if (/aula|quadro|lousa/i.test(t)) return "aula";
  if (/apresenta/i.test(t)) return "video";
  // Na pasta do Pedro, todo vídeo fora de "Aulas no quadro" é documentário.
  return "documentario";
}

/** "5º ano/Ciências/Documentários/O ciclo da água.mp4" -> ano, disciplina, tipo, título. */
export function lerChave(chave: string, tamanho = 0): Video {
  const partes = chave.split("/").filter(Boolean);
  const arquivo = partes[partes.length - 1] ?? chave;
  const pastas = partes.slice(0, -1);
  const iAno = pastas.findIndex((p) => EH_ANO.test(p));
  const ano = iAno >= 0 ? pastas[iAno] : (pastas[0] ?? "Outros");
  const resto = pastas.filter((_, i) => i !== (iAno >= 0 ? iAno : 0));
  const disciplina =
    resto.find((p) => !/document|aula|quadro|lousa|v[ií]deos?$/i.test(p)) ?? "Geral";
  return {
    chave,
    ano: ano.trim(),
    disciplina: disciplina.trim(),
    tipo: tipoDe(partes),
    titulo: limparTitulo(arquivo),
    tamanho,
  };
}

function numeroDoAno(ano: string): number {
  if (/infantil|\bei\b|maternal|pr[eé]|creche/i.test(ano)) return 0;
  const n = /(\d+)/.exec(ano);
  return n ? Number(n[1]) : 99;
}

/** Ordena por ano (Infantil, 1º, 2º...), disciplina e título. */
export function ordenarVideos(videos: Video[]): Video[] {
  return [...videos].sort(
    (a, b) =>
      numeroDoAno(a.ano) - numeroDoAno(b.ano) ||
      a.ano.localeCompare(b.ano, "pt-BR") ||
      a.disciplina.localeCompare(b.disciplina, "pt-BR") ||
      a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true }),
  );
}

type Resposta = {
  ok?: boolean;
  error?: string;
  videos?: Array<{ chave: string; tamanho: number }>;
  url?: string;
};

async function chamar(body: Record<string, unknown>): Promise<Resposta> {
  const { data, error } = await supabase.functions.invoke("abrir-video", { body });
  if (error) {
    // A função responde { error } com a mensagem para a professora.
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      const corpo = (await ctx.json().catch(() => null)) as Resposta | null;
      if (corpo?.error) throw new Error(corpo.error);
    }
    throw error;
  }
  return (data ?? {}) as Resposta;
}

// A lista é a mesma para todas as telas: busca uma vez por visita.
let listaPedida: Promise<Video[]> | null = null;

export function listarVideos(): Promise<Video[]> {
  if (!listaPedida) {
    listaPedida = chamar({ acao: "listar" }).then((r) =>
      ordenarVideos((r.videos ?? []).map((v) => lerChave(v.chave, v.tamanho))),
    );
    // Se falhar, tenta de novo na próxima tela.
    listaPedida.catch(() => {
      listaPedida = null;
    });
  }
  return listaPedida;
}

/**
 * Vídeos de um conteúdo: os que combinam com o texto, só do ano e da
 * disciplina pedidos (quando vierem). Sem texto, todos do ano/disciplina.
 */
export function videosDoConteudo(
  videos: Video[],
  filtro: {
    texto?: string;
    ano?: string;
    disciplina?: string;
    /** Só pelo assunto (no chat): "3º ano" sozinho não traz vídeos. */
    estrito?: boolean;
  },
  max = 6,
): Video[] {
  const base = videos.filter(
    (v) =>
      v.tipo !== "video" &&
      (!filtro.ano || v.ano === filtro.ano) &&
      (!filtro.disciplina || v.disciplina === filtro.disciplina),
  );
  const texto = (filtro.texto ?? "").trim();
  if (texto) {
    const achados = buscarVideos(base, texto, max);
    if (achados.length || filtro.estrito) return achados;
    // "Matemática 3º ano": nenhum título, mas o texto diz o ano e a disciplina.
    const ano = anoDoTexto(texto);
    const palavras = palavrasDaBusca(texto);
    const daDisciplina = (v: Video) =>
      palavrasDaBusca(v.disciplina).some((d) => palavras.some((p) => d === p || d.startsWith(p)));
    const temDisciplina = base.some(daDisciplina);
    if (ano === null && !temDisciplina) return [];
    return base
      .filter(
        (v) => (ano === null || numeroDoAno(v.ano) === ano) && (!temDisciplina || daDisciplina(v)),
      )
      .slice(0, max);
  }
  if (!filtro.ano && !filtro.disciplina) return [];
  return base.slice(0, max);
}

// ---------------------------------------------------------------------------
// Pedido de vídeo na conversa com a Sofia ("tem vídeo de frações?", "me manda
// o documentário do ciclo da água"). A mesma leitura do WhatsApp
// (supabase/functions/whatsapp-webhook/logica.ts, pedeVideo).

const PEDE_VIDEO = /\b(videos?|documentarios?|videoaulas?|video aulas?|aulas? no quadro)\b/;

/** A mensagem pede vídeo? */
export function pedeVideo(texto: string): boolean {
  return PEDE_VIDEO.test(semAcento(texto || ""));
}

// Pedido do Pedro (30/12): vídeo só aparece em atividade e planejamento.
// Parecer, PEI, relatório, bilhete e afins não levam vídeo.
const SEM_VIDEO =
  /parecer|\bpei\b|\bpdi\b|relatorio|anamnese|bilhete|recado|reuniao|agenda|comunicado|\bata\b|e-?mail|cadastr|rubrica|avaliacao descritiva|laudo/;
const DE_AULA =
  /atividade|exercicio|ficha|folh(a|inha)|tarefa|plano|planej|\baulas?\b|sequencia|projeto|licao|dinamica|\bjogos?\b|experiencia|experimento/;

/** Pedido de parecer, PEI, relatório, bilhete…: não leva vídeo (a não ser que peça vídeo). */
export function pedidoSemVideo(texto: string): boolean {
  return !pedeVideo(texto) && SEM_VIDEO.test(semAcento(texto || ""));
}

/** Na conversa, o vídeo só cabe quando ela pede vídeo ou fala de atividade ou planejamento. */
export function videoCabeNaConversa(texto: string): boolean {
  if (pedeVideo(texto)) return true;
  return !pedidoSemVideo(texto) && DE_AULA.test(semAcento(texto || ""));
}

/**
 * Vídeos do AgilizaProf para mostrar na conversa. Pelo assunto (título) primeiro.
 * Quando a professora pede vídeo e nenhum título combina, vale o ano e a
 * disciplina do pedido ("vídeo de matemática do 3º ano"); fora isso, só o assunto.
 */
export function videosDaConversa(
  videos: Video[],
  texto: string,
  max = 6,
): { videos: Video[]; peloAssunto: boolean } {
  const doAssunto = videosDoConteudo(videos, { texto, estrito: true }, max);
  if (doAssunto.length || !pedeVideo(texto)) return { videos: doAssunto, peloAssunto: true };
  return { videos: videosDoConteudo(videos, { texto, estrito: false }, max), peloAssunto: false };
}

/** Link de 1 hora para assistir (só PRO). */
export async function linkDoVideo(chave: string): Promise<string> {
  const r = await chamar({ acao: "abrir", chave });
  if (!r.url) throw new Error(r.error || "Não foi possível abrir o vídeo.");
  return r.url;
}

// ---------------------------------------------------------------------------
// Busca no chat: os vídeos que combinam com o que a professora escreveu.
// Sem IA: compara as palavras do pedido com o título, a disciplina e o ano.

const VAZIAS = new Set(
  (
    "a o as os um uma uns umas de da do das dos e em no na nos nas para pra por com sem sobre que " +
    "quero queria preciso gostaria faz faca fazer me minha meu meus minhas turma alunos aluno aula aulas " +
    "video videos documentario documentarios atividade atividades sofia ola oi bom dia tarde noite " +
    "ano anos serie como qual quais tem ter ser sua seu mais algo alguma algum " +
    "nosso nossa nossos nossas voce voces agilizaprof manda mande envia envie mandar enviar " +
    "link assistir passar pode poderia videoaula videoaulas"
  ).split(" "),
);

function semAcento(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Palavras do texto, sem acento, sem as vazias e com o plural cortado. */
export function palavrasDaBusca(texto: string): string[] {
  return [
    ...new Set(
      semAcento(texto)
        .split(/[^a-z0-9]+/)
        .filter((p) => p.length > 2 && !VAZIAS.has(p) && !/^\d+$/.test(p))
        .map((p) => (p.length > 4 ? p.replace(/(oes|aes|ais|eis|es|s)$/, "") : p)),
    ),
  ];
}

function anoDoTexto(texto: string): number | null {
  const m = /(\d{1,2})\s*[ºo°]?\s*ano/i.exec(texto);
  return m ? Number(m[1]) : null;
}

/** Vídeos que combinam com o pedido, os melhores primeiro. */
export function buscarVideos(videos: Video[], texto: string, max = 6): Video[] {
  const palavras = palavrasDaBusca(texto);
  if (!palavras.length) return [];
  const ano = anoDoTexto(texto);
  const achados: Array<{ v: Video; nota: number }> = [];
  for (const v of videos) {
    const tit = palavrasDaBusca(v.titulo);
    const disc = palavrasDaBusca(v.disciplina);
    let noTitulo = 0;
    let naDisciplina = 0;
    for (const p of palavras) {
      if (tit.some((t) => t === p || (p.length >= 5 && (t.startsWith(p) || p.startsWith(t)))))
        noTitulo++;
      else if (disc.some((d) => d === p || d.startsWith(p))) naDisciplina++;
    }
    if (!noTitulo) continue;
    const doAno = ano !== null && numeroDoAno(v.ano) === ano;
    achados.push({ v, nota: noTitulo * 3 + naDisciplina + (doAno ? 2 : 0) });
  }
  return achados
    .sort((a, b) => b.nota - a.nota || a.v.titulo.localeCompare(b.v.titulo, "pt-BR"))
    .slice(0, max)
    .map((x) => x.v);
}
