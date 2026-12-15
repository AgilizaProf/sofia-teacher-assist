// Anotações que a professora mandou pelo WhatsApp e que já estão guardadas
// (status "confirmado"). É daqui que a ficha do aluno, o parecer e o PEI leem,
// para uma coisa puxar a outra: escreveu no celular, aparece nos documentos.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AnotacaoCelular = {
  id: string;
  /** ISO de quando a mensagem chegou. */
  data: string;
  texto: string;
  alunoId: string | null;
  alunoNome: string | null;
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

type Linha = {
  id: string;
  recebido_em: string;
  texto: string | null;
  aluno_id: string | null;
  aluno_nome: string | null;
  payload: unknown;
};

/**
 * Anotações guardadas da professora. Sem login, sem internet ou sem a tabela
 * no banco, devolve lista vazia e o app segue como antes.
 */
export function useAnotacoesCelular(): AnotacaoCelular[] {
  const [lista, setLista] = useState<AnotacaoCelular[]>([]);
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
          .select("id, recebido_em, texto, aluno_id, aluno_nome, payload")
          .eq("user_id", session.user.id)
          .eq("status", "confirmado")
          .order("recebido_em", { ascending: false })
          .limit(500);
        if (error || !vivo) return;
        setLista(
          ((data ?? []) as Linha[])
            .filter((l) => !ehPedido(l.payload) && (l.aluno_id || l.aluno_nome))
            .map((l) => ({
              id: l.id,
              data: l.recebido_em,
              texto: l.texto || "",
              alunoId: l.aluno_id,
              alunoNome: l.aluno_nome,
            })),
        );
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
  return lista;
}
