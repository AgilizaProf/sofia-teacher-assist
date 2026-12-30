import { supabase } from "@/integrations/supabase/client";

export type { StudentUI, StudentInput } from "./inclusaoLinha";
import {
  parseIdade,
  rowToUI,
  type StudentInput,
  type StudentRow,
  type StudentUI,
} from "./inclusaoLinha";

function uiToPayload(input: StudentInput) {
  const cidsArr = Array.isArray(input.cids)
    ? input.cids.map((c) => c.trim()).filter((c) => c.length > 0)
    : [];
  return {
    nome: input.name,
    idade: parseIdade(input.age),
    turma: input.turma || null,
    condicao: input.diag || null,
    cid: input.cid || null,
    cids: cidsArr,
    aee: input.aee || null,
    observacoes: input.notes ?? null,
    ano_referencia_pedagogico: input.anoReferenciaPedagogico ?? null,
    data: {
      initials: input.initials,
      age: input.age,
      anoEscolar: input.anoEscolar ?? null,
      anoReferenciaPedagogico: input.anoReferenciaPedagogico ?? null,
      featured: input.featured ?? false,
      anamnese: input.anamnese,
      registros: input.registros,
      trend: input.trend,
      trendTone: input.trendTone,
      birth: input.birth ?? null,
      notes: input.notes ?? null,
      pcd: input.pcd ?? null,
    },
  };
}

export async function listInclusaoStudents(): Promise<StudentUI[]> {
  const { data, error } = await supabase
    .from("alunos_inclusao")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  return (data ?? []).map((r) => rowToUI(r as StudentRow));
}

export async function createInclusaoStudent(input: StudentInput): Promise<StudentUI> {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error("Usuário não autenticado");
  const { data, error } = await supabase
    .from("alunos_inclusao")
    .insert({ ...uiToPayload(input), user_id: userId })
    .select()
    .single();
  if (error) {
    console.error("[inclusao.db] erro no insert", error);
    throw error;
  }
  void import("@/lib/admin/track").then(({ trackEvent }) => trackEvent("aluno_criado"));
  return rowToUI(data as StudentRow);
}

export async function updateInclusaoStudent(
  id: string,
  input: Partial<StudentInput>,
): Promise<StudentUI> {
  // Carrega a linha atual para mesclar `data` jsonb sem perder campos.
  const { data: existing, error: getErr } = await supabase
    .from("alunos_inclusao")
    .select("*")
    .eq("id", id)
    .single();
  if (getErr) throw getErr;
  const current = rowToUI(existing as StudentRow);
  const merged: StudentInput = { ...current, ...input } as StudentInput;
  const payload = uiToPayload(merged);
  const { data, error } = await supabase
    .from("alunos_inclusao")
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return rowToUI(data as StudentRow);
}

export async function deleteInclusaoStudent(id: string): Promise<void> {
  // Pede de volta a linha apagada: se o banco não apagou nenhuma (login vencido,
  // por exemplo), isso é um erro, e não um "deu certo".
  const { data, error } = await supabase.from("alunos_inclusao").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("O aluno não foi apagado. Entre de novo no app e tente outra vez.");
  }
}

export async function bulkDeleteInclusaoStudents(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase.from("alunos_inclusao").delete().in("id", ids);
  if (error) throw error;
}

export async function bulkAssignTurmaInclusao(ids: string[], turma: string): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase
    .from("alunos_inclusao")
    .update({ turma, updated_at: new Date().toISOString() })
    .in("id", ids);
  if (error) throw error;
}

/** Ficha nova só com o nome (cadastro rápido, inclusive de vários de uma vez). */
export function fichaSoNome(nome: string, turma: string): StudentInput {
  return {
    name: nome,
    initials:
      nome
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0] ?? "")
        .join("")
        .toUpperCase() || "AL",
    age: "—",
    turma: turma || "Sem turma",
    diag: "",
    cid: "",
    aee: "",
    anamnese: "0/14",
    registros: "0",
    trend: "—",
    trendTone: "muted",
    pcd: "nao",
  };
}

/** Cadastra vários alunos de uma vez (lista colada), num único insert. */
export async function createInclusaoStudentsEmLote(
  nomes: string[],
  turma: string,
): Promise<number> {
  if (nomes.length === 0) return 0;
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error("Usuário não autenticado");
  const linhas = nomes.map((n) => ({ ...uiToPayload(fichaSoNome(n, turma)), user_id: userId }));
  const { error } = await supabase.from("alunos_inclusao").insert(linhas);
  if (error) throw error;
  return linhas.length;
}
