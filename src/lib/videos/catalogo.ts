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
  return arquivo
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/^\s*\d{1,3}\s*[-.–)_]\s*/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+-\s+/g, " – ")
    .replace(/\s+/g, " ")
    .trim();
}

function tipoDe(partes: string[]): TipoVideo {
  const t = partes.join(" / ");
  if (/aula|quadro|lousa/i.test(t)) return "aula";
  if (/document/i.test(t)) return "documentario";
  return "video";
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

export async function listarVideos(): Promise<Video[]> {
  const r = await chamar({ acao: "listar" });
  return ordenarVideos((r.videos ?? []).map((v) => lerChave(v.chave, v.tamanho)));
}

/** Link de 1 hora para assistir (só PRO). */
export async function linkDoVideo(chave: string): Promise<string> {
  const r = await chamar({ acao: "abrir", chave });
  if (!r.url) throw new Error(r.error || "Não foi possível abrir o vídeo.");
  return r.url;
}
