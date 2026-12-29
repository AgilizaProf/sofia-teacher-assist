// Conversão pura da linha de alunos_inclusao para o formato das telas (sem
// banco): usada também na montagem do parecer pelo WhatsApp.

// UI shape (mantém o tipo `Student` usado em src/pages/Inclusao.tsx).
export type StudentUI = {
  id: string;
  name: string;
  initials: string;
  age: string;
  turma: string;
  diag: string;
  cid: string;
  /** Lista de códigos CID (CID-10/11). Fonte de verdade para múltiplos
   * diagnósticos. O campo `cid` (string) é mantido por compatibilidade
   * com a exibição "CID F84.0, F71". */
  cids?: string[];
  aee: string;
  anoEscolar?: string;
  /**
   * Ano de Referência Pedagógico — pode diferir do ano de matrícula
   * (`anoEscolar`). Todas as gerações da Sofia devem respeitar este valor.
   * Persistido na coluna `ano_referencia_pedagogico` da tabela
   * `alunos_inclusao` (e replicado em `data` para compatibilidade).
   */
  anoReferenciaPedagogico?: string;
  featured?: boolean;
  anamnese: string;
  registros: string;
  trend: string;
  trendTone: "ok" | "warn" | "muted";
  // Campos vindos do widget de cadastro do Dashboard (preservados no jsonb `data`).
  birth?: string;
  notes?: string;
  pcd?: string;
  createdAt?: string;
};

export type StudentInput = Omit<StudentUI, "id">;

export type StudentRow = {
  id: string;
  user_id: string;
  nome: string;
  idade: number | null;
  client_id: string | null;
  condicao: string | null;
  nivel: string | null;
  faixa_etaria: string | null;
  turma: string | null;
  observacoes: string | null;
  aee: string | null;
  nivel_suporte: string | null;
  cid: string | null;
  cids: string[] | null;
  data: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  ano_referencia_pedagogico?: string | null;
};

export function deriveInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "AL"
  );
}

export function parseIdade(age: string): number | null {
  const m = /(\d+)/.exec(age || "");
  return m ? Number(m[1]) : null;
}

export function rowToUI(r: StudentRow): StudentUI {
  const extra = (r.data ?? {}) as Partial<StudentUI> & Record<string, unknown>;
  const name = r.nome;
  return {
    id: r.id,
    name,
    initials: (extra.initials as string) || deriveInitials(name),
    age: (extra.age as string) ?? (r.idade != null ? `${r.idade} anos` : "—"),
    turma: r.turma ?? "Sem turma",
    diag: r.condicao ?? "",
    cid: r.cid ?? "",
    cids: Array.isArray(r.cids) ? r.cids.filter((c) => !!c && c.trim() !== "") : [],
    aee: r.aee ?? "",
    anoEscolar: (extra.anoEscolar as string) ?? undefined,
    anoReferenciaPedagogico:
      (r.ano_referencia_pedagogico ?? undefined) ||
      ((extra.anoReferenciaPedagogico as string) ?? undefined),
    featured: (extra.featured as boolean) ?? undefined,
    anamnese: (extra.anamnese as string) ?? "0/14",
    registros: (extra.registros as string) ?? "0",
    trend: (extra.trend as string) ?? "—",
    trendTone: (extra.trendTone as StudentUI["trendTone"]) ?? "muted",
    birth: (extra.birth as string) ?? undefined,
    notes: (extra.notes as string) ?? r.observacoes ?? undefined,
    pcd: (extra.pcd as string) ?? undefined,
    createdAt: r.created_at,
  };
}
