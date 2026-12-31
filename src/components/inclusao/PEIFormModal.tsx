import { useEffect, useMemo, useRef, useState } from "react";
import { leisCurtoInclusao } from "@/lib/inclusao/leisInclusao";
import { X, Save, Printer, Plus, Trash2, Sparkles, Wand2, CheckCircle2, FileText, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { anotarSaida } from "@/lib/admin/registroDeUso";
import { usePersistentState } from "@/lib/persist/usePersistentState";
import { useUser } from "@/lib/mockData";
import { printPEIDocument } from "@/lib/print/peiPrint";
import { useKeyboardAwareModal } from "@/hooks/useKeyboardAwareModal";
import { PEISuggestions, appendText } from "./PEISuggestions";
import { ModeloRedeModal } from "./ModeloRedeModal";
import { nivelDoTexto } from "@/lib/pei/bncc";

type Aluno = {
  id: string;
  name: string;
  diag?: string;
  cid?: string;
  anoEscolar?: string;
  /** Ano de referência pedagógico (pode ser anterior ao da matrícula). */
  anoReferencia?: string;
  turma?: string;
  idade?: number | string;
  aee?: string;
};

export type Objetivo = {
  id: string;
  texto: string;
  prazo: "curto" | "medio" | "longo";
  status: "nao_iniciado" | "em_andamento" | "atingido" | "revisar";
  criterios: string;
};

export type MetaCurta = {
  id: string;
  meta: string;
  indicador: string;
  area: string; // cognitiva | social | motora | comunicacao | autonomia
  status?: "a_fazer" | "em_construcao" | "realizado"; // progresso da meta (alimenta a KPI de Inclusão)
};

export type AreaAvaliacao =
  | "leitura_escrita" | "raciocinio_logico" | "motor_fino" | "motor_grosso"
  | "linguagem_oral" | "atencao" | "memoria" | "socializacao";

export const AREAS_AVALIACAO: { key: AreaAvaliacao; label: string }[] = [
  { key: "leitura_escrita", label: "Leitura e escrita" },
  { key: "raciocinio_logico", label: "Raciocínio lógico-matemático" },
  { key: "motor_fino", label: "Desenvolvimento motor fino" },
  { key: "motor_grosso", label: "Desenvolvimento motor grosso" },
  { key: "linguagem_oral", label: "Linguagem oral e comunicação" },
  { key: "atencao", label: "Atenção e concentração" },
  { key: "memoria", label: "Memória" },
  { key: "socializacao", label: "Socialização" },
];

export const NIVEIS_AVALIACAO = [
  "Não iniciado", "Em introdução", "Em desenvolvimento", "Consolidando", "Consolidado",
] as const;

export type PEIData = {
  // 1. Identificação e contexto
  protocolo: string;
  vigencia: { inicio: string; fim: string };
  escola: string;
  serie: string;
  dataNascimento: string;
  diagnostico: string;
  cid: string;
  laudoData: string;
  laudoProf: string;
  responsavelNome: string;
  responsavelContato: string;
  dataInicioPEI: string;
  profissionaisEnvolvidos: string[];
  profissionaisNomes: string; // nomes/funções por linha (aparece no documento impresso)
  // 2. Perfil
  potencialidades: string;
  interessesMotivacoes: string;
  estiloAprendizagem: string[];
  formaComunicacao: string[];
  nivelAutonomia: string;
  nivelInteracaoSocial: string;
  comportamentosRelevantes: string;
  comoLidarCrises: string;
  // 3. Histórico
  percursoEscolar: string;
  atendimentosExternos: string;
  resultadosIntervencoes: string;
  // 4. Avaliação pedagógica
  avaliacaoPedagogica: Partial<Record<AreaAvaliacao, { nivel: string; obs: string }>>;
  // 5. Objetivos e metas
  objetivosLongoPrazo: string;
  metasCurtoPrazo: MetaCurta[];
  objetivos: Objetivo[]; // legado
  // 6. Adaptações
  adaptacoesConteudo: string;
  adaptacoesMetodologicas: string;
  adaptacoesAvaliacao: string;
  adaptacoesTempo: string;
  adaptacoesEspaco: string;
  // 7. Estratégias
  estrategiasArea: string;
  recursosPedagogicos: string[];
  recursosPedagogicosOutro: string;
  estrategiasInclusaoColetiva: string;
  // 8. Tecnologia assistiva
  recursosCAA: string[];
  softwaresAplicativos: string;
  adaptacoesFisicasMateriais: string;
  // 9. Apoios e serviços
  frequenciaAEE: string;
  objetivosAEE: string;
  temProfissionalApoio: string;
  funcaoProfissionalApoio: string;
  // 10. Família
  comoFamiliaApoia: string;
  combinadosFamilia: string;
  frequenciaReunioes: string;
  // 11. Revisão
  dataRevisao: string;
  responsavelRevisao: string;
  criteriosAtualizacao: string;
  // Legado mantido para back-compat
  caracterizacao: string;
  habilidadesDesenvolvidas: string;
  pontosForca: string;
  necessidadesApoio: string;
  adaptacoesCurriculares: string;
  adaptacoesAvaliativas: string;
  metodologias: string;
  recursosApoio: string;
  formasAvaliacao: string;
  periodicidadeRevisao: string;
  familiaParticipacao: string;
  acordosFamilia: string;
  equipe: { nome: string; funcao: string }[];
  assinaturas: { professorRegente: string; coordenacao: string; aee: string; familia: string };
  atualizadoEm: string;
};

function blankPEI(): PEIData {
  return {
    protocolo: `PEI-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    vigencia: { inicio: "", fim: "" },
    escola: "",
    serie: "",
    dataNascimento: "",
    diagnostico: "",
    cid: "",
    laudoData: "",
    laudoProf: "",
    responsavelNome: "",
    responsavelContato: "",
    dataInicioPEI: "",
    profissionaisEnvolvidos: [],
    profissionaisNomes: "",
    potencialidades: "",
    interessesMotivacoes: "",
    estiloAprendizagem: [],
    formaComunicacao: [],
    nivelAutonomia: "",
    nivelInteracaoSocial: "",
    comportamentosRelevantes: "",
    comoLidarCrises: "",
    percursoEscolar: "",
    atendimentosExternos: "",
    resultadosIntervencoes: "",
    avaliacaoPedagogica: {},
    objetivosLongoPrazo: "",
    metasCurtoPrazo: [],
    objetivos: [],
    adaptacoesConteudo: "",
    adaptacoesMetodologicas: "",
    adaptacoesAvaliacao: "",
    adaptacoesTempo: "",
    adaptacoesEspaco: "",
    estrategiasArea: "",
    recursosPedagogicos: [],
    recursosPedagogicosOutro: "",
    estrategiasInclusaoColetiva: "",
    recursosCAA: [],
    softwaresAplicativos: "",
    adaptacoesFisicasMateriais: "",
    frequenciaAEE: "",
    objetivosAEE: "",
    temProfissionalApoio: "",
    funcaoProfissionalApoio: "",
    comoFamiliaApoia: "",
    combinadosFamilia: "",
    frequenciaReunioes: "",
    dataRevisao: "",
    responsavelRevisao: "",
    criteriosAtualizacao: "",
    caracterizacao: "",
    habilidadesDesenvolvidas: "",
    pontosForca: "",
    necessidadesApoio: "",
    adaptacoesCurriculares: "",
    adaptacoesAvaliativas: "",
    metodologias: "",
    recursosApoio: "",
    formasAvaliacao: "",
    periodicidadeRevisao: "Bimestral",
    familiaParticipacao: "",
    acordosFamilia: "",
    equipe: [],
    assinaturas: { professorRegente: "", coordenacao: "", aee: "", familia: "" },
    atualizadoEm: "",
  };
}

// ============== Builder de contexto p/ Sofia — só campos preenchidos ==============
export function buildPEIContext(pei: Partial<PEIData> | null | undefined): string {
  if (!pei) return "";
  const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : []);
  const sections: string[] = [];

  // 1. Identificação
  const ident: string[] = [];
  if (s(pei.diagnostico) || s(pei.cid)) ident.push(`Diagnóstico: ${s(pei.diagnostico) || "—"}${s(pei.cid) ? ` (CID ${s(pei.cid)})` : ""}`);
  if (s(pei.laudoData)) ident.push(`Data do laudo: ${s(pei.laudoData)}`);
  if (s(pei.laudoProf)) ident.push(`Profissional do laudo: ${s(pei.laudoProf)}`);
  if (s(pei.responsavelNome)) ident.push(`Responsável legal: ${s(pei.responsavelNome)}`);
  if (s(pei.responsavelContato)) ident.push(`Contato da família: ${s(pei.responsavelContato)}`);
  if (s(pei.escola)) ident.push(`Escola: ${s(pei.escola)}`);
  if (s(pei.serie)) ident.push(`Turma: ${s(pei.serie)}`);
  if (s(pei.dataInicioPEI)) ident.push(`Início do PEI: ${s(pei.dataInicioPEI)}`);
  if (s(pei.vigencia?.fim)) ident.push(`Vigência até: ${s(pei.vigencia?.fim)}`);
  if (arr(pei.profissionaisEnvolvidos).length) ident.push(`Profissionais envolvidos: ${arr(pei.profissionaisEnvolvidos).join(", ")}`);
  if (s(pei.profissionaisNomes)) ident.push(`Nomes dos profissionais: ${s(pei.profissionaisNomes).replace(/\n+/g, "; ")}`);
  if (ident.length) sections.push("IDENTIFICAÇÃO:\n" + ident.join("\n"));

  // 2. Perfil
  const perfil: string[] = [];
  if (s(pei.potencialidades)) perfil.push(`Potencialidades e pontos fortes: ${s(pei.potencialidades)}`);
  if (s(pei.interessesMotivacoes)) perfil.push(`Interesses e motivações: ${s(pei.interessesMotivacoes)}`);
  if (arr(pei.estiloAprendizagem).length) perfil.push(`Estilo de aprendizagem: ${arr(pei.estiloAprendizagem).join(", ")}`);
  if (arr(pei.formaComunicacao).length) perfil.push(`Forma de comunicação: ${arr(pei.formaComunicacao).join(", ")}`);
  if (s(pei.nivelAutonomia)) perfil.push(`Nível de autonomia: ${s(pei.nivelAutonomia)}`);
  if (s(pei.nivelInteracaoSocial)) perfil.push(`Nível de interação social: ${s(pei.nivelInteracaoSocial)}`);
  if (s(pei.comportamentosRelevantes)) perfil.push(`Comportamentos relevantes em sala: ${s(pei.comportamentosRelevantes)}`);
  if (s(pei.comoLidarCrises)) perfil.push(`Como lidar com crises/desregulação: ${s(pei.comoLidarCrises)}`);
  // legado
  if (s(pei.caracterizacao)) perfil.push(`Caracterização: ${s(pei.caracterizacao)}`);
  if (s(pei.habilidadesDesenvolvidas)) perfil.push(`Habilidades já desenvolvidas: ${s(pei.habilidadesDesenvolvidas)}`);
  if (s(pei.pontosForca)) perfil.push(`Pontos de força: ${s(pei.pontosForca)}`);
  if (s(pei.necessidadesApoio)) perfil.push(`Necessidades de apoio: ${s(pei.necessidadesApoio)}`);
  if (perfil.length) sections.push("PERFIL DO ALUNO:\n" + perfil.join("\n"));

  // 3. Histórico
  const hist: string[] = [];
  if (s(pei.percursoEscolar)) hist.push(`Percurso escolar: ${s(pei.percursoEscolar)}`);
  if (s(pei.atendimentosExternos)) hist.push(`Atendimentos externos: ${s(pei.atendimentosExternos)}`);
  if (s(pei.resultadosIntervencoes)) hist.push(`Resultados de intervenções anteriores: ${s(pei.resultadosIntervencoes)}`);
  if (hist.length) sections.push("HISTÓRICO ESCOLAR:\n" + hist.join("\n"));

  // 4. Avaliação pedagógica
  const avalLinhas: string[] = [];
  const av = pei.avaliacaoPedagogica || {};
  for (const a of AREAS_AVALIACAO) {
    const entry = av[a.key];
    if (entry && (s(entry.nivel) || s(entry.obs))) {
      avalLinhas.push(`- ${a.label}: ${s(entry.nivel) || "—"}${s(entry.obs) ? ` (${s(entry.obs)})` : ""}`);
    }
  }
  if (avalLinhas.length) sections.push("AVALIAÇÃO PEDAGÓGICA INICIAL:\n" + avalLinhas.join("\n"));

  // 5. Objetivos e metas
  const objSec: string[] = [];
  if (s(pei.objetivosLongoPrazo)) objSec.push(`Objetivos de longo prazo: ${s(pei.objetivosLongoPrazo)}`);
  const metas = Array.isArray(pei.metasCurtoPrazo) ? pei.metasCurtoPrazo.filter((m) => s(m?.meta)) : [];
  if (metas.length) {
    objSec.push("Metas de curto prazo:\n" + metas.map((m, i) => `  ${i + 1}. [${s(m.area) || "Geral"}] ${s(m.meta)}${s(m.indicador) ? ` · Indicador: ${s(m.indicador)}` : ""}`).join("\n"));
  }
  const objsLeg = Array.isArray(pei.objetivos) ? pei.objetivos.filter((o) => s(o?.texto)) : [];
  if (objsLeg.length) {
    const PRAZO: Record<string, string> = { curto: "curto", medio: "médio", longo: "longo" };
    const STATUS: Record<string, string> = { nao_iniciado: "não iniciado", em_andamento: "em andamento", atingido: "atingido", revisar: "revisar" };
    objSec.push("Objetivos pedagógicos:\n" + objsLeg.map((o, i) => `  ${i + 1}. ${s(o.texto)} — status: ${STATUS[o.status || ""] || "—"}${o.prazo ? ` (${PRAZO[o.prazo] || o.prazo} prazo)` : ""}${s(o.criterios) ? ` · critérios: ${s(o.criterios)}` : ""}`).join("\n"));
  }
  if (objSec.length) sections.push("OBJETIVOS E METAS:\n" + objSec.join("\n"));

  // 6. Adaptações
  const adapt: string[] = [];
  if (s(pei.adaptacoesConteudo)) adapt.push(`Adaptações de conteúdo: ${s(pei.adaptacoesConteudo)}`);
  if (s(pei.adaptacoesMetodologicas)) adapt.push(`Adaptações metodológicas: ${s(pei.adaptacoesMetodologicas)}`);
  if (s(pei.adaptacoesAvaliacao)) adapt.push(`Adaptações de avaliação: ${s(pei.adaptacoesAvaliacao)}`);
  if (s(pei.adaptacoesTempo)) adapt.push(`Adaptações de tempo: ${s(pei.adaptacoesTempo)}`);
  if (s(pei.adaptacoesEspaco)) adapt.push(`Adaptações de espaço: ${s(pei.adaptacoesEspaco)}`);
  if (s(pei.adaptacoesCurriculares)) adapt.push(`Adaptações curriculares (geral): ${s(pei.adaptacoesCurriculares)}`);
  if (s(pei.adaptacoesAvaliativas)) adapt.push(`Adaptações avaliativas (geral): ${s(pei.adaptacoesAvaliativas)}`);
  if (adapt.length) sections.push("ADAPTAÇÕES CURRICULARES:\n" + adapt.join("\n"));

  // 7. Estratégias
  const estr: string[] = [];
  if (s(pei.estrategiasArea)) estr.push(`Estratégias por área: ${s(pei.estrategiasArea)}`);
  const recs = arr(pei.recursosPedagogicos);
  if (recs.length) estr.push(`Recursos pedagógicos: ${recs.join(", ")}${s(pei.recursosPedagogicosOutro) ? `, ${s(pei.recursosPedagogicosOutro)}` : ""}`);
  if (s(pei.estrategiasInclusaoColetiva)) estr.push(`Estratégias para inclusão coletiva: ${s(pei.estrategiasInclusaoColetiva)}`);
  if (s(pei.metodologias)) estr.push(`Metodologias: ${s(pei.metodologias)}`);
  if (s(pei.recursosApoio)) estr.push(`Recursos de apoio: ${s(pei.recursosApoio)}`);
  if (estr.length) sections.push("ESTRATÉGIAS PEDAGÓGICAS:\n" + estr.join("\n"));

  // 8. Tecnologia assistiva
  const ta: string[] = [];
  if (arr(pei.recursosCAA).length) ta.push(`Recursos de CAA em uso: ${arr(pei.recursosCAA).join(", ")}`);
  if (s(pei.softwaresAplicativos)) ta.push(`Softwares e aplicativos de apoio: ${s(pei.softwaresAplicativos)}`);
  if (s(pei.adaptacoesFisicasMateriais)) ta.push(`Adaptações físicas de materiais: ${s(pei.adaptacoesFisicasMateriais)}`);
  if (ta.length) sections.push("TECNOLOGIA ASSISTIVA:\n" + ta.join("\n"));

  // 9. Apoios
  const ap: string[] = [];
  if (s(pei.frequenciaAEE)) ap.push(`Frequência no AEE: ${s(pei.frequenciaAEE)}`);
  if (s(pei.objetivosAEE)) ap.push(`Objetivos do AEE: ${s(pei.objetivosAEE)}`);
  if (s(pei.temProfissionalApoio)) ap.push(`Profissional de apoio em sala: ${s(pei.temProfissionalApoio)}`);
  if (s(pei.temProfissionalApoio).toLowerCase() === "sim" && s(pei.funcaoProfissionalApoio))
    ap.push(`Função do profissional de apoio: ${s(pei.funcaoProfissionalApoio)}`);
  if (ap.length) sections.push("APOIOS E SERVIÇOS:\n" + ap.join("\n"));

  // 10. Família
  const fam: string[] = [];
  if (s(pei.comoFamiliaApoia)) fam.push(`Como a família apoia em casa: ${s(pei.comoFamiliaApoia)}`);
  if (s(pei.combinadosFamilia)) fam.push(`Combinados escola-família: ${s(pei.combinadosFamilia)}`);
  if (s(pei.frequenciaReunioes)) fam.push(`Frequência de reuniões: ${s(pei.frequenciaReunioes)}`);
  if (s(pei.familiaParticipacao)) fam.push(`Participação da família (geral): ${s(pei.familiaParticipacao)}`);
  if (s(pei.acordosFamilia)) fam.push(`Acordos com a família: ${s(pei.acordosFamilia)}`);
  if (fam.length) sections.push("PARTICIPAÇÃO DA FAMÍLIA:\n" + fam.join("\n"));

  // 11. Revisão
  const rev: string[] = [];
  if (s(pei.dataRevisao)) rev.push(`Data prevista para revisão: ${s(pei.dataRevisao)}`);
  if (s(pei.responsavelRevisao)) rev.push(`Responsável pela revisão: ${s(pei.responsavelRevisao)}`);
  if (s(pei.criteriosAtualizacao)) rev.push(`Critérios para atualização: ${s(pei.criteriosAtualizacao)}`);
  if (s(pei.periodicidadeRevisao)) rev.push(`Periodicidade: ${s(pei.periodicidadeRevisao)}`);
  if (rev.length) sections.push("REVISÃO DO PEI:\n" + rev.join("\n"));

  if (sections.length === 0) return "";
  return "PEI DO ALUNO:\n" + sections.join("\n\n");
}

// ============== CSS helpers ==============
const inputCss: React.CSSProperties = {
  width: "100%", padding: "8px 10px", borderRadius: 8,
  border: "1px solid var(--border)", fontSize: 13, fontFamily: "inherit",
  background: "#fff", color: "var(--text)",
};
const labelCss: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, color: "var(--muted)",
  textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 4, display: "block",
};
const sectionCss: React.CSSProperties = {
  background: "#fff", border: "1px solid var(--border)", borderRadius: 12,
  padding: 16, marginBottom: 14,
};
const sectionTitleCss: React.CSSProperties = {
  fontSize: 13, fontWeight: 800, color: "var(--text)", marginBottom: 10,
  display: "flex", alignItems: "center", gap: 8,
};
const sectionBadge: React.CSSProperties = {
  fontSize: 10, fontWeight: 800, padding: "2px 7px", borderRadius: 999,
  background: "var(--accent-soft)", color: "#096746",
};

function CheckGroup({
  options, value, onChange, multi = true,
}: { options: string[]; value: string[] | string; onChange: (v: string[] | string) => void; multi?: boolean }) {
  const selected = multi ? (Array.isArray(value) ? value : []) : [];
  const single = !multi && typeof value === "string" ? value : "";
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {options.map((opt) => {
        const isOn = multi ? selected.includes(opt) : single === opt;
        return (
          <button
            key={opt}
            type="button"
            className="pei-opcao"
            aria-pressed={isOn}
            onClick={() => {
              if (multi) {
                const arr = selected.includes(opt) ? selected.filter((x) => x !== opt) : [...selected, opt];
                onChange(arr);
              } else {
                onChange(single === opt ? "" : opt);
              }
            }}
            style={{
              fontSize: 12, padding: "5px 10px", borderRadius: 999,
              border: `1px solid ${isOn ? "var(--accent)" : "var(--border)"}`,
              background: isOn ? "var(--accent-soft)" : "#fff",
              color: isOn ? "#096746" : "var(--text)",
              fontWeight: 600, cursor: "pointer",
            }}
          >
            {isOn ? "✓ " : ""}{opt}
          </button>
        );
      })}
    </div>
  );
}

// ============== Tabs ==============
type TabKey = "ident" | "perfil" | "aval" | "objetivos" | "adapt" | "ta" | "familia" | "revisao";
const TABS: { key: TabKey; label: string; nome: string }[] = [
  { key: "ident", label: "📋 Identificação", nome: "Identificação" },
  { key: "perfil", label: "👤 Perfil", nome: "Perfil" },
  { key: "aval", label: "📚 Avaliação", nome: "Avaliação" },
  { key: "objetivos", label: "🎯 Objetivos", nome: "Objetivos" },
  { key: "adapt", label: "🔧 Adaptações", nome: "Adaptações" },
  { key: "ta", label: "📱 Tec. Assistiva", nome: "Tec. Assistiva" },
  { key: "familia", label: "🤝 Apoios e Família", nome: "Apoios e Família" },
  { key: "revisao", label: "📅 Revisão", nome: "Revisão" },
];

// preenchimento por aba (para indicador 6/8 etc.)
function tabPreenchida(t: TabKey, d: PEIData): boolean {
  const has = (v?: string) => Boolean(v && v.trim().length > 1);
  const ar = (v?: string[]) => Array.isArray(v) && v.length > 0;
  switch (t) {
    case "ident": return has(d.escola) || has(d.diagnostico) || has(d.cid) || has(d.responsavelNome) || ar(d.profissionaisEnvolvidos) || has(d.dataInicioPEI);
    case "perfil": return has(d.potencialidades) || has(d.interessesMotivacoes) || ar(d.estiloAprendizagem) || ar(d.formaComunicacao) || has(d.nivelAutonomia) || has(d.nivelInteracaoSocial) || has(d.comportamentosRelevantes) || has(d.comoLidarCrises) || has(d.percursoEscolar) || has(d.atendimentosExternos) || has(d.resultadosIntervencoes);
    case "aval": return Object.values(d.avaliacaoPedagogica || {}).some((v) => v && (has(v.nivel) || has(v.obs)));
    case "objetivos": return has(d.objetivosLongoPrazo) || (d.metasCurtoPrazo || []).some((m) => has(m.meta)) || (d.objetivos || []).some((o) => has(o.texto));
    case "adapt": return has(d.adaptacoesConteudo) || has(d.adaptacoesMetodologicas) || has(d.adaptacoesAvaliacao) || has(d.adaptacoesTempo) || has(d.adaptacoesEspaco) || has(d.estrategiasArea) || ar(d.recursosPedagogicos) || has(d.estrategiasInclusaoColetiva);
    case "ta": return ar(d.recursosCAA) || has(d.softwaresAplicativos) || has(d.adaptacoesFisicasMateriais);
    case "familia": return has(d.frequenciaAEE) || has(d.objetivosAEE) || has(d.temProfissionalApoio) || has(d.comoFamiliaApoia) || has(d.combinadosFamilia) || has(d.frequenciaReunioes);
    case "revisao": return has(d.dataRevisao) || has(d.responsavelRevisao) || has(d.criteriosAtualizacao);
  }
}

/** Quantas das 8 partes do PEI já têm algo escrito (para "PEI em construção (3 de 8)"). */
export const PEI_TOTAL_PARTES = TABS.length;
export function peiPartesPreenchidas(d: Partial<PEIData> | null | undefined): number {
  if (!d) return 0;
  return TABS.filter((t) => tabPreenchida(t.key, d as PEIData)).length;
}

/**
 * "O PEI tem conteúdo real?" — fonte única usada pelos cards de Inclusão.
 * IMPORTANTE: ignora os campos semeados ao abrir o PEI (diagnostico/cid/serie),
 * que vêm do cadastro do aluno e sozinhos NÃO significam que a professora
 * escreveu algo. Considera metas + campos atuais + campos legados.
 */
export function peiTemConteudo(d: Partial<PEIData> | null | undefined): boolean {
  if (!d) return false;
  const has = (v?: string) => Boolean(v && v.trim().length > 1);
  const ar = (v?: unknown[]) => Array.isArray(v) && v.length > 0;
  // Identificação SEM os campos semeados (diagnostico/cid/serie ficam de fora).
  const identReal = has(d.escola) || has(d.responsavelNome) || has(d.responsavelContato)
    || ar(d.profissionaisEnvolvidos) || has(d.dataInicioPEI) || has(d.laudoData) || has(d.laudoProf);
  return (
    identReal
    // 2. Perfil
    || has(d.potencialidades) || has(d.interessesMotivacoes) || ar(d.estiloAprendizagem) || ar(d.formaComunicacao)
    || has(d.nivelAutonomia) || has(d.nivelInteracaoSocial) || has(d.comportamentosRelevantes) || has(d.comoLidarCrises)
    || has(d.percursoEscolar) || has(d.atendimentosExternos) || has(d.resultadosIntervencoes)
    // 4. Avaliação pedagógica
    || Object.values(d.avaliacaoPedagogica || {}).some((v) => v && (has(v.nivel) || has(v.obs)))
    // 5. Objetivos e metas (atual + legado)
    || has(d.objetivosLongoPrazo) || (d.metasCurtoPrazo || []).some((m) => has(m?.meta)) || (d.objetivos || []).some((o) => has(o?.texto))
    // 6/7. Adaptações e estratégias
    || has(d.adaptacoesConteudo) || has(d.adaptacoesMetodologicas) || has(d.adaptacoesAvaliacao) || has(d.adaptacoesTempo) || has(d.adaptacoesEspaco)
    || has(d.estrategiasArea) || ar(d.recursosPedagogicos) || has(d.estrategiasInclusaoColetiva)
    // 8. Tecnologia assistiva
    || ar(d.recursosCAA) || has(d.softwaresAplicativos) || has(d.adaptacoesFisicasMateriais)
    // 9/10. Apoios e família
    || has(d.frequenciaAEE) || has(d.objetivosAEE) || has(d.temProfissionalApoio)
    || has(d.comoFamiliaApoia) || has(d.combinadosFamilia) || has(d.frequenciaReunioes)
    // 11. Revisão
    || has(d.dataRevisao) || has(d.responsavelRevisao) || has(d.criteriosAtualizacao)
    // Legado
    || has(d.caracterizacao) || has(d.habilidadesDesenvolvidas) || has(d.pontosForca) || has(d.necessidadesApoio)
    || has(d.adaptacoesCurriculares) || has(d.adaptacoesAvaliativas) || has(d.metodologias) || has(d.recursosApoio)
    || has(d.formasAvaliacao) || has(d.familiaParticipacao) || has(d.acordosFamilia) || ar(d.equipe)
  );
}

/**
 * PEI em texto para os pedidos à Sofia (relatório e aulas adaptadas).
 * Fica vazio enquanto o PEI só tem o que veio do cadastro do aluno
 * (diagnóstico, CID e série): isso sozinho não é um PEI, e a Sofia não deve
 * dizer que considerou um.
 */
export function resumoDoPeiParaSofia(pei: Partial<PEIData> | null | undefined): string {
  return peiTemConteudo(pei) ? buildPEIContext(pei) : "";
}

type Props = {
  open: boolean;
  onClose: () => void;
  aluno: Aluno | null;
};

export function PEIFormModal({ open, onClose, aluno }: Props) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  useKeyboardAwareModal(modalRef, open);
  // "Modelo da rede": a professora anexa o modelo de PEI da rede e baixa preenchido.
  const [modeloOpen, setModeloOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const user = useUser();
  const [peiByStudent, setPeiByStudent] = usePersistentState<Record<string, PEIData>>("inc_pei", {});
  const [draft, setDraft] = useState<PEIData>(blankPEI());
  const [tab, setTab] = useState<TabKey>("ident");
  // Trocar de parte (pela lista, pelos botões ou por Anterior/Próxima) mostra a parte nova do começo.
  const corpoRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (corpoRef.current) corpoRef.current.scrollTop = 0;
  }, [tab]);
  const [savedAt, setSavedAt] = useState<string>("");
  const autosaveTimer = useRef<number | null>(null);
  // O PEI como foi aberto ou guardado pela última vez. Enquanto a professora
  // não muda nada, não há o que guardar: abrir e fechar não cria um PEI nem
  // muda a data de "atualizado em".
  const guardado = useRef("");
  // O que a professora mudou e ainda espera os 800 ms para ser guardado.
  const pendente = useRef<{ alunoId: string; pei: PEIData } | null>(null);

 // hidratação ao abrir
  useEffect(() => {
    if (open && aluno) {
      // Limpa rótulos do cadastro: "CID F84.0" -> "F84.0"; "não informado" -> "".
      const limpaDiag = (v?: string) => { const t = (v || "").trim(); return /não informado/i.test(t) ? "" : t; };
      const limpaCid = (v?: string) => { const t = (v || "").trim().replace(/^cid\s+/i, ""); return /não informado/i.test(t) ? "" : t; };
      const seedDiag = limpaDiag(aluno.diag);
      const seedCid = limpaCid(aluno.cid);
      const seedSerie = (aluno.anoEscolar || "").trim();
      const existing = peiByStudent[aluno.id];
      const inicial: PEIData = existing
        ? {
            ...blankPEI(),
            ...existing,
            // Mostra o diagnóstico/CID/série do cadastro quando o PEI salvo não os tem.
            diagnostico: (existing.diagnostico || "").trim() ? existing.diagnostico : seedDiag,
            cid: (existing.cid || "").trim() ? existing.cid : seedCid,
            serie: (existing.serie || "").trim() ? existing.serie : seedSerie,
          }
        : { ...blankPEI(), diagnostico: seedDiag, cid: seedCid, serie: seedSerie };
      guardado.current = JSON.stringify(inicial);
      setDraft(inicial);
      setSavedAt(existing?.atualizadoEm || "");
      setTab("ident");
    }
     
  }, [open, aluno?.id]);

  const guardar = (alunoId: string, pei: PEIData) => {
    const upd = { ...pei, atualizadoEm: new Date().toISOString() };
    guardado.current = JSON.stringify(pei);
    pendente.current = null;
    setPeiByStudent((prev) => ({ ...prev, [alunoId]: upd }));
    setSavedAt(upd.atualizadoEm);
  };

  // autosave (debounced): só quando a professora mudou alguma coisa
  useEffect(() => {
    if (!open || !aluno) return;
    if (JSON.stringify(draft) === guardado.current) {
      pendente.current = null;
      return;
    }
    pendente.current = { alunoId: aluno.id, pei: draft };
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(() => guardar(aluno.id, draft), 800);
    return () => { if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current); };
     
  }, [draft, open, aluno?.id]);

  // Ao fechar, guarda na hora o que ainda estava esperando: fechar logo depois
  // de digitar não perde o que foi escrito.
  useEffect(() => {
    if (!open) return;
    return () => {
      const p = pendente.current;
      if (p) guardar(p.alunoId, p.pei);
    };
     
  }, [open, aluno?.id]);

  const set = <K extends keyof PEIData>(k: K, v: PEIData[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
  };

  // Detecta etapa escolar a partir da série/turma informada.
  const etapa: "ei" | "fund1" | "fund2" | "em" | undefined = (() => {
    const t = `${draft.serie || ""} ${aluno?.anoEscolar || ""}`.toLowerCase();
    if (/(infantil|bercário|berçario|berc[aá]rio|maternal|pr[eé]\b|pr[eé]-escola|jardim|g[1-5]\b|creche)/.test(t)) return "ei";
    if (/(ensino\s*m[eé]dio|\bem\b|1[ºo°]?\s*(ano|s[eé]rie)\s*em|2[ºo°]?\s*(ano|s[eé]rie)\s*em|3[ºo°]?\s*(ano|s[eé]rie)\s*em)/.test(t)) return "em";
    const m = t.match(/(\d{1,2})\s*[ºo°]?\s*ano/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n >= 1 && n <= 5) return "fund1";
      if (n >= 6 && n <= 9) return "fund2";
    }
    if (/fundamental\s*i\b|anos\s*iniciais/.test(t)) return "fund1";
    if (/fundamental\s*ii\b|anos\s*finais/.test(t)) return "fund2";
    return undefined;
  })();
  const isEI = etapa === "ei";
  // Ano/etapa da BNCC para as sugestões (habilidades do ano do aluno).
  // O ano de referência pedagógico vem primeiro: é nele que o aluno trabalha.
  const nivelBncc = nivelDoTexto(aluno?.anoReferencia, draft.serie, aluno?.anoEscolar, aluno?.turma);
  const bnccDe = (campo: string) => ({ campo, nivel: nivelBncc });
  // CID e diagnóstico do aluno: as sugestões rápidas trazem frases da condição dele.
  const doCid = {
    cid: (draft.cid || aluno?.cid || "").replace(/não informado/i, "").trim(),
    diagnostico: (draft.diagnostico || aluno?.diag || "").trim(),
  };
  const etapaPrefix = etapa ? `${etapa}:` : undefined;
  const etapaLabel: Record<NonNullable<typeof etapa>, string> = {
    ei: "Ed. Infantil",
    fund1: "Fund. I",
    fund2: "Fund. II",
    em: "Ens. Médio",
  };

  const updMeta = (id: string, patch: Partial<MetaCurta>) => {
    setDraft((d) => ({ ...d, metasCurtoPrazo: d.metasCurtoPrazo.map((m) => m.id === id ? { ...m, ...patch } : m) }));
  };
  const addMeta = () => setDraft((d) => ({
    ...d,
    metasCurtoPrazo: [...d.metasCurtoPrazo, { id: Math.random().toString(36).slice(2, 8), meta: "", indicador: "", area: "Cognitiva/Pedagógica" }],
  }));
  const delMeta = (id: string) => setDraft((d) => ({ ...d, metasCurtoPrazo: d.metasCurtoPrazo.filter((m) => m.id !== id) }));

  const setAval = (area: AreaAvaliacao, patch: { nivel?: string; obs?: string }) => {
    setDraft((d) => {
      const cur = d.avaliacaoPedagogica[area] || { nivel: "", obs: "" };
      return { ...d, avaliacaoPedagogica: { ...d.avaliacaoPedagogica, [area]: { ...cur, ...patch } } };
    });
  };

  const salvar = () => {
    if (!aluno) return;
    guardar(aluno.id, draft);
    toast.success("PEI salvo");
  };

  const totalPreenchidas = useMemo(() => TABS.filter((t) => tabPreenchida(t.key, draft)).length, [draft]);
  const posicao = TABS.findIndex((t) => t.key === tab);
  const anterior = posicao > 0 ? TABS[posicao - 1] : null;
  const proxima = posicao >= 0 && posicao < TABS.length - 1 ? TABS[posicao + 1] : null;
  const protocoloELeis = `Protocolo ${draft.protocolo} · ${leisCurtoInclusao({ cid: draft.cid, diag: draft.diagnostico })}`;

  const imprimir = () => {
    printPEIDocument({
      pei: draft,
      alunoName: aluno?.name || "",
      professorNome: user.name,
    });
    anotarSaida("impressao", "pei");
  };

  if (!open) return null;

  return (
    <div className="inc-modal-overlay open" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="inc-modal pei-janela" ref={modalRef} style={{ maxWidth: 980 }}>
        <div className="inc-modal-bar" />
        <div className="inc-modal-head">
          <div className="pei-topo">
            {/* No celular o título é curto, para o nome do aluno caber numa linha. */}
            <h2>
              <span className="pei-so-largo">Plano Educacional Individualizado</span>
              <span className="pei-so-estreito">PEI</span>
              {aluno ? ` · ${aluno.name}` : ""}
            </h2>
            <div className="meta pei-meta">
              <span className="pei-meta-item pei-so-largo">{protocoloELeis}</span>
              <span className="pei-meta-item"><b>{totalPreenchidas} de {TABS.length} partes preenchidas</b></span>
              {savedAt && (
                <span className="pei-meta-item pei-salvo">
                  <CheckCircle2 size={12} aria-hidden="true" />
                  <span>salvo<span className="pei-so-largo"> automaticamente</span></span>
                </span>
              )}
            </div>
          </div>
          <button className="inc-modal-close" onClick={onClose} aria-label="Fechar"><X size={16} /></button>
        </div>

        {/* As oito partes: botões no computador, uma lista de uma linha só no celular. */}
        <div className="pei-partes">
          <div className="pei-partes-botoes">
            {TABS.map((t) => {
              const filled = tabPreenchida(t.key, draft);
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  style={{
                    fontSize: 12, padding: "6px 11px", borderRadius: 8,
                    border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
                    background: active ? "var(--accent-soft)" : (filled ? "#F0FDF4" : "#fff"),
                    color: active ? "#096746" : "var(--text)",
                    fontWeight: 700, cursor: "pointer",
                    display: "inline-flex", alignItems: "center", gap: 5,
                  }}
                >
                  {t.label}{filled && <CheckCircle2 size={11} color={active ? "#096746" : "#16A34A"} />}
                </button>
              );
            })}
          </div>
          <label className="pei-partes-lista">
            <span>Parte</span>
            <select aria-label="Parte do PEI" value={tab} onChange={(e) => setTab(e.target.value as TabKey)}>
              {TABS.map((t) => (
                <option key={t.key} value={t.key}>{t.label}{tabPreenchida(t.key, draft) ? " ✓" : ""}</option>
              ))}
            </select>
          </label>
          <div className="pei-partes-barra" aria-hidden="true">
            {TABS.map((t) => (
              <span key={t.key} className={(tabPreenchida(t.key, draft) ? "feita" : "") + (tab === t.key ? " atual" : "")} />
            ))}
          </div>
        </div>

        <div className="inc-modal-body" ref={corpoRef} style={{ background: "var(--bg)" }}>
          {/* TAB IDENT */}
          {tab === "ident" && (
            <div style={sectionCss}>
              <div style={sectionTitleCss}><span style={sectionBadge}>1</span>Identificação e contexto</div>
              <p className="pei-protocolo pei-so-estreito">{protocoloELeis}</p>
              <div className="pei-grade">
                <div>
                  <label style={labelCss}>Nome completo</label>
                  <input style={inputCss} value={aluno?.name || ""} disabled />
                </div>
                <div>
                  <label style={labelCss}>Data de nascimento</label>
                  <input type="date" style={inputCss} value={draft.dataNascimento} onChange={(e) => set("dataNascimento", e.target.value)} />
                </div>
                <div>
                  <label style={labelCss}>Diagnóstico</label>
                  <input style={inputCss} value={draft.diagnostico} onChange={(e) => set("diagnostico", e.target.value)} placeholder="Ex.: TEA Nível 1" />
                </div>
                <div>
                  <label style={labelCss}>CID</label>
                  <input style={inputCss} value={draft.cid} onChange={(e) => set("cid", e.target.value)} placeholder="Ex.: F84.0" />
                </div>
                <div>
                  <label style={labelCss}>Data do laudo médico</label>
                  <input type="date" style={inputCss} value={draft.laudoData} onChange={(e) => set("laudoData", e.target.value)} />
                </div>
                <div>
                  <label style={labelCss}>Profissional responsável pelo laudo</label>
                  <input style={inputCss} value={draft.laudoProf} onChange={(e) => set("laudoProf", e.target.value)} placeholder="Ex.: Dra. Ana — CRM 12345" />
                </div>
                <div>
                  <label style={labelCss}>Responsável legal</label>
                  <input style={inputCss} value={draft.responsavelNome} onChange={(e) => set("responsavelNome", e.target.value)} placeholder="Nome do responsável" />
                </div>
                <div>
                  <label style={labelCss}>Contato da família</label>
                  <input style={inputCss} value={draft.responsavelContato} onChange={(e) => set("responsavelContato", e.target.value)} placeholder="Telefone / email" />
                </div>
                <div>
                  <label style={labelCss}>Escola</label>
                  <input style={inputCss} value={draft.escola} onChange={(e) => set("escola", e.target.value)} placeholder="Nome da escola" />
                </div>
                <div>
                  <label style={labelCss}>Turma · ano de referência pedagógico</label>
                  <input style={inputCss} value={draft.serie} onChange={(e) => set("serie", e.target.value)} placeholder="Ex.: 2º Ano A" />
                </div>
                <div>
                  <label style={labelCss}>Data de início do PEI</label>
                  <input type="date" style={inputCss} value={draft.dataInicioPEI} onChange={(e) => set("dataInicioPEI", e.target.value)} />
                </div>
                <div>
                  <label style={labelCss}>Vigência do PEI (até)</label>
                  <input type="date" style={inputCss} value={draft.vigencia.fim} onChange={(e) => set("vigencia", { ...draft.vigencia, fim: e.target.value })} />
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <label style={labelCss}>Profissionais envolvidos no PEI</label>
                <CheckGroup
                  multi
                  options={["Professor(a) regente", "AEE", "Psicólogo(a)", "Fonoaudiólogo(a)", "Terapeuta ocupacional", "Mediador(a)", "Coordenação pedagógica", "Outros"]}
                  value={draft.profissionaisEnvolvidos}
                  onChange={(v) => set("profissionaisEnvolvidos", v as string[])}
                />
                <label style={{ ...labelCss, marginTop: 10 }}>Nomes dos profissionais (um por linha — aparece no documento)</label>
                <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.profissionaisNomes} onChange={(e) => set("profissionaisNomes", e.target.value)}
                  placeholder={"Ex.:\nMariana Souza — Professora regente\nDra. Ana Lima — Fonoaudióloga"} />
              </div>
            </div>
          )}

          {/* TAB PERFIL */}
          {tab === "perfil" && (
            <>
              <div style={sectionCss}>
                <div style={sectionTitleCss}><span style={sectionBadge}>2</span>Perfil do aluno</div>
                <label style={labelCss}>Potencialidades e pontos fortes</label>
                <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.potencialidades} onChange={(e) => set("potencialidades", e.target.value)}
                  placeholder="O que o aluno já faz bem, seus talentos e habilidades desenvolvidas..." />
                <PEISuggestions {...doCid} fieldKey="potencialidades" prefix={etapaPrefix} onPick={(t) => set("potencialidades", appendText(draft.potencialidades, t))} />
                <label style={{ ...labelCss, marginTop: 10 }}>Interesses e motivações</label>
                <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.interessesMotivacoes} onChange={(e) => set("interessesMotivacoes", e.target.value)}
                  placeholder="O que engaja e motiva o aluno, temas favoritos, atividades preferidas..." />
                <PEISuggestions {...doCid} fieldKey="interessesMotivacoes" prefix={etapaPrefix} onPick={(t) => set("interessesMotivacoes", appendText(draft.interessesMotivacoes, t))} />

                <div style={{ marginTop: 12 }}>
                  <label style={labelCss}>Estilo de aprendizagem (múltipla escolha)</label>
                  <CheckGroup multi options={["Visual", "Auditivo", "Cinestésico", "Leitura/Escrita", "Misto"]}
                    value={draft.estiloAprendizagem} onChange={(v) => set("estiloAprendizagem", v as string[])} />
                </div>

                <div style={{ marginTop: 12 }}>
                  <label style={labelCss}>Forma de comunicação predominante (múltipla escolha)</label>
                  <CheckGroup multi options={["Verbal oral", "CAA", "Gestos e sinais", "LIBRAS", "Escrita", "Pictogramas"]}
                    value={draft.formaComunicacao} onChange={(v) => set("formaComunicacao", v as string[])} />
                </div>

                <div style={{ marginTop: 12 }}>
                  <label style={labelCss}>Nível de autonomia nas atividades</label>
                  <CheckGroup multi={false} options={["Totalmente dependente", "Dependente com apoio parcial", "Semi-independente", "Independente com supervisão", "Totalmente independente"]}
                    value={draft.nivelAutonomia} onChange={(v) => set("nivelAutonomia", v as string)} />
                </div>

                <div style={{ marginTop: 12 }}>
                  <label style={labelCss}>Nível de interação social</label>
                  <CheckGroup multi={false} options={["Não interage com colegas", "Interage com apoio do adulto", "Interage com 1 ou 2 colegas", "Interage em pequenos grupos", "Interage com toda a turma"]}
                    value={draft.nivelInteracaoSocial} onChange={(v) => set("nivelInteracaoSocial", v as string)} />
                </div>

                <label style={{ ...labelCss, marginTop: 12 }}>Comportamentos relevantes em sala</label>
                <textarea style={{ ...inputCss, minHeight: 70 }} value={draft.comportamentosRelevantes} onChange={(e) => set("comportamentosRelevantes", e.target.value)}
                  placeholder="Desregulações, gatilhos, estratégias que funcionam, rotinas necessárias..." />
                <PEISuggestions {...doCid} fieldKey="comportamentosRelevantes" onPick={(t) => set("comportamentosRelevantes", appendText(draft.comportamentosRelevantes, t))} />

                <label style={{ ...labelCss, marginTop: 10 }}>Como lidar com crises ou desregulação</label>
                <textarea style={{ ...inputCss, minHeight: 70 }} value={draft.comoLidarCrises} onChange={(e) => set("comoLidarCrises", e.target.value)}
                  placeholder="O que fazer: estratégias que funcionam, o que evitar, quem acionar..." />
                <PEISuggestions {...doCid} fieldKey="comoLidarCrises" onPick={(t) => set("comoLidarCrises", appendText(draft.comoLidarCrises, t))} />
              </div>

              <div style={sectionCss}>
                <div style={sectionTitleCss}><span style={sectionBadge}>3</span>Histórico escolar</div>
                <label style={labelCss}>Percurso escolar anterior</label>
                <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.percursoEscolar} onChange={(e) => set("percursoEscolar", e.target.value)}
                  placeholder="Escolas anteriores, experiências relevantes, anos repetidos, atendimentos já realizados..." />
                <PEISuggestions {...doCid} fieldKey="percursoEscolar" onPick={(t) => set("percursoEscolar", appendText(draft.percursoEscolar, t))} />
                <label style={{ ...labelCss, marginTop: 10 }}>Atendimentos externos em andamento</label>
                <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.atendimentosExternos} onChange={(e) => set("atendimentosExternos", e.target.value)}
                  placeholder="Terapias, clínicas, especialistas que acompanham o aluno atualmente..." />
                <PEISuggestions {...doCid} fieldKey="atendimentosExternos" onPick={(t) => set("atendimentosExternos", appendText(draft.atendimentosExternos, t))} />
                <label style={{ ...labelCss, marginTop: 10 }}>Resultados de intervenções anteriores</label>
                <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.resultadosIntervencoes} onChange={(e) => set("resultadosIntervencoes", e.target.value)}
                  placeholder="O que já foi tentado e os resultados observados..." />
                <PEISuggestions {...doCid} fieldKey="resultadosIntervencoes" onPick={(t) => set("resultadosIntervencoes", appendText(draft.resultadosIntervencoes, t))} />
              </div>
            </>
          )}

          {/* TAB AVAL */}
          {tab === "aval" && (
            <div style={sectionCss}>
              <div style={sectionTitleCss}><span style={sectionBadge}>4</span>Avaliação pedagógica inicial</div>
              {AREAS_AVALIACAO.map((a) => {
                const v = draft.avaliacaoPedagogica[a.key] || { nivel: "", obs: "" };
                return (
                  <div key={a.key} style={{ border: "1px dashed var(--border)", borderRadius: 10, padding: 10, marginBottom: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>{a.label}</div>
                    <CheckGroup multi={false} options={[...NIVEIS_AVALIACAO]} value={v.nivel} onChange={(x) => setAval(a.key, { nivel: x as string })} />
                    <textarea style={{ ...inputCss, minHeight: 48, marginTop: 8 }} value={v.obs}
                      onChange={(e) => setAval(a.key, { obs: e.target.value })}
                      placeholder="Observações sobre esta área (opcional)" />
                    <PEISuggestions {...doCid} fieldKey={`aval_obs:${a.key}`} fallbackKey="aval_obs" prefix={etapaPrefix} bncc={bnccDe(`aval_obs:${a.key}`)} label={`Sugestões — ${a.label}`} onPick={(t) => setAval(a.key, { obs: appendText(v.obs, t) })} />
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB OBJETIVOS */}
          {tab === "objetivos" && (
            <div style={sectionCss}>
              <div style={sectionTitleCss}><span style={sectionBadge}>5</span>Objetivos e metas</div>
              <label style={labelCss}>Objetivos de longo prazo (ano letivo)</label>
              <textarea style={{ ...inputCss, minHeight: 80 }} value={draft.objetivosLongoPrazo} onChange={(e) => set("objetivosLongoPrazo", e.target.value)}
                placeholder="O que se espera que o aluno desenvolva até o final do ano letivo..." />
              <PEISuggestions {...doCid} fieldKey="objetivosLongoPrazo" prefix={etapaPrefix} bncc={bnccDe("objetivosLongoPrazo")} onPick={(t) => set("objetivosLongoPrazo", appendText(draft.objetivosLongoPrazo, t))} />

              <div className="pei-metas-topo">
                <div style={{ fontWeight: 700, fontSize: 13 }}>Metas de curto prazo com indicadores</div>
                <button type="button" onClick={addMeta} className="inc-btn-ghost pei-adicionar">
                  <Plus size={12} /> Adicionar meta
                </button>
              </div>
              {draft.metasCurtoPrazo.length === 0 && (
                <p style={{ fontSize: 12, color: "var(--muted)", margin: "6px 0 0" }}>Nenhuma meta cadastrada.</p>
              )}
              {draft.metasCurtoPrazo.map((m, i) => (
                <div key={m.id} style={{ border: "1px dashed var(--border)", borderRadius: 10, padding: 10, marginTop: 8 }}>
                  <div className="pei-meta-linha">
                    <span style={{ ...sectionBadge, background: "#E9F0FF", color: "#1F4FB8", whiteSpace: "nowrap" }}>#{i + 1}</span>
                    <select aria-label={`Área da meta ${i + 1}`} value={m.area} onChange={(e) => updMeta(m.id, { area: e.target.value })} style={{ ...inputCss, width: "auto" }}>
                      <option>Cognitiva/Pedagógica</option>
                      <option>Social e emocional</option>
                      <option>Motora</option>
                      <option>Comunicação e linguagem</option>
                      <option>Autonomia e independência</option>
                    </select>
                    <button type="button" className="pei-meta-apagar" onClick={() => delMeta(m.id)} aria-label={`Apagar a meta ${i + 1}`} title="Apagar esta meta"><Trash2 size={14} /></button>
                  </div>
                  <label style={labelCss}>Meta</label>
                  <textarea style={{ ...inputCss, minHeight: 50, marginBottom: 6 }} value={m.meta} onChange={(e) => updMeta(m.id, { meta: e.target.value })}
                    placeholder="O que se quer alcançar..." />
                  <PEISuggestions {...doCid} fieldKey={`meta_texto:${m.area}`} fallbackKey="meta_texto" prefix={etapaPrefix} bncc={bnccDe(`meta_texto:${m.area}`)} label={`Sugestões — ${m.area}${etapa ? ` · ${etapaLabel[etapa]}` : ""}`} onPick={(t) => updMeta(m.id, { meta: appendText(m.meta, t) })} />
                  <label style={{ ...labelCss, marginTop: 10 }}>Como saber que foi atingida (indicador)</label>
                  <input style={inputCss} value={m.indicador} onChange={(e) => updMeta(m.id, { indicador: e.target.value })}
                    placeholder="Critério observável para considerar a meta atingida" />
                  <PEISuggestions {...doCid} fieldKey="meta_indicador" onPick={(t) => updMeta(m.id, { indicador: appendText(m.indicador, t) })} />
                  <label style={{ ...labelCss, marginTop: 8 }}>Progresso</label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {([
                      { v: "a_fazer", l: "A fazer", color: "#6B7280" },
                      { v: "em_construcao", l: "Em construção", color: "#B45309" },
                      { v: "realizado", l: "Realizado", color: "#166534" },
                    ] as const).map((s) => {
                      const cur = m.status || "a_fazer";
                      const on = cur === s.v;
                      return (
                        <button
                          key={s.v}
                          type="button"
                          className="pei-opcao"
                          aria-pressed={on}
                          onClick={() => updMeta(m.id, { status: s.v })}
                          style={{
                            fontSize: 11, padding: "4px 10px", borderRadius: 999,
                            border: on ? `1.5px solid ${s.color}` : "1px solid var(--border)",
                            background: on ? `${s.color}18` : "#fff",
                            color: on ? s.color : "var(--text)",
                            cursor: "pointer", fontWeight: on ? 700 : 500,
                          }}
                        >
                          {s.l}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB ADAPT */}
          {tab === "adapt" && (
            <>
              <div style={sectionCss}>
                <div style={sectionTitleCss}><span style={sectionBadge}>6</span>Adaptações curriculares</div>
                {[
                  { k: "adaptacoesConteudo" as const, l: "Adaptações de conteúdo", ph: "O que será ensinado de forma diferente ou simplificada..." },
                  { k: "adaptacoesMetodologicas" as const, l: "Adaptações metodológicas", ph: "Como o conteúdo será ensinado: material concreto, visual, sequências menores..." },
                  { k: "adaptacoesAvaliacao" as const, l: "Adaptações de avaliação", ph: "Prova oral, portfólio, observação, prazo estendido..." },
                  { k: "adaptacoesTempo" as const, l: "Adaptações de tempo", ph: "Tempo extra necessário para atividades, provas e tarefas..." },
                  { k: "adaptacoesEspaco" as const, l: "Adaptações de espaço", ph: "Posicionamento na sala, ambiente adaptado, iluminação, nível de ruído..." },
                ].map((c) => (
                  <div key={c.k} style={{ marginBottom: 10 }}>
                    <label style={labelCss}>{c.l}</label>
                     <textarea style={{ ...inputCss, minHeight: 60 }} value={draft[c.k] as string} onChange={(e) => set(c.k, e.target.value)} placeholder={c.ph} />
                    <PEISuggestions {...doCid} fieldKey={c.k} prefix={etapaPrefix} bncc={bnccDe(c.k)} label={`Sugestões rápidas${etapa ? ` · ${etapaLabel[etapa]}` : ""}`} onPick={(t) => set(c.k, appendText(draft[c.k] as string, t))} />
                  </div>
                ))}
              </div>
              <div style={sectionCss}>
                <div style={sectionTitleCss}><span style={sectionBadge}>7</span>Estratégias pedagógicas</div>
                <label style={labelCss}>Estratégias específicas por área</label>
                <textarea style={{ ...inputCss, minHeight: 70 }} value={draft.estrategiasArea} onChange={(e) => set("estrategiasArea", e.target.value)}
                  placeholder="Estratégias que funcionam para cada componente curricular ou campo de experiência..." />
                <PEISuggestions {...doCid} fieldKey="estrategiasArea" prefix={etapaPrefix} bncc={bnccDe("estrategiasArea")} label={`Sugestões rápidas${etapa ? ` · ${etapaLabel[etapa]}` : ""}`} onPick={(t) => set("estrategiasArea", appendText(draft.estrategiasArea, t))} />
                <div style={{ marginTop: 12 }}>
                  <label style={labelCss}>Recursos pedagógicos necessários (múltipla escolha)</label>
                  <CheckGroup multi
                    options={["Material concreto e manipulável", "Recursos visuais e pictogramas", "Tecnologia assistiva", "Jogos pedagógicos", "Música e movimento", "Rotina visual estruturada", "Temporizador visual", "Espaço de autorregulação"]}
                    value={draft.recursosPedagogicos} onChange={(v) => set("recursosPedagogicos", v as string[])} />
                  <input style={{ ...inputCss, marginTop: 8 }} value={draft.recursosPedagogicosOutro} onChange={(e) => set("recursosPedagogicosOutro", e.target.value)} placeholder="Outro recurso (opcional)" />
                </div>
                <label style={{ ...labelCss, marginTop: 12 }}>Estratégias para inclusão coletiva</label>
                <textarea style={{ ...inputCss, minHeight: 70 }} value={draft.estrategiasInclusaoColetiva} onChange={(e) => set("estrategiasInclusaoColetiva", e.target.value)}
                  placeholder="Como incluir o aluno nas atividades da turma toda..." />
                <PEISuggestions {...doCid} fieldKey="estrategiasInclusaoColetiva" prefix={etapaPrefix} label={`Sugestões rápidas${etapa ? ` · ${etapaLabel[etapa]}` : ""}`} onPick={(t) => set("estrategiasInclusaoColetiva", appendText(draft.estrategiasInclusaoColetiva, t))} />
              </div>
            </>
          )}

          {/* TAB TA */}
          {tab === "ta" && (
            <div style={sectionCss}>
              <div style={sectionTitleCss}><span style={sectionBadge}>8</span>Tecnologia assistiva</div>
              <label style={labelCss}>Recursos de CAA em uso (múltipla escolha)</label>
              <CheckGroup multi
                options={["Pranchas de comunicação", "Aplicativo de CAA (Livox, LetMeTalk)", "PECS", "Símbolos gráficos (PCS, Arasaac)", "Não utiliza CAA"]}
                value={draft.recursosCAA} onChange={(v) => set("recursosCAA", v as string[])} />
              <label style={{ ...labelCss, marginTop: 12 }}>Softwares e aplicativos de apoio</label>
              <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.softwaresAplicativos} onChange={(e) => set("softwaresAplicativos", e.target.value)}
                placeholder="Apps e ferramentas digitais que auxiliam o aprendizado..." />
              <PEISuggestions {...doCid} fieldKey="softwaresAplicativos" onPick={(t) => set("softwaresAplicativos", appendText(draft.softwaresAplicativos, t))} />
              <label style={{ ...labelCss, marginTop: 10 }}>Adaptações físicas de materiais</label>
              <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.adaptacoesFisicasMateriais} onChange={(e) => set("adaptacoesFisicasMateriais", e.target.value)}
                placeholder="Lápis adaptado, tesoura adaptada, engrossador, etc..." />
              <PEISuggestions {...doCid} fieldKey="adaptacoesFisicasMateriais" onPick={(t) => set("adaptacoesFisicasMateriais", appendText(draft.adaptacoesFisicasMateriais, t))} />
            </div>
          )}

          {/* TAB FAMILIA */}
          {tab === "familia" && (
            <>
              <div style={sectionCss}>
                <div style={sectionTitleCss}><span style={sectionBadge}>9</span>Apoios e serviços</div>
                <label style={labelCss}>Frequência no AEE</label>
                <CheckGroup multi={false} options={["Não frequenta AEE", "1x por semana", "2x por semana", "Diariamente", "Outro"]}
                  value={draft.frequenciaAEE} onChange={(v) => set("frequenciaAEE", v as string)} />
                <label style={{ ...labelCss, marginTop: 10 }}>Objetivos do AEE</label>
                <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.objetivosAEE} onChange={(e) => set("objetivosAEE", e.target.value)}
                  placeholder="O que é trabalhado no Atendimento Educacional Especializado..." />
                <PEISuggestions {...doCid} fieldKey="objetivosAEE" prefix={etapaPrefix} onPick={(t) => set("objetivosAEE", appendText(draft.objetivosAEE, t))} />
                <div style={{ marginTop: 12 }}>
                  <label style={labelCss}>Possui profissional de apoio em sala?</label>
                  <CheckGroup multi={false} options={["Sim", "Não"]} value={draft.temProfissionalApoio} onChange={(v) => set("temProfissionalApoio", v as string)} />
                </div>
                {draft.temProfissionalApoio === "Sim" && (
                  <>
                    <label style={{ ...labelCss, marginTop: 10 }}>Função do profissional de apoio</label>
                    <textarea style={{ ...inputCss, minHeight: 50 }} value={draft.funcaoProfissionalApoio} onChange={(e) => set("funcaoProfissionalApoio", e.target.value)}
                      placeholder="O que o profissional de apoio realiza em sala..." />
                    <PEISuggestions {...doCid} fieldKey="funcaoProfissionalApoio" onPick={(t) => set("funcaoProfissionalApoio", appendText(draft.funcaoProfissionalApoio, t))} />
                  </>
                )}
              </div>
              <div style={sectionCss}>
                <div style={sectionTitleCss}><span style={sectionBadge}>10</span>Participação da família</div>
                <label style={labelCss}>Como a família pode apoiar em casa</label>
                <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.comoFamiliaApoia} onChange={(e) => set("comoFamiliaApoia", e.target.value)}
                  placeholder="Orientações para a família continuar o trabalho em casa..." />
                <PEISuggestions {...doCid} fieldKey="comoFamiliaApoia" onPick={(t) => set("comoFamiliaApoia", appendText(draft.comoFamiliaApoia, t))} />
                <label style={{ ...labelCss, marginTop: 10 }}>Combinados entre escola e família</label>
                <textarea style={{ ...inputCss, minHeight: 60 }} value={draft.combinadosFamilia} onChange={(e) => set("combinadosFamilia", e.target.value)}
                  placeholder="Acordos estabelecidos para garantir consistência..." />
                <PEISuggestions {...doCid} fieldKey="combinadosFamilia" onPick={(t) => set("combinadosFamilia", appendText(draft.combinadosFamilia, t))} />
                <div style={{ marginTop: 12 }}>
                  <label style={labelCss}>Frequência de reuniões de acompanhamento</label>
                  <CheckGroup multi={false} options={["Mensal", "Bimestral", "Trimestral", "Semestral", "Sob demanda"]}
                    value={draft.frequenciaReunioes} onChange={(v) => set("frequenciaReunioes", v as string)} />
                </div>
              </div>
            </>
          )}

          {/* TAB REVISÃO */}
          {tab === "revisao" && (
            <div style={sectionCss}>
              <div style={sectionTitleCss}><span style={sectionBadge}>11</span>Avaliação e revisão do PEI</div>
              <div className="pei-grade">
                <div>
                  <label style={labelCss}>Data prevista para revisão</label>
                  <input type="date" style={inputCss} value={draft.dataRevisao} onChange={(e) => set("dataRevisao", e.target.value)} />
                </div>
                <div>
                  <label style={labelCss}>Responsável pela revisão</label>
                  <input style={inputCss} value={draft.responsavelRevisao} onChange={(e) => set("responsavelRevisao", e.target.value)} placeholder="Nome do responsável" />
                </div>
              </div>
              <label style={{ ...labelCss, marginTop: 12 }}>Critérios para atualização do plano</label>
              <textarea style={{ ...inputCss, minHeight: 80 }} value={draft.criteriosAtualizacao} onChange={(e) => set("criteriosAtualizacao", e.target.value)}
                placeholder="O que deve acontecer para o PEI ser revisado antes da data prevista..." />
              <PEISuggestions {...doCid} fieldKey="criteriosAtualizacao" onPick={(t) => set("criteriosAtualizacao", appendText(draft.criteriosAtualizacao, t))} />
            </div>
          )}

          {/* Fim de cada parte: seguir para a próxima sem voltar ao topo da janela. */}
          <div className="pei-passos">
            {anterior && (
              <button type="button" className="inc-btn-ghost pei-anterior" onClick={() => setTab(anterior.key)} title={`Voltar para ${anterior.nome}`}>
                <ChevronLeft size={16} aria-hidden="true" /> Anterior
              </button>
            )}
            {proxima && (
              <button type="button" className="btn btn-primary pei-proxima" onClick={() => setTab(proxima.key)}>
                Próxima: {proxima.nome} <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          <p className="pei-nota">
            <Sparkles size={11} aria-hidden="true" /> A Sofia usa só as partes preenchidas. ·{" "}
            <Wand2 size={11} aria-hidden="true" /> Salvamento automático ativo.
          </p>
        </div>

        <div className="inc-modal-foot pei-pe">
          <span className="legal">{savedAt ? `Salvo em ${new Date(savedAt).toLocaleString("pt-BR")}` : "Não salvo ainda"}</span>
          <button className="inc-btn-ghost" onClick={() => setModeloOpen(true)} title="Preencher o modelo de PEI da sua rede de ensino (Word)">
            <FileText size={14} /> Modelo da minha rede
          </button>
          <button className="inc-btn-ghost" onClick={imprimir}><Printer size={14} /> Imprimir / PDF</button>
          <button className="btn btn-primary" onClick={salvar}>
            <Save size={14} /> Salvar PEI
          </button>
        </div>
      </div>
      <ModeloRedeModal
        open={modeloOpen}
        onClose={() => setModeloOpen(false)}
        alunoId={aluno?.id || ""}
        alunoNome={aluno?.name || ""}
        etapaPrefix={etapaPrefix}
        nivelBncc={nivelBncc}
        contexto={[
          `Nome do aluno: ${aluno?.name || ""}`,
          draft.serie ? `Turma / ano: ${draft.serie}` : "",
          aluno?.anoReferencia ? `Ano de referência pedagógico (use para a BNCC): ${aluno.anoReferencia}` : "",
          draft.dataNascimento ? `Data de nascimento: ${draft.dataNascimento}` : "",
          `Professor(a) que elabora: ${user.name || ""}`,
          buildPEIContext(draft),
        ].filter(Boolean).join("\n")}
        dados={{
          nome: aluno?.name,
          dataNascimento: draft.dataNascimento,
          escola: draft.escola,
          serie: draft.serie,
          cid: draft.cid,
          diagnostico: draft.diagnostico,
          responsavel: draft.responsavelNome,
          contato: draft.responsavelContato,
          professor: user.name,
          dataHoje: new Date().toLocaleDateString("pt-BR"),
        }}
      />
    </div>
  );
}
