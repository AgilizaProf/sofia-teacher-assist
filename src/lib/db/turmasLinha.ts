// Conversão pura da linha de turmas para o formato das telas (sem banco).

export type TurmaUI = {
  id: string;
  name: string;
  school: string;
  grade: string;
  shift: string;
  students: string;
  curriculo_id: string | null;
};

export type TurmaInput = Omit<TurmaUI, "id">;

export type TurmaRow = {
  id: string;
  user_id: string;
  nome: string;
  escola: string | null;
  ano: string | null;
  turno: string | null;
  qtd_alunos: string | null;
  curriculo_id: string | null;
  data: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export function rowToUI(r: TurmaRow): TurmaUI {
  return {
    id: r.id,
    name: r.nome,
    school: r.escola ?? "",
    grade: r.ano ?? "",
    shift: r.turno ?? "",
    students: r.qtd_alunos ?? "",
    curriculo_id: r.curriculo_id ?? null,
  };
}
