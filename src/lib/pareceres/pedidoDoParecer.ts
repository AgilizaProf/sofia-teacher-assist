// Montagem do pedido de parecer descritivo à Sofia (função gerar-parecer-inclusao).
//
// É o MESMO código para os dois caminhos:
//   - Pareceres no app (src/pages/Relatorios.tsx), com os dados da tela;
//   - pedido pelo WhatsApp (supabase/functions/whatsapp-webhook), com os mesmos
//     dados lidos da conta (app_snapshots, alunos, turmas, currículos, PEI,
//     anotações). O webhook usa uma cópia empacotada deste arquivo, gerada por
//     scripts/gerar-pedido-parecer.mjs (um teste confere que está em dia).
//
// Por isso este arquivo e o que ele importa não podem usar React, o navegador
// nem o cliente do Supabase.
import { formatTurmaGrade } from "@/lib/turmaGrade";
import { inferirNivelEnsino } from "@/lib/sofia/nivelEnsino";
import { matchAnoCurriculo } from "@/lib/curriculo/matchAno";
import { resumoDoAluno } from "@/lib/alfabetizacao/resumo";
import type { AlfaDados } from "@/lib/alfabetizacao/tipos";
import { resumoPeiPdi, type LinhaPeiPdi } from "@/lib/pei/resumoPeiPdi";
import {
  provasDoAluno,
  textoDiario,
  textoProvas,
  type EntradaDiario,
  type ResultadoProva,
} from "@/lib/pareceres/evidencias";
import { registrosComCelular, type AnotacaoCelular } from "@/lib/whatsapp/anotacoesPuras";
import {
  BNCC_INCLUSAO,
  BNCC_STATUS,
  BNCC_STATUS_EI,
  EI_CAMPOS_EXPERIENCIA,
  EI_DIREITOS_APRENDIZAGEM,
  YEAR_OPTIONS,
  bnccAreasFor,
  isEiTurma,
  normalizeTurmaName,
  type BnccArea,
  type BnccStatus,
} from "@/lib/pareceres/bnccRubrica";

export type TipoPeriodo = "Bimestral" | "Trimestral" | "Semestral" | "Anual";
export type PeriodoAlunoOverride = { tipo: TipoPeriodo; num: number; ano: number };

export type ParecerNarrativo = {
  titulo?: string;
  resumo?: string;
  evolucao?: string;
  campos?: { campo: string; texto: string }[];
  versao_familia?: { texto: string; destaques?: string[]; geradoEm?: string };
  pedagogico?: string;
  comportamental?: string;
  sensorial?: string;
  familia?: string;
  avancos?: string[];
  desafios?: string[];
  encaminhamentos?: string[];
  comunicacao_familias?: string;
  texto?: string;
  periodoLabel?: string;
  formato?: "topicos" | "texto";
  geradoEm?: string;
  tipo_relatorio?: "parecer_descritivo" | "relatorio_fundamental" | "relatorio_medio";
  nivel_ensino?: string;
};

/** Aluno como a tela de Pareceres lista (id "db:<uuid>"). */
export type AlunoDoParecer = {
  id: string;
  name: string;
  classRef: string;
  pcd: string;
  notes?: string;
  birth?: string;
  anoEscolar?: string;
  anoReferenciaPedagogico?: string;
};

export type TurmaDoParecer = {
  name: string;
  school?: string;
  grade?: string;
  curriculo_id?: string | null;
};

export type CurriculoDoParecer = {
  id: string;
  municipio: string;
  estado?: string;
  habilidades: Array<{ codigo?: string; descricao: string; ano: string; disciplina?: string }>;
};

/** Tudo o que a tela de Pareceres usa para montar o pedido. */
export type DadosDoParecer = {
  /** Perfil da professora em Educação Infantil. */
  isEi: boolean;
  alunos: AlunoDoParecer[];
  turmas: TurmaDoParecer[];
  curriculosAtivos: CurriculoDoParecer[];
  yearOverride: Record<string, string>;
  bnccByAluno: Record<string, Record<string, BnccStatus>>;
  bnccObsByAluno: Record<string, string>;
  anamByStudent: Record<string, Record<string, unknown>>;
  peiByStudent: Record<string, Record<string, unknown>>;
  regByStudent: Record<string, Array<{ when: string; cat: string; body: string }>>;
  acharPeiPdi: (alunoId: string, nome: string) => LinhaPeiPdi | undefined;
  anotacoesCelular: AnotacaoCelular[];
  diarioEntradas: EntradaDiario[];
  alfaDados: AlfaDados;
  provas: ResultadoProva[];
  parecerHist: Record<string, ParecerNarrativo[]>;
  tipoPeriodo: TipoPeriodo;
  tipoPeriodoByTurma: Record<string, TipoPeriodo>;
  periodoByAluno: Record<string, PeriodoAlunoOverride>;
  /** Para testes; no app é a data de hoje. */
  hoje?: Date;
};

export type AlunoDoPedido = { id: string; nome: string; turma: string; pcd: string };

// Inclusão guarda anamnese, PEI e registros pelo id do aluno no banco; a
// lista usa "db:<id>".
export const doInc = <T>(mapa: Record<string, T>, id: string): T | undefined =>
  mapa[id.startsWith("db:") ? id.slice(3) : id] ?? mapa[id];

export const alunoPorId = (d: DadosDoParecer, id: string) => d.alunos.find((s) => s.id === id);

export function turmaPorNome(d: DadosDoParecer, turma?: string | null): TurmaDoParecer | null {
  const nome = normalizeTurmaName(turma);
  if (!nome) return null;
  return d.turmas.find((t) => normalizeTurmaName(t.name) === nome) ?? null;
}

export function contextoPedagogico(d: DadosDoParecer, id: string, turma?: string | null) {
  const aluno = alunoPorId(d, id);
  const cls = turmaPorNome(d, turma);
  const candidatos = [
    d.yearOverride[id],
    aluno?.anoReferenciaPedagogico,
    aluno?.anoEscolar,
    cls?.grade,
    turma,
  ]
    .map((v) => (v || "").trim())
    .filter(Boolean);
  const ehEi =
    d.isEi ||
    isEiTurma(aluno?.anoReferenciaPedagogico) ||
    isEiTurma(aluno?.anoEscolar) ||
    isEiTurma(cls?.grade) ||
    inferirNivelEnsino(turma || "") === "Educação Infantil";
  const nivelTexto =
    candidatos.find((v) =>
      ehEi ? isEiTurma(v) : inferirNivelEnsino(v) !== null || /^\d{1,2}$/.test(v),
    ) ??
    candidatos[0] ??
    "";
  const anoEscolar = (
    aluno?.anoEscolar ||
    cls?.grade ||
    aluno?.anoReferenciaPedagogico ||
    ""
  ).trim();
  const anoReferenciaPedagogico = (
    d.yearOverride[id] ||
    aluno?.anoReferenciaPedagogico ||
    (ehEi ? aluno?.anoEscolar : "") ||
    cls?.grade ||
    aluno?.anoEscolar ||
    ""
  ).trim();
  return { aluno, cls, ehEi, nivelTexto, anoEscolar, anoReferenciaPedagogico };
}

export function anoDoAluno(d: DadosDoParecer, id: string, turma: string): string {
  const { ehEi, anoReferenciaPedagogico, anoEscolar, nivelTexto } = contextoPedagogico(
    d,
    id,
    turma,
  );
  if (ehEi) return ""; // Educação Infantil não usa ano do Fundamental
  const g = (anoReferenciaPedagogico || anoEscolar || nivelTexto).replace(/\D/g, "");
  return g && YEAR_OPTIONS.includes(g) ? g : ""; // sem chute para o 2º ano
}

export function curriculoDaTurma(d: DadosDoParecer, turma?: string | null) {
  const turmaAtual = turmaPorNome(d, turma);
  if (!turmaAtual?.curriculo_id) return null;
  return d.curriculosAtivos.find((c) => c.id === turmaAtual.curriculo_id) ?? null;
}

/** EI por aluno: usa o grade da turma (ex.: "pre-2", "maternal-1"). */
export function ehEiAluno(d: DadosDoParecer, turma: string, alunoId?: string): boolean {
  if (d.isEi) return true; // perfil docente em EI: trata tudo como EI
  if (alunoId) return contextoPedagogico(d, alunoId, turma).ehEi;
  const cls = turmaPorNome(d, turma);
  return isEiTurma(cls?.grade) || inferirNivelEnsino(turma) === "Educação Infantil";
}

export const statusDoNivel = (d: DadosDoParecer, turma: string, alunoId?: string) =>
  ehEiAluno(d, turma, alunoId) ? BNCC_STATUS_EI : BNCC_STATUS;

export const rotuloDoStatus = (
  d: DadosDoParecer,
  turma: string,
  k?: BnccStatus,
  alunoId?: string,
) => statusDoNivel(d, turma, alunoId).find((x) => x.k === k)?.label || "Não observada";

export function areasDoAluno(
  d: DadosDoParecer,
  id: string,
  turma: string,
  pcd?: string,
): BnccArea[] {
  // Educação Infantil tem prioridade absoluta: sempre usar os Campos de
  // Experiência da BNCC Infantil, mesmo quando há currículo municipal
  // configurado (currículos costumam ser do Ensino Fundamental).
  if (ehEiAluno(d, turma, id)) {
    const base = EI_CAMPOS_EXPERIENCIA;
    if (pcd) return [...base, { area: "Inclusão (PEI)", comps: BNCC_INCLUSAO }];
    return base;
  }
  const curriculo = curriculoDaTurma(d, turma);
  // Quando há currículo municipal ativo, agrupa as habilidades por disciplina
  // e usa como competências no modal — substituindo a lista BNCC hardcoded.
  if (curriculo && Array.isArray(curriculo.habilidades) && curriculo.habilidades.length > 0) {
    const turmaAtual = turmaPorNome(d, turma);
    const alvoAno =
      d.yearOverride[id] || formatTurmaGrade(turmaAtual?.grade) || turmaAtual?.grade || turma;
    const habFiltradas = curriculo.habilidades.filter((h) => matchAnoCurriculo(alvoAno, h.ano));
    const habs = habFiltradas.length > 0 ? habFiltradas : curriculo.habilidades;
    const porDisc: Record<string, string[]> = {};
    habs.forEach((h) => {
      const disc = h.disciplina || "Geral";
      if (!porDisc[disc]) porDisc[disc] = [];
      const label = h.codigo ? `[${h.codigo}] ${h.descricao}` : h.descricao;
      if (porDisc[disc].length < 12) porDisc[disc].push(label);
    });
    const base: BnccArea[] = Object.entries(porDisc).map(([area, comps]) => ({ area, comps }));
    if (pcd) return [...base, { area: "Inclusão (PEI)", comps: BNCC_INCLUSAO }];
    return base;
  }
  // Fallback: BNCC hardcoded por ano do Ensino Fundamental.
  const base = bnccAreasFor(anoDoAluno(d, id, turma));
  if (pcd) return [...base, { area: "Inclusão (PEI)", comps: BNCC_INCLUSAO }];
  return base;
}

const qtdPeriodos = (t: TipoPeriodo) =>
  t === "Bimestral" ? 4 : t === "Trimestral" ? 3 : t === "Semestral" ? 2 : 1;
const nomePeriodo = (t: TipoPeriodo) =>
  t === "Bimestral"
    ? "bimestre"
    : t === "Trimestral"
      ? "trimestre"
      : t === "Semestral"
        ? "semestre"
        : "ano letivo";

type DadosDoPeriodo = Pick<
  DadosDoParecer,
  "periodoByAluno" | "tipoPeriodo" | "tipoPeriodoByTurma" | "hoje"
>;

export function tipoPeriodoDaTurma(d: DadosDoPeriodo, turma?: string | null): TipoPeriodo {
  if (turma && d.tipoPeriodoByTurma[turma]) return d.tipoPeriodoByTurma[turma];
  return d.tipoPeriodo;
}

/** Período resolvido por aluno (override individual > padrão da turma > padrão global). */
export function periodoDoAluno(d: DadosDoPeriodo, alunoId: string, turma?: string | null) {
  const hoje = d.hoje ?? new Date();
  const ov = d.periodoByAluno[alunoId];
  const tipo: TipoPeriodo = ov?.tipo ?? tipoPeriodoDaTurma(d, turma);
  const qtd = qtdPeriodos(tipo);
  const numAuto = (() => {
    const m = hoje.getMonth() + 1;
    return Math.min(qtd, Math.ceil((m * qtd) / 12));
  })();
  const num = Math.min(qtd, Math.max(1, ov?.num ?? numAuto));
  const ano = ov?.ano ?? hoje.getFullYear();
  const nome = nomePeriodo(tipo);
  const tituloLower = tipo === "Anual" ? "ano letivo" : `${num}º ${nome}`;
  const label = `${tituloLower} · ${ano}`;
  return { tipo, qtd, num, ano, nome, tituloLower, label };
}

export function descricaoDoc(tipo: string, nomeAluno?: string | null): string {
  return nomeAluno && nomeAluno.trim() ? `${tipo} — ${nomeAluno.trim()}` : tipo;
}

/** Converte slugs ("pre-2", "2") em rótulos legíveis ("Pré II (EI)", "2º ano EF"). */
const prettyGrade = (raw?: string | null) => {
  const t = (raw || "").trim();
  if (!t) return "";
  const fmt = formatTurmaGrade(t);
  return fmt || t;
};

/** Registros escritos sobre o aluno que entram no parecer (como o app usa). */
export function registrosDoParecer(d: DadosDoParecer, a: AlunoDoPedido) {
  // Registros do diário de inclusão (inc_reg) só entram para PCD. As
  // anotações que a professora mandou pelo WhatsApp entram para todo aluno.
  const ehPcd = !!(a.pcd && a.pcd.trim());
  return registrosComCelular(
    ehPcd ? doInc(d.regByStudent, a.id) : [],
    d.anotacoesCelular,
    a.id,
    a.nome,
  )
    .slice(0, 50)
    .map((r) => ({ when: r.when, cat: r.cat, body: r.body }));
}

/**
 * Quantas informações escritas a professora tem sobre o aluno: registros e
 * anotações, entradas do diário que citam o aluno e as observações dela na
 * avaliação. É o que o WhatsApp confere antes de gerar (mínimo 5).
 */
export function informacoesDoAluno(d: DadosDoParecer, a: AlunoDoPedido): number {
  const registros = registrosDoParecer(d, a).filter((r) => (r.body || "").trim()).length;
  const ids = [a.id, a.id.replace(/^db:/, "")];
  const doDiario = d.diarioEntradas.filter(
    (e) =>
      (e.alunoIds ?? []).some((id) => ids.includes(id)) ||
      // Diário sem marcação de aluno: conta quando cita o nome completo.
      (!!a.nome.trim() &&
        `${e.title || ""} ${e.text || ""}`.toLowerCase().includes(a.nome.trim().toLowerCase())),
  ).length;
  const obs = d.bnccObsByAluno[a.id]?.trim() ? 1 : 0;
  return registros + doDiario + obs;
}

/**
 * O corpo do pedido à função gerar-parecer-inclusao, como a tela de Pareceres
 * monta, e o que a tela grava junto do parecer.
 */
export function montarPedidoDoParecer(
  d: DadosDoParecer,
  a: AlunoDoPedido,
  formatoEfetivo: "topicos" | "texto",
) {
  const areas = areasDoAluno(d, a.id, a.turma, a.pcd);
  const rub = d.bnccByAluno[a.id] || {};
  const ei = ehEiAluno(d, a.turma, a.id);
  const linhas = areas
    .map((area, ai) => {
      const itens = area.comps
        .map((c, ci) => {
          const lbl = rotuloDoStatus(d, a.turma, rub[`${ai}.${ci}`], a.id);
          return `  - ${c}: ${lbl}`;
        })
        .join("\n");
      return `${area.area}\n${itens}`;
    })
    .join("\n\n");
  const leituraEscrita = resumoDoAluno(d.alfaDados, a.id, a.nome);
  const { aluno, cls, nivelTexto, anoEscolar, anoReferenciaPedagogico } = contextoPedagogico(
    d,
    a.id,
    a.turma,
  );
  const periodoResolvido = periodoDoAluno(d, a.id, a.turma);
  const tipoPeriodoAluno = periodoResolvido.tipo;
  const periodoLabel = periodoResolvido.label;
  const gradeRaw = (nivelTexto || cls?.grade || "").trim();
  const isMedio = /medio|médio|EM\b/i.test(`${gradeRaw} ${anoEscolar} ${a.turma}`);
  const anoEscolarLabel = prettyGrade(anoEscolar);
  const anoReferenciaPedagogicoLabel = prettyGrade(anoReferenciaPedagogico) || anoEscolarLabel;
  const nivelTextoLabel = prettyGrade(nivelTexto) || nivelTexto;
  const nivelEnsino = ei ? "Educação Infantil" : isMedio ? "Ensino Médio" : "Ensino Fundamental";
  const tipoRelatorio: ParecerNarrativo["tipo_relatorio"] = ei
    ? "parecer_descritivo"
    : isMedio
      ? "relatorio_medio"
      : "relatorio_fundamental";
  const instrucoesEI = ei
    ? `\n\nINSTRUÇÕES OBRIGATÓRIAS (Educação Infantil):\nGere um PARECER DESCRITIVO para criança da Educação Infantil. Use linguagem afetiva, humanizada e acessível à família. Cite os Campos de Experiência da BNCC Infantil trabalhados (${EI_CAMPOS_EXPERIENCIA.map((c) => c.area).join("; ")}). Use os Direitos de Aprendizagem como base da avaliação (${EI_DIREITOS_APRENDIZAGEM}). NUNCA use linguagem comparativa entre crianças ou capacitista. Descreva o desenvolvimento de forma narrativa e individualizada. NUNCA mencione ou cite que a informação veio de "observações", "registros", "anotações" ou notas do(a) educador(a) — escreva sempre como conhecimento direto sobre a criança. Prefira expressões como "está desenvolvendo", "demonstra interesse em", "avança em", "em construção" — nunca "não sabe", "não consegue", "fraco" ou similares.`
    : `\n\nINSTRUÇÕES OBRIGATÓRIAS (regra de redação inviolável):\nNUNCA mencione, cite ou faça referência a que a informação veio de "observações", "registros", "anotações", "diário", "anamnese", "PEI", "rubrica BNCC" ou "notas do(a) professor(a)". Escreva sempre como conhecimento direto e consolidado sobre o(a) aluno(a). Evite expressões como "segundo as observações", "de acordo com os registros", "conforme observado", "com base na anamnese" ou "as anotações indicam" — descreva os fatos diretamente, sem citar a origem.`;
  const peiResumo = [
    a.pcd ? `Condição/PCD: ${a.pcd}` : "",
    anoReferenciaPedagogicoLabel || anoEscolarLabel || nivelTextoLabel
      ? `Ano/Etapa: ${anoReferenciaPedagogicoLabel || anoEscolarLabel || nivelTextoLabel}`
      : "",
    `Nível de ensino: ${nivelEnsino}`,
    aluno?.notes ? `Observações: ${aluno.notes}` : "",
    instrucoesEI,
  ]
    .filter(Boolean)
    .join("\n");
  // Inclusão (anamnese/PEI) só entra para alunos PCD. Para não-PCD,
  // ignoramos esses dados na geração — sem apagá-los (Opção B).
  const ehPcd = !!(a.pcd && a.pcd.trim());
  const anamData = ehPcd ? doInc(d.anamByStudent, a.id) : undefined;
  const anamResumoTexto = anamData
    ? Object.entries(anamData)
        .filter(([, v]) => v && typeof v === "object")
        .map(([k, v]) => `${k}: ${JSON.stringify(v).slice(0, 200)}`)
        .join("\n")
    : "";
  const peiDoAluno = ehPcd ? doInc(d.peiByStudent, a.id) : undefined;
  const peiPdi = ehPcd
    ? d.acharPeiPdi(a.id.startsWith("db:") ? a.id.slice(3) : a.id, a.nome)
    : undefined;
  const peiResumoCompleto = peiDoAluno
    ? [
        peiDoAluno.objetivos ? `Objetivos: ${peiDoAluno.objetivos}` : "",
        peiDoAluno.estrategias ? `Estratégias: ${peiDoAluno.estrategias}` : "",
        peiDoAluno.adaptacoes ? `Adaptações: ${peiDoAluno.adaptacoes}` : "",
        peiPdi ? resumoPeiPdi(peiPdi) : "",
        peiResumo,
      ]
        .filter(Boolean)
        .join("\n")
    : peiPdi
      ? [resumoPeiPdi(peiPdi), peiResumo].filter(Boolean).join("\n")
      : peiResumo;
  const registrosDoAluno = registrosDoParecer(d, a);

  // Parecer do período anterior (do histórico) p/ a IA descrever a evolução (longitudinal).
  const anteriores = (d.parecerHist[a.id] || []).filter(
    (p) => p.periodoLabel && p.periodoLabel !== periodoLabel,
  );
  const parecerAnterior = anteriores.length ? anteriores[anteriores.length - 1] : null;
  const parecerAnteriorTexto = parecerAnterior
    ? parecerAnterior.formato === "texto" && parecerAnterior.texto
      ? parecerAnterior.texto
      : [
          parecerAnterior.resumo,
          parecerAnterior.pedagogico,
          parecerAnterior.comportamental,
          parecerAnterior.sensorial,
          parecerAnterior.familia,
          parecerAnterior.avancos?.length ? `Avanços: ${parecerAnterior.avancos.join("; ")}` : "",
          parecerAnterior.desafios?.length
            ? `Desafios: ${parecerAnterior.desafios.join("; ")}`
            : "",
          parecerAnterior.comunicacao_familias,
        ]
          .filter(Boolean)
          .join("\n")
    : "";

  const body = {
    descricaoCobranca: descricaoDoc("Parecer descritivo", a.nome),
    aluno: a.nome,
    diagnostico: a.pcd || "",
    periodo: tipoPeriodoAluno,
    intervalo: periodoLabel,
    formato: formatoEfetivo || "topicos",
    anamneseResumo: anamResumoTexto,
    peiResumo: peiResumoCompleto,
    observacoesProfessor: d.bnccObsByAluno[a.id]?.trim() || "",
    avaliacaoBncc: [
      linhas,
      leituraEscrita
        ? `Leitura e escrita (níveis confirmados pela professora)\n  - ${leituraEscrita}`
        : "",
      textoProvas(provasDoAluno(d.provas, a.nome, a.turma)),
      textoDiario(d.diarioEntradas, a.turma, a.nome, [a.id, a.id.replace(/^db:/, "")]),
    ]
      .filter(Boolean)
      .join("\n\n"),
    temPeiReal: Boolean(peiDoAluno || peiPdi),
    parecerAnteriorTexto,
    parecerAnteriorIntervalo: parecerAnterior?.periodoLabel || "",
    registros: registrosDoAluno,
    nivel_ensino: nivelEnsino,
    tipo_relatorio: tipoRelatorio,
    anoEscolar: anoEscolarLabel || "",
    anoReferenciaPedagogico: anoReferenciaPedagogicoLabel || "",
    anoReferenciaInstrucao: ei
      ? `Trata-se de Educação Infantil${anoReferenciaPedagogicoLabel ? ` (${anoReferenciaPedagogicoLabel})` : ""}. NÃO converter para ano do Ensino Fundamental. Estruture o parecer exclusivamente pelos Campos de Experiência e pelos Direitos de Aprendizagem da BNCC, com linguagem afetiva e narrativa adequada à faixa etária.`
      : "",
    // Regra: relatórios e pareceres SEMPRE seguem a BNCC, independente
    // do currículo municipal anexado/vinculado à turma. Os currículos
    // anexados são usados apenas no Planejamento e no chat da Sofia.
    curriculo_municipal: null,
  };
  return {
    body,
    ei,
    periodoLabel,
    periodo: periodoResolvido,
    tipoRelatorio,
    nivelEnsino,
    registrosDoAluno,
    anamResumoTexto,
    temPei: Boolean(peiDoAluno),
  };
}

/** O parecer como a tela grava (rel_parecer e rel_parecer_hist). */
export function parecerParaGuardar(
  gerado: ParecerNarrativo,
  pedido: Pick<
    ReturnType<typeof montarPedidoDoParecer>,
    "periodoLabel" | "tipoRelatorio" | "nivelEnsino"
  >,
  formatoEfetivo: "topicos" | "texto",
  agora: Date = new Date(),
  /** Fuso para a data gravada; o app usa o do aparelho, o WhatsApp o de São Paulo. */
  fuso?: string,
): ParecerNarrativo {
  return {
    ...gerado,
    periodoLabel: pedido.periodoLabel,
    formato: (formatoEfetivo || "topicos") as "topicos" | "texto",
    geradoEm: agora.toLocaleString("pt-BR", fuso ? { timeZone: fuso } : undefined),
    tipo_relatorio: pedido.tipoRelatorio,
    nivel_ensino: pedido.nivelEnsino,
  };
}

/** Histórico: 1 parecer por período — substitui o mesmo período, preserva os anteriores. */
export function historicoComParecer(
  hist: Record<string, ParecerNarrativo[]>,
  alunoId: string,
  parecer: ParecerNarrativo,
): Record<string, ParecerNarrativo[]> {
  return {
    ...hist,
    [alunoId]: [
      ...(hist[alunoId] || []).filter((p) => p.periodoLabel !== parecer.periodoLabel),
      parecer,
    ],
  };
}

/** Aluno do banco (alunos_inclusao, já no formato das telas) como a lista de Pareceres. */
export function alunoDaLista(s: {
  id: string;
  name: string;
  turma?: string;
  birth?: string;
  diag?: string;
  pcd?: string;
  notes?: string;
  anoEscolar?: string;
  anoReferenciaPedagogico?: string;
}): AlunoDoParecer {
  return {
    id: `db:${s.id}`,
    name: s.name,
    classRef: s.turma && s.turma !== "Sem turma" ? s.turma : "",
    birth: s.birth ?? "",
    pcd: s.diag || s.pcd || "nao",
    notes: s.notes ?? "",
    anoEscolar: s.anoEscolar,
    anoReferenciaPedagogico: s.anoReferenciaPedagogico,
  };
}

/** "nao" (sem PCD) vira vazio, como a tela faz ao abrir o aluno. */
export function pcdDoAluno(pcd?: string): string {
  return pcd && pcd !== "nao" ? pcd : "";
}

const temTexto = (v: unknown): boolean => typeof v === "string" && v.trim().length > 0;

/** Parecer só conta como gerado se tiver texto de verdade (N1). */
export function parecerTemConteudo(p?: ParecerNarrativo | null): boolean {
  return (
    !!p &&
    (temTexto(p.texto) ||
      temTexto(p.resumo) ||
      temTexto(p.pedagogico) ||
      (Array.isArray(p.campos) && p.campos.some((c) => temTexto(c?.texto))))
  );
}
