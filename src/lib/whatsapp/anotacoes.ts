// Anotações que a professora mandou pelo WhatsApp e que já estão guardadas
// (status "confirmado"). É daqui que a ficha do aluno, o parecer e o PEI leem,
// para uma coisa puxar a outra: escreveu no celular, aparece nos documentos.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AnotacaoCelular = {
  id: string;
  /** ISO de quando a mensagem chegou. */
  data: string;
  texto: string;
  alunoId: string | null;
  alunoNome: string | null;
  /** Só nas anotações da turma: a turma dita na mensagem ou escolhida no app. */
  turma?: string;
};

/** Mesmo formato dos registros da ficha do aluno (Inclusão > Registros). */
export type RegistroDaFicha = {
  id: string;
  when: string;
  who: string;
  cat: "ped" | "com" | "sen" | "fam";
  body: string;
};

const semAcento = (t: string) =>
  (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Pedido de atividade ou de aula não é anotação sobre aluno. */
export function ehPedido(payload: unknown): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const p = (payload as { pedido?: unknown }).pedido;
  return p === "atividade" || p === "aula";
}

/** Só as anotações deste aluno (pelo id; sem id, pelo nome completo igual). */
export function anotacoesDoAluno(
  lista: AnotacaoCelular[],
  alunoId: string,
  nome?: string,
): AnotacaoCelular[] {
  const id = alunoId.replace(/^db:/, "");
  const n = semAcento(nome || "");
  return lista.filter(
    (o) => o.alunoId === id || (!o.alunoId && !!n && semAcento(o.alunoNome || "") === n),
  );
}

/** Em qual aba dos registros a anotação cai, pelas palavras do texto. */
export function categoriaDaAnotacao(texto: string): RegistroDaFicha["cat"] {
  const t = semAcento(texto);
  if (/\b(mae|pai|avo|familia|responsavel|responsaveis|reuniao com)\b/.test(t)) return "fam";
  if (/\b(barulho|sensorial|abafador|textura|luz forte|tapou os ouvidos|se desregulou)\b/.test(t))
    return "sen";
  if (
    /\b(chorou|chorando|bateu|mordeu|gritou|brigou|agrediu|agitad[oa]|crise|birra|se recusou|comportamento)\b/.test(
      t,
    )
  )
    return "com";
  return "ped";
}

function quando(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.toLocaleDateString("pt-BR")} · ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}

/** As anotações do celular no formato dos registros da ficha. */
export function comoRegistros(lista: AnotacaoCelular[]): RegistroDaFicha[] {
  return lista
    .filter((o) => o.texto.trim())
    .map((o) => ({
      id: `wa:${o.id}`,
      when: quando(o.data),
      who: "Pelo WhatsApp",
      cat: categoriaDaAnotacao(o.texto),
      body: o.texto.trim(),
    }));
}

function dataDoRegistro(when: string | undefined): number {
  const m = /(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{2}):(\d{2}))?/.exec(when || "");
  if (!m) return 0;
  return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] ?? 0), +(m[5] ?? 0)).getTime();
}

/** Registros escritos no app + anotações do celular, do mais novo para o mais antigo. */
export function juntarRegistros<T extends { when?: string }>(doApp: T[], doCelular: T[]): T[] {
  if (!doCelular.length) return doApp;
  return [...doCelular, ...doApp]
    .map((r, i) => ({ r, i, t: dataDoRegistro(r.when) }))
    .sort((a, b) => b.t - a.t || a.i - b.i)
    .map((x) => x.r);
}

/** Registros de um aluno já com as anotações do celular dentro. */
export function registrosComCelular<T extends { when?: string }>(
  doApp: T[] | undefined,
  anotacoes: AnotacaoCelular[],
  alunoId: string,
  nome?: string,
): Array<T | RegistroDaFicha> {
  return juntarRegistros<T | RegistroDaFicha>(
    doApp || [],
    comoRegistros(anotacoesDoAluno(anotacoes, alunoId, nome)),
  );
}

/** Mesmo formato das entradas do Diário de bordo (Planejar > Diário). */
export type EntradaDoDiario = {
  id: string;
  emoji: string;
  title: string;
  text: string;
  tags: string[];
  date: string;
  criadoEm: string;
  turma?: string;
  alunoIds: string[];
};

export const TAG_WHATSAPP = "pelo WhatsApp";

/** A entrada do diário veio do WhatsApp (e não foi escrita no app)? */
export function ehDoWhatsapp(id: string | undefined): boolean {
  return (id || "").startsWith("wa:");
}

/** Anotações da turma no formato do Diário de bordo. */
export function comoDiario(lista: AnotacaoCelular[], turma = ""): EntradaDoDiario[] {
  return lista
    .filter((o) => o.texto.trim())
    .map((o) => {
      const texto = o.texto.trim();
      return {
        id: `wa:${o.id}`,
        emoji: "💬",
        title: texto.split(/\s+/).slice(0, 6).join(" "),
        text: texto,
        tags: [TAG_WHATSAPP],
        date: quando(o.data),
        criadoEm: o.data,
        turma: o.turma || turma,
        alunoIds: [],
      };
    });
}

/** Diário escrito no app + anotações da turma do celular, do mais novo para o mais antigo. */
export function juntarDiario<T extends { id?: string; criadoEm?: string }>(
  doApp: T[],
  doCelular: T[],
): T[] {
  if (!doCelular.length) return doApp;
  const momento = (e: T) => {
    if (e.criadoEm) return new Date(e.criadoEm).getTime() || 0;
    const m = /^e-(\d{12,14})$/.exec(e.id || "");
    return m ? Number(m[1]) : 0;
  };
  // As do app sem data conhecida ficam onde estavam, depois das que têm data.
  return [...doCelular, ...doApp]
    .map((e, i) => ({ e, i, t: momento(e) }))
    .sort((a, b) => b.t - a.t || a.i - b.i)
    .map((x) => x.e);
}

type Linha = {
  id: string;
  recebido_em: string;
  texto: string | null;
  aluno_id: string | null;
  aluno_nome: string | null;
  destino_final: string | null;
  payload: unknown;
};

/** Anotação da turma: guardada, sem aluno, e que não virou evento da Agenda. */
export function ehDaTurma(l: {
  aluno_id: string | null;
  aluno_nome: string | null;
  destino_final: string | null;
  payload: unknown;
}): boolean {
  return !l.aluno_id && !l.aluno_nome && !ehPedido(l.payload) && l.destino_final !== "agenda";
}

function useEntradasGuardadas(): Linha[] {
  const [linhas, setLinhas] = useState<Linha[]>([]);
  useEffect(() => {
    let vivo = true;
    const carregar = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) return;
        const { data, error } = await supabase
          .from("whatsapp_entradas")
          .select("id, recebido_em, texto, aluno_id, aluno_nome, destino_final, payload")
          .eq("user_id", session.user.id)
          .eq("status", "confirmado")
          .order("recebido_em", { ascending: false })
          .limit(500);
        if (error || !vivo) return;
        setLinhas((data ?? []) as Linha[]);
      } catch {
        // segue sem as anotações
      }
    };
    void carregar();
    const deNovo = () => void carregar();
    window.addEventListener("aprof:wa-entradas", deNovo);
    return () => {
      vivo = false;
      window.removeEventListener("aprof:wa-entradas", deNovo);
    };
  }, []);
  return linhas;
}

/** Turma guardada junto da mensagem (payload.turma). */
export function turmaDoPayload(payload: unknown): string {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return "";
  const t = (payload as { turma?: unknown }).turma;
  return typeof t === "string" ? t.trim() : "";
}

/** Anotação da turma que ainda espera a professora dizer de qual turma é. */
export function faltaTurma(payload: unknown): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  return (payload as { falta_turma?: unknown }).falta_turma === true;
}

const comoAnotacao = (l: Linha): AnotacaoCelular => ({
  id: l.id,
  data: l.recebido_em,
  texto: l.texto || "",
  alunoId: l.aluno_id,
  alunoNome: l.aluno_nome,
  ...(turmaDoPayload(l.payload) ? { turma: turmaDoPayload(l.payload) } : {}),
});

/**
 * O nome da turma como o Diário de bordo mostra ("5º ano A · manhã"), a partir
 * do nome guardado na mensagem ("5º ano A"). Sem correspondência, fica o nome.
 */
export function rotuloDaTurma(turma: string, rotulos: string[]): string {
  const t = turma.trim().toLowerCase();
  if (!t) return "";
  return (
    rotulos.find((r) => r.trim().toLowerCase() === t) ??
    rotulos.find((r) => r.trim().toLowerCase().startsWith(`${t} ·`)) ??
    turma
  );
}

/**
 * Anotações guardadas sobre alunos. Sem login, sem internet ou sem a tabela
 * no banco, devolve lista vazia e o app segue como antes.
 */
export function useAnotacoesCelular(): AnotacaoCelular[] {
  const linhas = useEntradasGuardadas();
  return useMemo(
    () =>
      linhas.filter((l) => !ehPedido(l.payload) && (l.aluno_id || l.aluno_nome)).map(comoAnotacao),
    [linhas],
  );
}

/** Anotações guardadas da turma (sem aluno), para o Diário de bordo. */
export function useAnotacoesDaTurma(): AnotacaoCelular[] {
  const linhas = useEntradasGuardadas();
  return useMemo(() => linhas.filter(ehDaTurma).map(comoAnotacao), [linhas]);
}

/** Tira do diário uma anotação que veio do WhatsApp (id "wa:<uuid>"). */
export async function apagarAnotacaoDoWhatsapp(idDoDiario: string): Promise<boolean> {
  const { error } = await supabase
    .from("whatsapp_entradas")
    .update({ status: "descartado" })
    .eq("id", idDoDiario.replace(/^wa:/, ""));
  if (error) return false;
  window.dispatchEvent(new Event("aprof:wa-entradas"));
  return true;
}
