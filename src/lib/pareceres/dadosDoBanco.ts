// Os dados da tela de Pareceres montados a partir do que está guardado na
// conta (as mesmas tabelas e chaves que o app lê). É o que o WhatsApp usa para
// pedir o parecer com o mesmo código do app. Sem React, navegador ou Supabase.
import { rowToUI as alunoDaLinha, type StudentRow } from "@/lib/db/inclusaoLinha";
import { rowToUI as turmaDaLinha, type TurmaRow } from "@/lib/db/turmasLinha";
import { sanear } from "@/lib/alfabetizacao/resumo";
import type { AlfaDados } from "@/lib/alfabetizacao/tipos";
import { peiPdiPorAluno, type LinhaPeiPdi } from "@/lib/pei/resumoPeiPdi";
import { lerResultados, type EntradaDiario } from "@/lib/pareceres/evidencias";
import { eiDoPerfil } from "@/lib/ei/eiDoPerfil";
import {
  comoAnotacao,
  comoDiario,
  ehDaTurma,
  ehPedido,
  juntarDiario,
  type Linha,
} from "@/lib/whatsapp/anotacoesPuras";
import {
  alunoDaLista,
  alunoPorId,
  periodoDoAluno,
  turmaPorNome,
  type AlunoDoPedido,
  type CurriculoDoParecer,
  type DadosDoParecer,
  type ParecerNarrativo,
  type PeriodoAlunoOverride,
  type TipoPeriodo,
} from "@/lib/pareceres/pedidoDoParecer";

/** As chaves de app_snapshots que a tela de Pareceres usa. */
export const CHAVES_DO_PARECER = [
  "rel_bncc",
  "rel_bncc_year",
  "rel_bncc_obs",
  "inc_anam",
  "inc_pei",
  "inc_reg",
  "plan_m6_entries",
  "alfa_dados",
  "simulados_dados",
  "rel_parecer",
  "rel_parecer_hist",
  "rel_tipo_periodo",
  "rel_tipo_periodo_por_turma",
  "rel_periodo_por_aluno",
  "dash_schools",
] as const;

export type DadosGuardados = {
  /** app_snapshots: chave → data. */
  snapshots: Record<string, unknown>;
  alunos: StudentRow[];
  turmas: TurmaRow[];
  curriculos: Array<CurriculoDoParecer & { status?: string | null }>;
  peiPdi: LinhaPeiPdi[];
  /** whatsapp_entradas com status "confirmado", mais nova primeiro. */
  entradas: Linha[];
  perfil: { etapa_ensino?: string | null; nivel_ensino?: string | null } | null;
};

const objeto = <T>(v: unknown, padrao: T): T =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as T) : padrao;
const lista = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const TIPOS: TipoPeriodo[] = ["Bimestral", "Trimestral", "Semestral", "Anual"];

export function dadosDoParecerGuardados(g: DadosGuardados): DadosDoParecer {
  const s = g.snapshots;
  const alunosUi = g.alunos.map(alunoDaLinha);
  // Igual à tela: aluno sem nome fica fora; um por id.
  const vistos = new Set<string>();
  const alunos = alunosUi
    .filter((a) => a.name.trim())
    .map(alunoDaLista)
    .filter((a) => (vistos.has(a.id) ? false : (vistos.add(a.id), true)));
  // Anotações da turma só entram no diário quando a professora tem uma turma.
  const turmasDosAlunos = [...new Set(alunosUi.map((a) => (a.turma || "").trim()).filter(Boolean))];
  const diarioEntradas = juntarDiario<EntradaDiario & { id?: string; criadoEm?: string }>(
    lista<EntradaDiario>(s.plan_m6_entries),
    comoDiario(
      g.entradas.filter(ehDaTurma).map(comoAnotacao),
      turmasDosAlunos.length === 1 ? turmasDosAlunos[0] : "",
    ),
  );
  const tipo = s.rel_tipo_periodo as TipoPeriodo;
  return {
    isEi: eiDoPerfil(g.perfil),
    alunos,
    turmas: g.turmas.map(turmaDaLinha),
    curriculosAtivos: g.curriculos.filter((c) => c.status === "ativo"),
    yearOverride: objeto(s.rel_bncc_year, {}),
    bnccByAluno: objeto(s.rel_bncc, {}),
    bnccObsByAluno: objeto(s.rel_bncc_obs, {}),
    anamByStudent: objeto(s.inc_anam, {}),
    peiByStudent: objeto(s.inc_pei, {}),
    regByStudent: objeto(s.inc_reg, {}),
    acharPeiPdi: peiPdiPorAluno(g.peiPdi),
    anotacoesCelular: g.entradas
      .filter((l) => !ehPedido(l.payload) && (l.aluno_id || l.aluno_nome))
      .map(comoAnotacao),
    diarioEntradas,
    alfaDados: sanear(objeto<Partial<AlfaDados>>(s.alfa_dados, {})),
    provas: lerResultados(s.simulados_dados),
    parecerHist: objeto<Record<string, ParecerNarrativo[]>>(s.rel_parecer_hist, {}),
    tipoPeriodo: TIPOS.includes(tipo) ? tipo : "Bimestral",
    tipoPeriodoByTurma: objeto(s.rel_tipo_periodo_por_turma, {}),
    periodoByAluno: objeto<Record<string, PeriodoAlunoOverride>>(s.rel_periodo_por_aluno, {}),
  };
}

/**
 * O cabeçalho do parecer impresso, como a tela de Pareceres monta: turma,
 * escola (a da turma, quando cadastrada em Escolas), período e observações.
 */
export function identificacaoParaImprimir(
  d: DadosDoParecer,
  a: AlunoDoPedido,
  dashSchools: unknown,
  parecer?: Pick<ParecerNarrativo, "tipo_relatorio" | "nivel_ensino"> | null,
) {
  const cls = turmaPorNome(d, a.turma);
  const escola = lista<{ name?: string }>(dashSchools).find((s) => s.name === cls?.school)?.name;
  return {
    aluno: a.nome,
    turma: a.turma,
    escola: escola || "",
    periodo: periodoDoAluno(d, a.id, a.turma).tituloLower,
    pcd: a.pcd,
    observacoes: alunoPorId(d, a.id)?.notes ?? "",
    // Mesmo critério da nota no fim do parecer impresso.
    infantil:
      parecer?.tipo_relatorio === "parecer_descritivo" ||
      /infantil/i.test(String(parecer?.nivel_ensino || "")),
  };
}
