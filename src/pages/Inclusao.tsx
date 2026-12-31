import { BotaoDitado, juntarDitado } from "@/components/shared/BotaoDitado";
import { nomeProprio } from "@/lib/alunos/colarLista";
import {
  fraseLegalCurtaInclusao,
  fraseLegalInclusao,
  leisCurtoInclusao,
} from "@/lib/inclusao/leisInclusao";
import {
  anamneseDoCartao,
  eixosPreenchidos as contarEixosPreenchidos,
  linhaDoAluno,
  objetivoConcluido,
  objetivosDoCartao,
  peiNaFicha,
  proximoPasso,
  type Etapa,
} from "@/lib/inclusao/fichaDoAluno";
import { peiMaisNovoPorAluno } from "@/lib/inclusao/peiSalvos";
import {
  paraTirarDaInclusao,
  paraTrazerParaAInclusao,
  quemJaExiste,
  semOAluno,
} from "@/lib/inclusao/cadastroDoAluno";
import { corrigirRegistro, excluirRegistro, veioDoWhatsapp } from "@/lib/inclusao/registros";
import { lerPeiDaSofia, listarPeisDaSofia } from "@/lib/db/peiDaSofia";
import { resumoPeiPdi } from "@/lib/pei/resumoPeiPdi";
import { useQuery } from "@tanstack/react-query";
import { situacaoDoPei, sugestaoDaSofiaParaOAluno } from "@/lib/inclusao/sugestaoDaSofia";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { AlunoCard } from "@/components/inclusao/AlunoCard";
import { anotarSaida, useParteDaTela } from "@/lib/admin/registroDeUso";
import { Skeleton } from "@/components/ui/skeleton";
import { Link, useSearch, useNavigate } from "@tanstack/react-router";
import {
  HelpCircle, X, Sparkles, BookOpen, FileText, Printer,
  ChevronRight, ArrowLeft, Plus, Search, Send, CheckCircle2, Lightbulb,
  Pencil, Save, FileDown,
} from "lucide-react";
import { PainelNav, painelTokensCss } from "@/components/painel/PainelNav";
import { TempoChip, tempoChipCss } from "@/components/painel/TempoChip";
import { incPainelCss } from "@/pages/inclusaoPainelCss";
import { EmptyState, emptyStateCss } from "@/components/EmptyState";
import { CID_OPTIONS } from "@/lib/cidsBR";
import { buildCidsPromptBlock } from "@/lib/inclusao/cidPrompt";
import { toast } from "sonner";
import { descricaoDoc } from "@/lib/creditos/consume";
import { CUSTOS } from "@/lib/creditos/policy";
import { useCreditosGate } from "@/lib/creditos/CreditosGate";
import { acumularTempo } from "@/lib/tempo/acumular";
import { useTempoEconomizado } from "@/lib/tempo/useTempoEconomizado";
import { useSofia } from "@/components/sofia/SofiaProvider";
import { SofiaSuggestionList } from "@/components/sofia/SofiaSuggestionCard";
import { useCurriculoMunicipal } from "@/hooks/useCurriculoMunicipal";
import { SofiaErrorBoundary } from "@/components/sofia/SofiaErrorBoundary";
import { wrapParecerPrintHtml as wrapStandardPrintHtml } from "@/lib/print/parecerPrintPlanejamento";
import { GerarRelatorioButton } from "@/components/documentos/RelatorioDialog";
import {
  printAnamneseDocument,
  downloadAnamneseDocx,
  type AnamneseData,
} from "@/lib/print/anamnesePrint";
import { useUser } from "@/lib/mockData";
import { useSofiaSuggestions } from "@/components/sofia/useSofiaSuggestions";
import { SofiaContextChip } from "@/components/sofia/SofiaContextChip";
import { useSofiaContext } from "@/lib/sofia/sofiaContext";
import { usePersistentState } from "@/lib/persist/usePersistentState";
import { useInclusaoStudents } from "@/hooks/useInclusaoStudents";
import { useTurmas } from "@/hooks/useTurmas";
import {
  ANO_REFERENCIA_GROUPS,
  buildAnoReferenciaPromptBlock,
  isAnoReferenciaDivergente,
} from "@/lib/inclusao/anoReferencia";
import { PlanoInclusaoModal, type PlanoInclusao } from "@/components/inclusao/PlanoInclusaoModal";
import { PlanoPeriodoModal } from "@/components/inclusao/PlanoPeriodoModal";
import { PlanoInclusaoVisualizarModal } from "@/components/inclusao/PlanoInclusaoVisualizarModal";
import { PEIFormModal, resumoDoPeiParaSofia, peiTemConteudo, peiPartesPreenchidas, PEI_TOTAL_PARTES, type PEIData } from "@/components/inclusao/PEIFormModal";
import { createAgendaEvent } from "@/lib/db/agenda";
import { supabase } from "@/integrations/supabase/client";
import { invocarIA, mensagemAmigavel, temTexto } from "@/lib/sofia/invocarIA";
import { brDateKey } from "@/lib/datetime";
import {
  anotacoesDoAluno,
  apagarAnotacaoDoWhatsapp,
  comoRegistros,
  descartarAnotacoesDoWhatsapp,
  juntarRegistros,
  useAnotacoesCelular,
} from "@/lib/whatsapp/anotacoes";

const css = `
.inc-root{
  --primary:#14161F;--primary-dark:#14161F;--accent:#0B7A55;--accent-warm:#0B7A55;--accent-soft:#E8F6EF;
  --success:#10B981;--warn:#F59E0B;--danger:#EF4444;
  --bg:#EDF0F5;--card:#FFFFFF;--text:#14161F;--muted:#6B7691;--border:#E4E8F0;
  font-family:'DM Sans',-apple-system,sans-serif;background:var(--bg);color:var(--text);
  -webkit-font-smoothing:antialiased;line-height:1.5;font-size:14px;min-height:100vh;
}
.inc-root *{box-sizing:border-box;}
.inc-root h1,.inc-root h2,.inc-root h3,.inc-root h4{margin:0;letter-spacing:-.02em;color:var(--text);}
.inc-root :where(button){font-family:inherit;cursor:pointer;border:none;background:transparent;color:inherit;}
.inc-root p{margin:0;}
.inc-root input,.inc-root textarea,.inc-root select{font-family:inherit;font-size:13px;}

.inc-app{display:grid;grid-template-columns:240px 1fr;min-height:100vh;}
@media(max-width:820px){.inc-app{grid-template-columns:1fr;}.inc-sidebar{display:none;}.inc-main{padding-top:18px;}}
.inc-main{display:flex;flex-direction:column;min-width:0;}

.inc-topbar{background:#fff;border-bottom:1px solid var(--border);padding:14px 26px;display:flex;align-items:center;gap:14px;position:sticky;top:0;z-index:50;flex-wrap:wrap;}
.inc-crumbs{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--muted);}
.inc-crumbs a{color:var(--muted);cursor:pointer;}
.inc-crumbs a:hover{color:var(--accent);}
.inc-crumbs .sep{opacity:.4;}
.inc-crumbs .now{color:var(--text);font-weight:600;}
.inc-spacer{flex:1;}
.inc-status-pill{display:inline-flex;align-items:center;gap:7px;font-size:12px;color:var(--muted);}
.inc-status-pill .dot{width:7px;height:7px;border-radius:50%;background:var(--success);box-shadow:0 0 6px var(--success);}
.inc-btn-ghost{padding:8px 13px;border:1px solid var(--border);background:#fff;border-radius:9px;font-weight:600;font-size:12.5px;color:var(--text);display:inline-flex;align-items:center;gap:6px;transition:.15s;}
.inc-btn-ghost:hover{border-color:var(--accent);color:var(--accent);}

.inc-content{padding:22px 26px 48px;}

/* LIST VIEW */
.list-hero h1{font-family:'Sora',serif;font-weight:800;font-size:30px;letter-spacing:-.4px;margin-bottom:5px;}
.list-hero p{color:var(--muted);font-size:13.5px;}
.list-toolbar{margin-top:18px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;}
.list-search{flex:1;max-width:380px;position:relative;}
.list-search input{width:100%;padding:11px 14px 11px 38px;border:1px solid var(--border);border-radius:10px;outline:none;background:#fff;font-size:13px;}
.list-search input:focus{border-color:var(--accent);}
.list-search svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--muted);}
.list-filter{padding:10px 14px;border:1px solid var(--border);border-radius:10px;background:#fff;cursor:pointer;font-weight:600;font-size:12.5px;color:var(--text);}
.list-actions{margin-left:auto;}
.list-grid{margin-top:18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;}
.student-card{background:#fafbfd;border:1.5px dashed #C9D2E0;border-radius:14px;padding:18px;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease,background .18s ease;position:relative;overflow:hidden;text-align:left;width:100%;color:var(--text);}
.student-card:hover{background:#fff;border-color:var(--accent);border-style:solid;transform:translateY(-3px);box-shadow:0 16px 32px rgba(11,122,85,.22);}
.student-card:hover .sc-info b{color:var(--accent);}
.student-card:hover .sc-tag.muted{background:var(--accent-soft);color:#096746;}
.student-card::before{content:"";position:absolute;top:0;left:0;right:0;height:4px;background:linear-gradient(90deg,var(--accent),var(--accent-warm));opacity:0;transition:.15s;}
.student-card:hover::before{opacity:1;}
.sc-head{display:flex;gap:12px;align-items:center;margin-bottom:12px;}
.sc-avatar{width:46px;height:46px;border-radius:50%;background:linear-gradient(135deg,var(--primary),var(--primary-dark));color:#fff;display:grid;place-items:center;font-family:'Sora',serif;font-weight:800;font-size:18px;flex-shrink:0;}
.sc-avatar.featured{background:linear-gradient(135deg,var(--accent),var(--accent-warm));box-shadow:0 0 0 3px rgba(11,122,85,.2);}
.sc-info b{display:block;font-family:'Sora',serif;font-weight:700;font-size:16px;color:var(--text);letter-spacing:-.2px;transition:color .18s ease;}
.sc-info span{font-size:12px;color:var(--muted);font-weight:500;}
.sc-tags{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px;}
.sc-tag{font-size:10.5px;font-weight:700;padding:3px 8px;border-radius:6px;background:var(--accent-soft);color:#096746;letter-spacing:.2px;}
.sc-tag.muted{background:#EEF1F6;color:#4A586F;}
.sc-stats{display:flex;justify-content:space-between;padding-top:12px;border-top:1px dashed #D6DCE6;font-size:11.5px;color:var(--muted);font-weight:600;}
.sc-stats > div{flex:1;}
.sc-stats b{color:var(--text);font-family:'JetBrains Mono',monospace;font-weight:800;font-size:14px;display:block;margin-bottom:2px;}

/* DETAIL VIEW */
.back{font-size:12.5px;color:var(--muted);display:inline-flex;align-items:center;gap:5px;margin-bottom:10px;}
.back:hover{color:var(--accent);}
.inc-root .btn{padding:10px 16px;border-radius:10px;font-weight:600;font-size:13px;display:inline-flex;align-items:center;gap:7px;transition:.15s;white-space:nowrap;border:none;cursor:pointer;}
 .inc-root .btn-primary{border:1px solid var(--border);box-shadow:none;}
.inc-root .btn-primary:hover{border-color:var(--accent);color:var(--accent)!important;}
.inc-root .btn-secondary{background:#fff;border:1px solid var(--border);color:var(--text);}
.inc-root .btn-secondary:hover{border-color:var(--accent);color:var(--accent);}
/* Exceção: botão Cadastrar aluno mantém o destaque laranja. */
.inc-root .btn-cadastrar{background:linear-gradient(135deg,var(--accent),var(--accent-warm))!important;color:#fff!important;border:none!important;box-shadow:0 6px 16px rgba(11,122,85,.35);}
.inc-root .btn-cadastrar:hover{transform:translateY(-1px);box-shadow:0 10px 22px rgba(11,122,85,.45);filter:brightness(1.03);color:#fff!important;}

.kpis{margin-top:18px;display:grid;grid-template-columns:repeat(4,1fr);gap:12px;}
@media(max-width:1024px){.kpis{grid-template-columns:repeat(2,1fr);}}
.kpi{background:#fff;border:1px solid var(--border);border-radius:12px;padding:14px 16px;position:relative;overflow:hidden;}
.kpi-label{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:600;margin-bottom:6px;}
.kpi-value{font-family:'Sora',serif;font-weight:700;font-size:24px;letter-spacing:-.4px;line-height:1;}
.kpi-value .small{font-size:14px;color:var(--muted);font-weight:500;}
.kpi-sub{font-size:11.5px;color:var(--muted);margin-top:4px;}
.kpi-sub .up{color:var(--success);font-weight:700;}
.kpi-accent{background:#14161F;border:1px solid #14161F;color:#fff;position:relative;overflow:hidden;}
.kpi-accent::before{display:none;}
.kpi-accent .kpi-label{color:rgba(255,255,255,.75);}
.kpi-accent .kpi-value{color:#fff;}
.kpi-accent .kpi-sub{color:rgba(255,255,255,.7);}

.tabs{margin-top:18px;display:flex;background:linear-gradient(180deg,var(--primary) 0%,var(--primary-dark) 100%);border:1px solid var(--navy-darker,#0F1A36);border-radius:11px;padding:5px;gap:2px;overflow-x:auto;box-shadow:0 6px 18px rgba(15,26,54,.18);}
.tab{flex:1;min-width:0;padding:9px 12px;border-radius:8px;font-size:12.5px;font-weight:600;color:#fff !important;text-align:center;display:inline-flex;align-items:center;justify-content:center;gap:7px;border:1px solid transparent;transition:.15s;white-space:nowrap;}
.tab:hover{background:rgba(255,255,255,.08);color:#fff;}
.tab.active{background:linear-gradient(135deg,var(--accent),#0B7A55);color:#fff;box-shadow:0 4px 10px rgba(11,122,85,.35);}
.tab-count{display:inline-grid;place-items:center;padding:2px 6px;border-radius:5px;background:var(--accent);color:#fff !important;font-size:10.5px;font-weight:700;font-family:'JetBrains Mono',monospace;}
.tab.active .tab-count{background:rgba(255,255,255,.22);color:#fff;}

.panel{display:none;flex-direction:column;gap:14px;margin-top:14px;}
.panel.active{display:flex;}

.section{background:#fff;border:1px solid var(--border);border-radius:13px;padding:18px 20px;}
/* Topo de cada aba da ficha: o título numa linha, a etiqueta e os botões embaixo, separados uns dos outros e do que vem depois. */
.section-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:12px;}
.section-head h3{font-family:'Sora',serif;font-weight:700;font-size:18px;letter-spacing:-.2px;flex:1 1 100%;min-width:0;overflow-wrap:break-word;word-break:normal;}
.section-head .legal{font-family:'JetBrains Mono',monospace;font-size:10.5px;color:var(--muted);background:var(--bg);padding:4px 8px;border-radius:6px;font-weight:500;}

.simple{background:#fff;border:1px solid var(--border);border-radius:13px;padding:18px 20px;}
.simple h4{font-family:'Sora',serif;font-weight:700;font-size:17px;margin-bottom:6px;}
.simple p{color:var(--muted);font-size:13px;}

/* Sofia card */
.sofia-card{background:linear-gradient(135deg,#14161F 0%,#0F1A36 100%);border:1px solid #0F1A36;border-radius:14px;padding:18px;color:#fff;position:relative;overflow:hidden;box-shadow:0 10px 28px rgba(15,26,54,.22);}
.sofia-card::before{display:none;}
.sofia-card > *{position:relative;z-index:1;}
.sofia-head{display:flex;align-items:center;gap:10px;margin-bottom:12px;}
.sofia-head .av{width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,var(--accent),var(--accent-warm));display:grid;place-items:center;font-family:'Sora',serif;font-weight:800;color:#fff;font-size:14px;flex-shrink:0;}
.sofia-head b{display:block;font-weight:700;font-size:13.5px;color:#fff;}
.sofia-head span{font-size:11.5px;color:rgba(255,255,255,.7);}
.sofia-q{font-style:italic;font-size:12.5px;color:rgba(255,255,255,.82);line-height:1.5;margin-bottom:12px;}
.sofia-actions{display:flex;flex-direction:column;gap:6px;}
.sofia-action{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:9px;padding:10px 12px;font-size:12.5px;display:flex;align-items:center;gap:8px;text-align:left;width:100%;color:#fff;font-weight:500;transition:.15s;}
.sofia-action:hover{border-color:var(--accent-warm);background:rgba(11,122,85,.14);color:#fff;}
.sofia-action .ico{color:var(--accent-warm);flex-shrink:0;}
.sofia-action .arrow{margin-left:auto;color:rgba(255,255,255,.6);font-size:14px;}

.skill{margin-bottom:11px;}
.skill:last-child{margin-bottom:0;}
.skill-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;font-size:12px;}
.skill-head b{font-weight:600;color:var(--text);}
.skill-head span{font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);font-weight:700;}
.skill-bar{height:6px;background:var(--bg);border-radius:99px;overflow:hidden;}
.skill-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,var(--accent),var(--accent-warm));}
.skill-fill.green{background:linear-gradient(90deg,#10B981,#34D399);}
.skill-fill.warn{background:linear-gradient(90deg,#F59E0B,#FBBF24);}


/* MODAL */
.inc-modal-overlay{position:fixed;inset:0;background:rgba(20,22,31,.45);backdrop-filter:blur(2px);display:none;align-items:center;justify-content:center;z-index:200;padding:24px;}
.inc-modal-overlay.open{display:flex;}
.inc-modal{background:#fff;border-radius:20px;width:100%;max-width:880px;max-height:92vh;overflow:hidden;display:flex;flex-direction:column;border:2px solid #14161F;box-shadow:5px 5px 0 #14161F;}
.inc-modal-bar{display:none;}
.inc-modal-head{padding:18px 24px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:14px;}
.inc-modal-head h2{font-family:'Sora',serif;font-weight:800;font-size:20px;flex:1;}
.inc-modal-head .meta{font-family:'JetBrains Mono',monospace;font-size:10.5px;color:var(--muted);text-align:right;line-height:1.5;}
.inc-modal-close{background:#fff;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;color:#14161F;border:1.5px solid #14161F;cursor:pointer;padding:0;font:inherit;}
.inc-modal-close:hover{background:#EDF0F5;}
.inc-modal-close > *{pointer-events:none;}
.inc-modal-body{padding:22px 24px;overflow-y:auto;flex:1;background:#F0F2F7;}
.inc-modal-body.plain{background:#fff;}
.inc-modal-foot{padding:14px 24px;border-top:1px solid var(--border);background:var(--bg);display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.inc-modal-foot .legal{font-size:11.5px;color:var(--muted);flex:1;min-width:180px;}

@media (max-width: 640px){
  .inc-modal-overlay{padding:0;align-items:flex-end;}
  /* Abas (Visão de hoje / Anamnese / …): em vez de rolar para o lado,
   * dispõem-se em grade de 2 por linha (2+2+1). */
  .tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;overflow-x:visible;}
  .tab{flex:none;width:100%;}
  .inc-modal{max-width:100% !important;max-height:94dvh;height:auto;border-radius:20px 20px 0 0;border-bottom:0;box-shadow:none;}
  /* Topo da janela: o título ocupa a largura toda, com o X ao lado, e o detalhe vai para a linha de baixo. */
  .inc-modal-head{padding:14px 16px;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:10px;row-gap:2px;}
  .inc-modal-head > .meta{grid-column:1 / -1;grid-row:2;text-align:left;}
  .inc-modal-head h2{font-size:17px;line-height:1.25;}
  .inc-modal-body{padding:16px;-webkit-overflow-scrolling:touch;padding-bottom:calc(16px + env(safe-area-inset-bottom));}
  .inc-modal-foot{padding:12px 16px calc(12px + env(safe-area-inset-bottom)) !important;flex-direction:column-reverse;align-items:stretch;gap:8px;position:sticky;bottom:0;background:#fff;z-index:5;border-top:1px solid var(--border);}
  .inc-modal-foot .legal{display:none;}
  .inc-modal-foot button,.inc-modal-foot .inc-btn-ghost,.inc-modal-foot .btn{width:100%;justify-content:center;margin:0 !important;}
  .inc-modal-body.plain > div[style*="flex-end"],
  .inc-modal-body.plain > div:last-child{flex-direction:column-reverse !important;align-items:stretch !important;}
  .inc-modal-body.plain > div:last-child > button{width:100%;justify-content:center;}
  .inc-modal-body.plain > div > div[style*="display: flex"]{flex-wrap:wrap;}
  .inc-modal-body.plain select,
  .inc-modal-body.plain input{font-size:16px !important;}
}

.inc-tut-step{display:grid;grid-template-columns:36px 1fr;gap:14px;padding:14px;border:1px solid var(--border);border-radius:11px;background:linear-gradient(180deg,#fff,#FAFBFE);margin-bottom:8px;}
.inc-tut-num{width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,var(--accent),var(--accent-warm));color:#fff;display:grid;place-items:center;font-family:'Sora',serif;font-weight:800;font-size:15px;}
.inc-tut-step b{display:block;font-weight:700;font-size:14px;margin-bottom:2px;}
.inc-tut-step p{font-size:12.5px;color:var(--muted);line-height:1.5;}

.inc-adapt-item{display:grid;grid-template-columns:32px 1fr auto;gap:14px;align-items:start;padding:14px;border:1px solid var(--border);border-radius:11px;margin-bottom:8px;background:#fff;}
.inc-adapt-num{width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,var(--accent),var(--accent-warm));color:#fff;display:grid;place-items:center;font-family:'Sora',serif;font-weight:800;font-size:14px;}
.inc-adapt-item h4{font-weight:700;font-size:14px;}
.inc-adapt-item p{font-size:12.5px;color:var(--muted);line-height:1.5;margin-top:3px;}
.inc-adapt-item .meta{margin-top:6px;font-family:'JetBrains Mono',monospace;font-size:10.5px;color:var(--accent);font-weight:700;}

.inc-a4{background:#fff;width:100%;max-width:760px;margin:0 auto;padding:40px 50px;font-family:'Sora',serif;color:#000;border:1px solid var(--border);border-radius:6px;}
.inc-a4-head{display:grid;grid-template-columns:1fr auto;gap:14px;align-items:center;border-bottom:3px double #000;padding-bottom:14px;margin-bottom:18px;}
.inc-a4-logo{width:60px;height:60px;border-radius:50%;background:linear-gradient(135deg,var(--primary),var(--primary-dark));color:#fff;display:grid;place-items:center;font-family:'Sora',serif;font-weight:900;font-size:22px;}
.inc-a4-head .center{text-align:center;font-family:'DM Sans',sans-serif;}
.inc-a4-head .center b{display:block;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;}
.inc-a4-head .center span{font-size:11px;color:#444;}
.inc-a4-head .stamp{font-family:'JetBrains Mono',monospace;font-size:10px;color:#666;text-align:right;line-height:1.5;}
.inc-a4 h1{font-family:'Sora',serif;font-weight:800;font-size:18px;text-align:center;margin-bottom:18px;text-transform:uppercase;letter-spacing:.05em;}
.inc-a4 .ident{display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;font-size:12.5px;margin-bottom:18px;border:1px solid #000;padding:10px 14px;font-family:'DM Sans',sans-serif;}
.inc-a4 h2{font-family:'Sora',serif;font-weight:700;font-size:13px;background:#000;color:#fff;padding:5px 12px;margin:14px 0 8px;text-transform:uppercase;letter-spacing:.06em;}
.inc-a4 p{font-size:13px;line-height:1.6;text-align:justify;margin-bottom:8px;}
.inc-a4 ul{font-size:12.5px;line-height:1.7;padding-left:22px;margin-bottom:8px;font-family:'DM Sans',sans-serif;}

@media(max-width:720px){.inc-app{grid-template-columns:1fr;}}
@media(max-width:480px){
  .kpis{grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;}
  .kpi{padding:10px 12px;border-radius:10px;}
  .kpi-value{font-size:19px;}
  .kpi-value .small{font-size:12px;}
  .kpi-label{font-size:10px;margin-bottom:4px;}
  .kpi-sub{font-size:10.5px;margin-top:3px;}
  .list-grid{grid-template-columns:1fr;gap:10px;}
  .plan-hero{padding:16px;}
  .plan-hero h3{font-size:18px;}
  .inc-a4{padding:16px !important;}
  input,select,textarea{font-size:16px !important;}
  .list-toolbar{flex-direction:column;align-items:stretch;gap:8px;}
  .list-toolbar .list-search{max-width:100%;width:100%;}
  .list-toolbar .list-filter,
  .list-toolbar .list-actions{width:100%;}
  .list-toolbar .list-actions{margin-left:0;}
  .list-toolbar .list-actions > *{width:100%;justify-content:center;}
}

/* PLAN tab */
.plan-hero{background:linear-gradient(135deg,var(--primary),var(--primary-dark));color:#fff;border-radius:14px;padding:20px 22px;position:relative;overflow:hidden;margin-bottom:14px;}
.plan-hero::before{content:"";position:absolute;top:-40%;right:-15%;width:70%;height:140%;background:radial-gradient(circle,rgba(11,122,85,.32) 0%,transparent 60%);pointer-events:none;}
.plan-hero > *{position:relative;z-index:1;}
.plan-hero .tag-line{font-family:'JetBrains Mono',monospace;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:rgba(255,255,255,.7);margin-bottom:8px;}
.plan-hero h3{font-family:'Sora',serif;font-size:22px;font-weight:700;margin-bottom:10px;color:#fff;}
.plan-hero p{color:rgba(255,255,255,.85);font-size:13px;margin-bottom:14px;}
.plan-strats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px;}
@media(max-width:1024px){.plan-strats{grid-template-columns:1fr;}}
.plan-strat{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:12px 14px;}
.plan-strat b{display:block;color:var(--accent-warm);font-size:12px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:5px;}
.plan-strat span{color:rgba(255,255,255,.85);font-size:12.5px;line-height:1.45;}
.plan-list{display:flex;flex-direction:column;gap:10px;margin-top:14px;}
/* Barra da lista de planos: quando não cabe numa linha, o que sobra desce inteiro para a linha de baixo. */
.plan-barra{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:6px 2px;}
.plan-barra > *{white-space:nowrap;}
.plan-modo{margin-left:auto;display:inline-flex;border:1px solid var(--border);border-radius:8px;overflow:hidden;}
@media(max-width:640px){
  .plan-barra > button{min-height:40px;}
  .plan-modo{margin-left:0;flex:1 1 100%;}
  .plan-modo button{flex:1;min-height:40px;}
}
.plan-item{background:#fff;border:1px solid var(--border);border-radius:11px;padding:14px 16px;display:grid;grid-template-columns:80px 1fr auto;gap:14px;align-items:center;}
@media(max-width:720px){.plan-item{grid-template-columns:1fr;}}
.plan-item .when{font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase;}
.plan-item .when b{display:block;font-size:14px;color:var(--text);}
.plan-item h5{font-weight:700;font-size:13.5px;margin-bottom:4px;}
.plan-item .meta-row{display:flex;flex-wrap:wrap;gap:6px;font-size:11.5px;color:var(--muted);}
.plan-item .bncc{font-family:'JetBrains Mono',monospace;background:var(--bg);padding:2px 7px;border-radius:5px;color:var(--text);font-weight:600;}
.plan-item .adapted{background:var(--accent-soft);color:#096746;padding:2px 7px;border-radius:5px;font-weight:700;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;}

/* REG tab */
.reg-filters{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;}
.reg-filter{padding:7px 12px;border-radius:8px;background:#fff;border:1px solid var(--border);font-size:12px;font-weight:600;color:var(--text);cursor:pointer;transition:.15s;}
.reg-filter.active,.reg-filter:hover{background:var(--accent);border-color:var(--accent);color:#fff;}
.reg-list{display:flex;flex-direction:column;gap:10px;}
.reg-item{background:#fff;border:1px solid var(--border);border-radius:11px;padding:14px 16px;}
.reg-item-head{display:flex;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap;}
.reg-when{font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);font-weight:700;}
.reg-author{font-size:12px;font-weight:600;color:var(--text);}
.reg-cat{font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:5px;text-transform:uppercase;letter-spacing:.04em;margin-left:auto;}
.reg-cat.ped{background:#E0F2FE;color:#0C4A6E;}
.reg-cat.com{background:#FEF3C7;color:#78350F;}
.reg-cat.sen{background:#FCE7F3;color:#831843;}
.reg-cat.fam{background:#DCFCE7;color:#14532D;}
.reg-body{font-size:13px;color:var(--text);line-height:1.5;}
.reg-acoes{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:10px;}
.inc-saidas{display:flex;flex-direction:column;gap:12px;}
.inc-saidas-intro{margin:0;font-size:14px;}
.inc-saida{border:1.5px solid var(--border);border-radius:14px;padding:14px 16px;background:#fff;display:flex;flex-direction:column;gap:8px;align-items:flex-start;}
.inc-saida h3{margin:0;font-size:15px;font-weight:800;}
.inc-saida p{margin:0;font-size:13.5px;line-height:1.5;color:var(--text);}
.inc-saida p.mu{color:var(--muted);font-size:12.5px;}
.inc-saida.perigo{border-color:#F2604B;background:#FFF6F4;}
.inc-saida .btn,.inc-saida .inc-btn-ghost{min-height:42px;padding:10px 16px;}
.inc-saida-confirma{display:flex;flex-direction:column;gap:8px;align-items:flex-start;width:100%;}
.inc-saida-botoes{display:flex;gap:8px;flex-wrap:wrap;}
.btn.inc-btn-perigo,.btn.inc-btn-perigo:hover{background:#F2604B!important;color:#14161F!important;}
@media (max-width:640px){
  .inc-saida .btn,.inc-saida .inc-btn-ghost{width:100%;justify-content:center;}
  .inc-saida-botoes{width:100%;flex-direction:column;}
}
.reg-acoes .inc-btn-ghost,.reg-acoes .btn{min-height:38px;}
.reg-corrigir textarea{width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:8px;font-family:inherit;font-size:14px;line-height:1.5;color:var(--text);background:#fff;resize:vertical;}
.reg-att{margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;}
.reg-att span{font-size:11px;background:var(--bg);padding:4px 8px;border-radius:6px;color:var(--muted);font-weight:600;display:inline-flex;align-items:center;gap:4px;}

/* REL tab */
.rel-feature{background:linear-gradient(135deg,var(--accent-soft),#E3F5EC);border:1px solid #9FD9C1;border-radius:14px;padding:18px 20px;margin-bottom:14px;}
.rel-feature h4{font-family:'Sora',serif;font-size:18px;color:#064E36;margin-bottom:6px;}
.rel-feature p{color:#064E36;font-size:12.5px;margin-bottom:12px;}

/* DOC tab */
.doc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;}
.doc-card{background:#fff;border:1px solid var(--border);border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:8px;}
.doc-card .doc-head{display:flex;align-items:center;gap:10px;}
.doc-card .doc-ic{width:36px;height:36px;border-radius:8px;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;font-family:'Sora',serif;font-weight:800;font-size:12px;flex-shrink:0;}
.doc-card b{font-size:13.5px;font-weight:700;line-height:1.3;}
.doc-card .doc-meta{font-size:11.5px;color:var(--muted);}
.doc-card .doc-acts{display:flex;gap:6px;margin-top:6px;}
.doc-card .doc-acts button{flex:1;padding:7px 10px;border-radius:7px;font-size:11.5px;font-weight:600;border:1px solid var(--border);background:#fff;color:var(--text);cursor:pointer;transition:.15s;display:inline-flex;align-items:center;justify-content:center;gap:5px;}
.doc-card .doc-acts button:hover{border-color:var(--accent);color:var(--accent);}
.doc-card .doc-acts .primary{background:linear-gradient(135deg,var(--accent),var(--accent-warm));color:#fff;border:none;}

/* Anamnese eixos */
.anam-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 18px;margin-top:14px;}
@media(max-width:720px){.anam-grid{grid-template-columns:1fr;}}
.anam-row{display:flex;flex-direction:column;gap:5px;padding:8px 0;border-bottom:1px dashed var(--border);}
.anam-row-head{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px;}
.anam-row-head b{font-weight:600;color:var(--text);}
.anam-row-head span{font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);font-weight:700;}
.anam-bar{height:6px;background:var(--bg);border-radius:99px;overflow:hidden;}
.anam-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,var(--accent),var(--accent-warm));transition:width .3s;}
.anam-fill.ok{background:linear-gradient(90deg,#10B981,#34D399);}
.anam-fill.warn{background:linear-gradient(90deg,#F59E0B,#FBBF24);}
.anam-fill.muted{background:var(--border);}

/* Anamnese accordion */
.anam-list{display:flex;flex-direction:column;gap:8px;margin-top:14px;}
.anam-item{background:#fff;border:1px solid var(--border);border-radius:11px;overflow:hidden;}
.anam-summary{width:100%;display:grid;grid-template-columns:1fr auto auto;gap:14px;align-items:center;padding:12px 14px;background:#fff;cursor:pointer;text-align:left;border:none;}
.anam-summary:hover{background:#FAFBFE;}
.anam-summary .label{display:flex;flex-direction:column;gap:6px;min-width:0;}
.anam-summary .label b{font-weight:600;font-size:13px;color:var(--text);display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;}
.anam-summary .label b span{white-space:nowrap;}
.anam-summary .label .bar{height:5px;background:var(--bg);border-radius:99px;overflow:hidden;width:100%;max-width:280px;}
.anam-summary .label .bar > div{height:100%;border-radius:99px;background:linear-gradient(90deg,var(--accent),var(--accent-warm));transition:width .25s;}
.anam-summary .label .bar > div.ok{background:linear-gradient(90deg,#10B981,#34D399);}
.anam-summary .label .bar > div.warn{background:linear-gradient(90deg,#F59E0B,#FBBF24);}
.anam-summary .label .bar > div.muted{background:var(--border);}
.anam-summary .pct{font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:700;color:var(--muted);}
.anam-summary .chev{color:var(--muted);transition:transform .2s;}
.anam-summary.open .chev{transform:rotate(90deg);color:var(--accent);}
.anam-body{padding:6px 14px 14px;border-top:1px dashed var(--border);background:#FAFBFE;display:flex;flex-direction:column;gap:8px;}
.anam-desc{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;padding:10px 12px;background:#fff;border:1px solid var(--border);border-radius:9px;}
@media(max-width:720px){.anam-desc{grid-template-columns:1fr;}}
.anam-desc p{font-size:12.5px;color:var(--text);line-height:1.4;margin:0;}
.anam-status-group{display:flex;gap:4px;flex-wrap:wrap;}
.anam-status-btn{padding:5px 10px;border-radius:6px;font-size:11px;font-weight:600;border:1px solid var(--border);background:#fff;color:var(--muted);cursor:pointer;transition:.15s;white-space:nowrap;}
.anam-status-btn:hover{border-color:var(--accent);color:var(--accent);}
.anam-status-btn.active.consolidado{background:#DCFCE7;border-color:#10B981;color:#14532D;}
.anam-status-btn.active.desenvolvimento{background:var(--accent-soft);border-color:var(--accent);color:#064E36;}
.anam-status-btn.active.naoAlcancado{background:#FEE2E2;border-color:#EF4444;color:#7F1D1D;}
.anam-status-btn.active.naoObservado{background:var(--bg);border-color:var(--border);color:var(--text);}
`;

const printCss = `
@media print {
  body * { visibility: hidden !important; }
  #anam-print-area, #anam-print-area * { visibility: visible !important; }
  #anam-print-area { position: absolute !important; inset: 0 !important; padding: 0 !important; background:#fff !important; }
  .inc-modal-bar, .inc-modal-head, .inc-modal-foot { display: none !important; }
  .inc-modal { box-shadow: none !important; max-width: 100% !important; }
  .inc-modal-body { background:#fff !important; padding: 0 !important; overflow: visible !important; }
}
`;

type TabKey = "hoje" | "anam" | "pei" | "plan" | "reg" | "rel";
type ViewKey = "list" | "detail";

type Student = {
  id: string; name: string; initials: string; age: string; turma: string;
  diag: string; cid: string; cids?: string[]; aee: string; anoEscolar?: string; featured?: boolean;
  anamnese: string; registros: string; trend: string; trendTone: "ok" | "warn" | "muted";
};

// As partes da ficha do aluno, na ordem em que aparecem nas abas.
const ABAS_DA_FICHA: Array<{ k: TabKey; nome: string }> = [
  { k: "hoje", nome: "Resumo" },
  { k: "anam", nome: "Anamnese" },
  { k: "pei", nome: "PEI" },
  { k: "plan", nome: "Planejamento" },
  { k: "reg", nome: "Registros" },
  { k: "rel", nome: "Relatório" },
];
// A aba em que se faz cada etapa do "próximo passo" do Resumo.
const ABA_DA_ETAPA: Record<Etapa, TabKey> = { anamnese: "anam", pei: "pei", registros: "reg" };

const TUTORIAL_STEPS = [
  { t: "Escolha o aluno", d: "Na lista da Inclusão, toque no cartão do aluno para abrir a ficha dele." },
  { t: "Comece pelo Resumo", d: "A aba Resumo mostra o próximo passo do aluno: primeiro a anamnese, depois o PEI e, por fim, os registros das aulas." },
  { t: "Responda a Anamnese", d: "São 14 eixos guiados. Em cada um, você marca o que o aluno já faz e anota o que observou." },
  { t: "Monte o PEI", d: "Na aba PEI, você preenche o plano do aluno ou pede para a Sofia escrever com você." },
  { t: "Adapte as aulas no Planejamento", d: "Use Gerar aula adaptada: a Sofia monta a aula com base na anamnese e no PEI do aluno." },
  { t: "Anote nos Registros", d: "Cada registro conta o que aconteceu na aula. Eles entram depois no relatório." },
  { t: "Gere o Relatório", d: "Escolha o período e a Sofia junta os registros, o PEI e a anamnese em um parecer pronto para exportar." },
];

const REG_ITEMS: Array<{ when: string; who: string; cat: "ped" | "fam" | "sen" | "com"; catLabel: string; body: string; att: string[] }> = [];

const DOCS: Array<{ ic: string; t: string; who: string; date: string; size: string }> = [];

type AnamStatus = "consolidado" | "desenvolvimento" | "naoAlcancado" | "naoObservado";
const ANAM_STATUS_VALUE: Record<AnamStatus, number> = {
  consolidado: 100, desenvolvimento: 60, naoAlcancado: 20, naoObservado: 0,
};
const ANAM_STATUS_LABEL: Record<AnamStatus, string> = {
  consolidado: "Consolidado", desenvolvimento: "Em desenvolvimento", naoAlcancado: "Não alcançado", naoObservado: "Não observado",
};

/** Converte os eixos da Anamnese (estrutura interna do app) em
 *  `AnamneseData` para o gerador de documento padronizado (PDF/Word). */
function buildAnamneseDocData(
  student: Student | undefined | null,
  anamData: Array<{ l: string; items: Array<{ d: string; s: AnamStatus }>; obs: string }>,
  mode: "completo" | "preenchido",
): AnamneseData {
  const secoesCustom = anamData
    .map((e) => {
      const items = mode === "completo"
        ? e.items
        : e.items.filter((i) => i.s !== "naoObservado");
      const obs = (e.obs || "").trim();
      if (mode === "preenchido" && items.length === 0 && !obs) return null;
      const linhasItens = items.map((it) => `• ${ANAM_STATUS_LABEL[it.s]}: ${it.d}`);
      const corpoItens = linhasItens.length > 0
        ? linhasItens.join("\n")
        : (mode === "completo" ? "Nenhum descritor avaliado." : "");
      const corpoObs = obs ? `\nObservações: ${obs}` : "";
      return { titulo: e.l, conteudo: (corpoItens + corpoObs).trim() || "—" };
    })
    .filter((s): s is { titulo: string; conteudo: string } => s !== null);

  return {
    identificacao: {
      nomeAluno: student?.name || "",
      idade: student?.age || "",
      turma: student?.turma || "",
      anoReferencia: student?.anoEscolar || "",
      diagnosticoCid: [student?.diag, student?.cid].filter(Boolean).join(" · "),
      dataPreenchimento: brDateKey(),
    },
    secoesCustom,
  };
}

const ANAMNESE_EIXOS: Array<{ l: string; items: Array<{ d: string; s: AnamStatus }> }> = [
  { l: "Ano de Referência", items: [
    { d: "Reconhece o ano/etapa em que está matriculado", s: "naoObservado" },
    { d: "Identifica a turma e a professora regente", s: "naoObservado" },
  ]},
  { l: "Desempenho Acadêmico", items: [
    { d: "Leitura de palavras com sílabas simples (CV)", s: "naoObservado" },
    { d: "Resolução de adição até 20 com material concreto", s: "naoObservado" },
    { d: "Escrita do próprio nome", s: "naoObservado" },
    { d: "Cópia de frases curtas do quadro", s: "naoObservado" },
  ]},
  { l: "Aspectos Pedagógicos", items: [
    { d: "Permanece na atividade por 15 min com mediação", s: "naoObservado" },
    { d: "Aceita apoio visual (pictogramas, fichas)", s: "naoObservado" },
    { d: "Tolera mudanças na rotina avisadas previamente", s: "naoObservado" },
  ]},
  { l: "Psicomotores", items: [
    { d: "Coordenação motora ampla (correr, pular, equilíbrio)", s: "naoObservado" },
    { d: "Coordenação motora fina (preensão do lápis, recorte)", s: "naoObservado" },
    { d: "Lateralidade definida", s: "naoObservado" },
  ]},
  { l: "Interações Sociais", items: [
    { d: "Inicia contato com colegas em duplas", s: "naoObservado" },
    { d: "Participa de brincadeiras coletivas com mediação", s: "naoObservado" },
    { d: "Respeita turnos em jogos simples", s: "naoObservado" },
  ]},
  { l: "Independência", items: [
    { d: "Vai ao banheiro sem auxílio", s: "naoObservado" },
    { d: "Organiza o próprio material escolar", s: "naoObservado" },
    { d: "Lancha sozinho", s: "naoObservado" },
  ]},
  { l: "Autonomia", items: [
    { d: "Pede ajuda quando precisa", s: "naoObservado" },
    { d: "Toma decisões simples (escolher atividade)", s: "naoObservado" },
    { d: "Identifica e nomeia próprias dificuldades", s: "naoObservado" },
  ]},
  { l: "Emoção", items: [
    { d: "Reconhece emoções básicas em si", s: "naoObservado" },
    { d: "Solicita pausa ao perceber sobrecarga", s: "naoObservado" },
    { d: "Aceita estratégias de autorregulação (respiração, fone)", s: "naoObservado" },
  ]},
  { l: "Memória", items: [
    { d: "Recupera informações de aulas anteriores com pistas", s: "naoObservado" },
    { d: "Memoriza rotinas visuais", s: "naoObservado" },
    { d: "Lembra combinados da turma", s: "naoObservado" },
  ]},
  { l: "Dificuldades & Potencialidades", items: [
    { d: "Dificuldade: leitura coletiva em voz alta", s: "naoObservado" },
    { d: "Potencialidade: raciocínio lógico-matemático concreto", s: "naoObservado" },
    { d: "Potencialidade: memória visual", s: "naoObservado" },
  ]},
  { l: "Estratégias", items: [
    { d: "Material concreto em Matemática", s: "naoObservado" },
    { d: "Apoio visual (pictogramas) em Português", s: "naoObservado" },
    { d: "Mediação de pares em atividades em dupla", s: "naoObservado" },
  ]},
  { l: "Recursos", items: [
    { d: "Fones abafadores disponíveis em sala", s: "naoObservado" },
    { d: "Canto da calma estruturado", s: "naoObservado" },
    { d: "Sala AEE 2x/semana", s: "naoObservado" },
    { d: "Software de comunicação alternativa", s: "naoObservado" },
  ]},
  { l: "Contexto Familiar", items: [
    { d: "Família participa de reuniões bimestrais", s: "naoObservado" },
    { d: "O responsável acompanha tarefas em casa", s: "naoObservado" },
    { d: "Comunicação família-escola via agenda diária", s: "naoObservado" },
  ]},
  { l: "Observações", items: [
    { d: "Observações abertas da equipe pedagógica", s: "naoObservado" },
    { d: "Observações abertas da família", s: "naoObservado" },
  ]},
];

/**
 * Versão da Anamnese específica para Educação Infantil (0 a 5 anos).
 * Os eixos foram redesenhados em torno dos campos de experiência da BNCC,
 * dos cuidados da rotina e dos marcos do desenvolvimento típicos da etapa.
 */
const ANAMNESE_EIXOS_EI: Array<{ l: string; items: Array<{ d: string; s: AnamStatus }> }> = [
  { l: "Ano de Referência", items: [
    { d: "Reconhece a sala, a professora e os adultos da rotina", s: "naoObservado" },
    { d: "Adapta-se à rotina da turma (entrada, roda, parque, saída)", s: "naoObservado" },
  ]},
  { l: "O eu, o outro e o nós", items: [
    { d: "Reconhece o próprio nome quando chamado(a)", s: "naoObservado" },
    { d: "Brinca lado a lado com colegas", s: "naoObservado" },
    { d: "Aceita o toque afetuoso dos adultos de referência", s: "naoObservado" },
    { d: "Participa de pequenas combinações da turma", s: "naoObservado" },
  ]},
  { l: "Corpo, gestos e movimentos", items: [
    { d: "Sustenta o equilíbrio em pé e ao andar", s: "naoObservado" },
    { d: "Sobe e desce degraus baixos com apoio", s: "naoObservado" },
    { d: "Realiza rabiscos circulares e lineares", s: "naoObservado" },
    { d: "Manuseia objetos pequenos com pinça funcional", s: "naoObservado" },
  ]},
  { l: "Traços, sons, cores e formas", items: [
    { d: "Explora diferentes materiais (tinta, massinha, areia)", s: "naoObservado" },
    { d: "Reage a estímulos sonoros e musicais", s: "naoObservado" },
    { d: "Nomeia cores primárias em situações lúdicas", s: "naoObservado" },
    { d: "Participa de brincadeiras de imitação e faz de conta", s: "naoObservado" },
  ]},
  { l: "Escuta, fala, pensamento e imaginação", items: [
    { d: "Atende ao próprio nome e segue comando simples", s: "naoObservado" },
    { d: "Usa palavras, gestos ou CAA para se comunicar", s: "naoObservado" },
    { d: "Aponta para o que deseja em vez de chorar/gritar", s: "naoObservado" },
    { d: "Demonstra interesse por histórias e livros de imagens", s: "naoObservado" },
  ]},
  { l: "Espaços, tempos, quantidades e relações", items: [
    { d: "Reconhece pertences próprios na sala", s: "naoObservado" },
    { d: "Encaixa peças de quebra-cabeças de 4 a 8 peças", s: "naoObservado" },
    { d: "Organiza objetos por cor, tamanho ou forma com apoio", s: "naoObservado" },
    { d: "Compreende noções de antes/depois na rotina visual", s: "naoObservado" },
  ]},
  { l: "Autonomia e cuidados de si", items: [
    { d: "Alimenta-se sozinho(a) com colher (com mínima ajuda)", s: "naoObservado" },
    { d: "Comunica a necessidade de ir ao banheiro (gesto/fala/CAA)", s: "naoObservado" },
    { d: "Lava as mãos seguindo a sequência da rotina", s: "naoObservado" },
    { d: "Calça e descalça sapatos com velcro de forma autônoma", s: "naoObservado" },
  ]},
  { l: "Emoção e autorregulação", items: [
    { d: "Reconhece emoções básicas em figuras ou no espelho", s: "naoObservado" },
    { d: "Procura adulto de referência em situações de desconforto", s: "naoObservado" },
    { d: "Aceita estratégias de acolhimento (colo, canto calmo, música)", s: "naoObservado" },
    { d: "Despede-se do responsável na entrada sem crise prolongada", s: "naoObservado" },
  ]},
  { l: "Memória e atenção", items: [
    { d: "Permanece em atividade dirigida por pelo menos 5–10 minutos", s: "naoObservado" },
    { d: "Imita sequências curtas de gestos ou sons", s: "naoObservado" },
    { d: "Lembra de combinados simples ao longo do dia", s: "naoObservado" },
  ]},
  { l: "Dificuldades & Potencialidades", items: [
    { d: "Dificuldade: transições entre atividades sem aviso prévio", s: "naoObservado" },
    { d: "Potencialidade: curiosidade ativa em brincadeiras sensoriais", s: "naoObservado" },
    { d: "Potencialidade: vínculo afetivo com adulto de referência", s: "naoObservado" },
  ]},
  { l: "Estratégias", items: [
    { d: "Rotina visual fixa com pictogramas em todos os momentos", s: "naoObservado" },
    { d: "Antecipação de transições com música ou objeto de referência", s: "naoObservado" },
    { d: "Mediação afetiva e modelagem do adulto em brincadeiras", s: "naoObservado" },
  ]},
  { l: "Recursos", items: [
    { d: "Cantinho calmo com almofadas e materiais sensoriais", s: "naoObservado" },
    { d: "Pranchas de CAA com vocabulário da rotina", s: "naoObservado" },
    { d: "Brinquedos adaptados (encaixe grande, livros táteis)", s: "naoObservado" },
    { d: "Acompanhamento de AEE ou estimulação precoce", s: "naoObservado" },
  ]},
  { l: "Contexto Familiar", items: [
    { d: "Família mantém rotina previsível em casa", s: "naoObservado" },
    { d: "Comunicação diária via agenda ou aplicativo", s: "naoObservado" },
    { d: "Família participa de atendimentos externos quando indicados", s: "naoObservado" },
  ]},
  { l: "Observações", items: [
    { d: "Observações abertas da equipe pedagógica", s: "naoObservado" },
    { d: "Observações abertas da família", s: "naoObservado" },
  ]},
];

const ANAM_SUGESTOES: Record<string, string[]> = {
  "Ano de Referência": [
    "Há defasagem de 1 ano entre idade e ano cursado.",
    "Vivenciou retenção anterior — orientação é manter a turma atual.",
    "Adaptação ao novo ano ocorreu sem resistência significativa.",
  ],
  "Desempenho Acadêmico": [
    "Avanços são mais consistentes em atividades individuais do que coletivas.",
    "Demonstra maior facilidade em tarefas concretas e visuais.",
    "Necessita de tempo estendido para concluir avaliações.",
    "Produz melhor quando há modelo escrito disponível para consulta.",
  ],
  "Aspectos Pedagógicos": [
    "Engajamento aumenta quando a atividade é dividida em etapas curtas.",
    "Reage melhor a comandos diretos e objetivos, um de cada vez.",
    "Demonstra interesse por temas ligados a [completar com interesse específico].",
  ],
  "Psicomotores": [
    "Apresenta cansaço motor após períodos longos de escrita.",
    "Necessita de adaptação de pegador no lápis ou tesoura.",
    "Equilíbrio e postura sentada exigem reposicionamento frequente.",
  ],
  "Interações Sociais": [
    "Apresenta vínculo mais forte com 1 ou 2 colegas específicos.",
    "Em conflitos, tende a se retrair em vez de verbalizar.",
    "Aceita melhor a aproximação de pares quando proposta por adulto.",
  ],
  "Independência": [
    "Realiza a rotina de higiene com supervisão à distância.",
    "Esquece itens pessoais com frequência ao final do turno.",
    "Tem preferências alimentares marcadas que impactam o lanche.",
  ],
  "Autonomia": [
    "Recorre ao adulto antes de tentar resolver sozinho.",
    "Aceita escolhas dirigidas (entre 2 opções) com mais segurança.",
    "Tem dificuldade em verbalizar do que precisa, mas aponta ou mostra.",
  ],
  "Emoção": [
    "Frustração aparece principalmente diante de erros em público.",
    "Sinais de sobrecarga: cobrir ouvidos, isolar-se, recusar atividade.",
    "Responde bem ao acolhimento individual antes de retornar à tarefa.",
  ],
  "Memória": [
    "Retém melhor conteúdos associados a imagens ou músicas.",
    "Dificuldade em recuperar instruções verbais longas.",
    "Necessita revisão frequente de conteúdos da semana anterior.",
  ],
  "Dificuldades & Potencialidades": [
    "Habilidade marcante em [arte/música/montagem/tecnologia] — usar como ponte.",
    "Maior barreira hoje é a sustentação da atenção em tarefas longas.",
    "Demonstra interesse por temas específicos que podem servir de gancho pedagógico.",
  ],
  "Estratégias": [
    "Antecipar a rotina do dia com cronograma visual no início da aula.",
    "Combinar sinal não-verbal para pedir pausa sem expor o aluno.",
    "Reduzir a quantidade de itens por folha mantendo o objetivo.",
  ],
  "Recursos": [
    "Faz uso de relatório de terapia (fono/TO/psicologia) — anexar quando possível.",
    "Material adaptado é confeccionado pela professora de apoio.",
    "Família dispõe de equipamento de tecnologia assistiva em casa.",
  ],
  "Contexto Familiar": [
    "Mudanças recentes na rotina familiar podem impactar o comportamento.",
    "Responsável demonstra abertura para orientações da escola.",
    "Há outro profissional (terapeuta/médico) acompanhando fora da escola.",
  ],
  "Observações": [
    "Evolução percebida principalmente em [área específica] neste período.",
    "Ponto que merece reavaliação no próximo bimestre.",
    "Encaminhamento sugerido à equipe multidisciplinar para alinhamento.",
  ],
};

const ANAM_SUGESTOES_EI: Record<string, string[]> = {
  "Ano de Referência": [
    "Em processo de adaptação à rotina escolar.",
    "Já reconhece adultos de referência e o espaço da sala.",
    "Necessita de objeto de transição na chegada.",
  ],
  "O eu, o outro e o nós": [
    "Brinca preferencialmente sozinho(a), com aproximações pontuais.",
    "Apresenta vínculo seguro com 1 ou 2 adultos da equipe.",
    "Aceita melhor o contato com pares quando mediado por adulto.",
  ],
  "Corpo, gestos e movimentos": [
    "Cansaço motor rápido em atividades de coordenação fina.",
    "Prefere brincadeiras corporais amplas (correr, pular, rodar).",
    "Necessita de adaptação na pegada de lápis e tesoura.",
  ],
  "Traços, sons, cores e formas": [
    "Demonstra forte interesse por música e movimento.",
    "Hipersensibilidade a alguns sons (sinos, gritos).",
    "Engaja-se bem com materiais sensoriais (tinta, massinha, areia).",
  ],
  "Escuta, fala, pensamento e imaginação": [
    "Comunicação predominantemente por gestos e apontar.",
    "Vocabulário expressivo restrito a 5–10 palavras funcionais.",
    "Compreende ordens simples acompanhadas de gesto.",
  ],
  "Espaços, tempos, quantidades e relações": [
    "Organiza objetos por cor com apoio do adulto.",
    "Necessita rotina visual para compreender a sequência do dia.",
    "Demonstra interesse por encaixes e empilhamento.",
  ],
  "Autonomia e cuidados de si": [
    "Em desfralde — comunica a necessidade por gesto.",
    "Alimenta-se sozinho(a) com pequena supervisão.",
    "Necessita auxílio para vestir-se e calçar-se.",
  ],
  "Emoção e autorregulação": [
    "Crises de choro em transições não antecipadas.",
    "Procura cantinho calmo quando sobrecarregado(a).",
    "Responde bem ao colo e ao acolhimento individual.",
  ],
  "Memória e atenção": [
    "Lembra de cantigas e rotinas musicais com facilidade.",
    "Atenção sustentada por períodos curtos (5–10 min).",
    "Necessita revisão diária dos combinados.",
  ],
  "Dificuldades & Potencialidades": [
    "Maior barreira: comunicação verbal expressiva.",
    "Potencialidade marcante em [música/encaixes/movimento].",
    "Demonstra interesse por animais/personagens específicos — usar como ponte.",
  ],
  "Estratégias": [
    "Antecipar transições com música, objeto ou pictograma.",
    "Reduzir o tempo de exposição a atividades dirigidas.",
    "Combinar sinal não-verbal para pedir pausa.",
  ],
  "Recursos": [
    "Família dispõe de prancha CAA simples em casa.",
    "Atendimento de estimulação precoce em andamento.",
    "Necessita de mobiliário adaptado para a faixa etária.",
  ],
  "Contexto Familiar": [
    "Mudanças recentes na rotina familiar afetam o sono.",
    "Responsável demonstra abertura para orientações da escola.",
    "Outros profissionais (fono/TO) acompanham fora da escola.",
  ],
  "Observações": [
    "Evolução percebida principalmente em [campo de experiência] neste período.",
    "Ponto que merece reavaliação no próximo trimestre.",
    "Encaminhamento sugerido à equipe multidisciplinar.",
  ],
};

/** Detecta se a turma/ano informado corresponde à Educação Infantil. */
function isEducacaoInfantilSerie(s?: string | null): boolean {
  const t = (s || "").toLowerCase();
  if (!t) return false;
  return /(infantil|ber[cç][aá]rio|maternal|pr[eé](?![a-zà-ú])|jardim|\bg[1-5]\b|creche)/.test(t);
}

/** Na Educação Infantil não se dá nota: mostra o nível em palavras. */
function nivelEI(p: number): string {
  if (p >= 80) return "Consolidado";
  if (p >= 40) return "Em desenvolvimento";
  return "Ainda não";
}

// Objetivos do PEI exibidos na KPI/painel de status.
// Fonte de verdade: metasCurtoPrazo (formulário atual do PEI). Mantém
// compatibilidade com objetivos[] (campo legado). Sem isto, a KPI lê só o
// legado (sempre vazio) e nada a alimenta.
type PeiObjetivoView = { id: string; texto: string; status: string; prazo?: string; criterios?: string; origem: "meta" | "legado" };
function objetivosDoPei(peiObj: Record<string, unknown> | null | undefined): PeiObjetivoView[] {
  const pei = (peiObj || {}) as Record<string, unknown>;
  const metas = (Array.isArray(pei.metasCurtoPrazo) ? pei.metasCurtoPrazo : []) as Array<Record<string, unknown>>;
  const fromMetas: PeiObjetivoView[] = metas
    .filter((m) => String(m?.meta || "").trim())
    .map((m) => ({
      id: String(m.id),
      texto: String(m.meta || ""),
      status: String(m.status || "a_fazer"),
      criterios: String(m.indicador || ""),
      prazo: "curto",
      origem: "meta",
    }));
  const legado = (Array.isArray(pei.objetivos) ? pei.objetivos : []) as Array<Record<string, unknown>>;
  const fromLegado: PeiObjetivoView[] = legado
    .filter((o) => String(o?.texto || "").trim())
    .map((o) => ({
      id: String(o.id),
      texto: String(o.texto || ""),
      status: String(o.status || "a_fazer"),
      criterios: o.criterios ? String(o.criterios) : undefined,
      prazo: o.prazo ? String(o.prazo) : undefined,
      origem: "legado",
    }));
  return [...fromMetas, ...fromLegado];
}

export function Inclusao() {
  const user = useUser();
  const search = useSearch({ from: "/inclusao" }) as { tab?: TabKey; view?: ViewKey; aluno?: string };
  const navigate = useNavigate({ from: "/inclusao" });
  const {
    students: allStudents,
    create: createStudent,
    update: updateStudent,
    remove: removeStudent,
    loading: studentsLoading,
  } = useInclusaoStudents();
  const { isAtivo: municipalAtivo, curriculo: curriculoMunicipalDados } = useCurriculoMunicipal();
  const creditosGate = useCreditosGate();
  // Filtro PCD: a página de Inclusão só lista alunos PCD.
  // Considera PCD quando o campo `pcd` está preenchido e diferente de "nao",
  // OU quando há CID cadastrado (cadastro feito pela própria Inclusão).
  const students = useMemo(
    () =>
      allStudents.filter((s) => {
        // Exclui apenas quem foi explicitamente marcado como "não PCD".
        // Todos os demais registros em alunos_inclusao são PCD por definição —
        // a tabela é exclusiva para inclusão. Garante que alunos cadastrados
        // sem CID (ex.: diagnóstico informado só pelo nome) também apareçam.
        const pcdFlag = (s.pcd ?? "").toString().trim().toLowerCase();
        if (pcdFlag === "nao") return false;
        const hasCid = (s.cid ?? "").trim() !== "" && (s.cid ?? "").trim() !== "CID não informado";
        const hasCids = Array.isArray(s.cids) && s.cids.length > 0;
        const hasDiag = (s.diag ?? "").trim() !== "" && (s.diag ?? "").trim() !== "Não informado";
        const hasPcdFlag = pcdFlag !== "";
        return hasCid || hasCids || hasDiag || hasPcdFlag || true;
      }),
    [allStudents],
  );
  // Observação: o "espelho" dash_students no Dashboard NÃO é sincronizado
  // automaticamente para o banco — para evitar criar alunos sem ação
  // explícita do(a) professor(a). O cadastro em Inclusão é a fonte oficial.
  // A tela vem do endereço: ao recarregar a página na ficha de um aluno, a ficha
  // volta assim que os alunos chegam do banco (antes disso a lista vinha vazia).
  const [view, setView] = useState<ViewKey>(search.view || "list");
  const [selectedId, setSelectedId] = useState<string | null>(search.aluno || null);
  const [nsName, setNsName] = useState("");
  const [nsTurma, setNsTurma] = useState("");
  const [nsAnoEscolar, setNsAnoEscolar] = useState("");
  const [nsCids, setNsCids] = useState<string[]>([]);
  const [nsCidPick, setNsCidPick] = useState<string>("nao_informado");
  const [nsAeeDays, setNsAeeDays] = useState<string>("");
  const [nsMediadora, setNsMediadora] = useState<string>("");
  const [tab, setTab] = useState<TabKey>(search.tab || "hoje");
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [adaptOpen, setAdaptOpen] = useState(false);
  const [periodoOpen, setPeriodoOpen] = useState(false);
  const sofia = useSofia();
  const sofiaCtx = useSofiaContext();
  const [peiOpen, setPeiOpen] = useState(false);
  const [anamPrintOpen, setAnamPrintOpen] = useState(false);
  const [anamPrintMode, setAnamPrintMode] = useState<"completo" | "preenchido">("completo");
  const [sugOpenFor, setSugOpenFor] = useState<string | null>(null);
  const [newStudentOpen, setNewStudentOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);

  const abrirEditarAluno = (s: typeof allStudents[number]) => {
    setEditingStudentId(s.id);
    setNsName(s.name || "");
    setNsTurma(s.turma && s.turma !== "Sem turma" ? s.turma : "");
    setNsAnoEscolar(s.anoEscolar || "");
    // Reconstroi nsCids: prioriza o array dedicado `cids`; cai para
    // o parsing do texto legado "CID F84.0, F71" se vazio.
    let codes: string[] = Array.isArray(s.cids) ? s.cids.filter(Boolean) : [];
    if (codes.length === 0) {
      const cidStr = (s.cid || "").replace(/^CID\s*/i, "").trim();
      codes = cidStr && cidStr.toLowerCase() !== "não informado" && cidStr !== "—"
        ? cidStr.split(/[,;]/).map((c) => c.trim()).filter(Boolean)
        : [];
    }
    const matched = codes
      .map((code) => CID_OPTIONS.find((o) => o.cid === code)?.value)
      .filter((v): v is string => Boolean(v));
    setNsCids(matched);
    setNsCidPick("nao_informado");
    // Reconstroi AEE e mediadora a partir de "AEE 2x/sem · Mediadora: Maria"
    const aeeStr = s.aee || "";
    const days = aeeStr.match(/AEE\s*(\d)x\/sem/i)?.[1] || "";
    const med = aeeStr.match(/Mediadora:\s*(.+?)$/i)?.[1]?.trim() || "";
    setNsAeeDays(days);
    setNsMediadora(med);
    setNewStudentOpen(true);
  };

  // No cadastro novo: o aluno da turma (fora da Inclusão) que tem o nome e a
  // turma digitados. A janela avisa e o botão passa a trazê-lo para a Inclusão.
  const alunoDaTurma = useMemo(() => {
    if (!newStudentOpen) return null;
    const ja = quemJaExiste(allStudents, nomeProprio(nsName), nsTurma, editingStudentId);
    return ja.tipo === "na_turma" ? ja.aluno : null;
  }, [newStudentOpen, allStudents, nsName, nsTurma, editingStudentId]);
  // Na janela "Editar dados do aluno": as duas saídas (tirar da Inclusão ou
  // apagar). "confirmar" é a segunda pergunta antes de apagar de vez.
  const [saidaDoAluno, setSaidaDoAluno] = useState<null | "escolher" | "confirmar">(null);
  const alunoEmEdicao = allStudents.find((s) => s.id === editingStudentId) ?? null;
  const fecharModalAluno = () => {
    setNewStudentOpen(false);
    setEditingStudentId(null);
    setSaidaDoAluno(null);
    setNsName(""); setNsTurma(""); setNsAnoEscolar("");
    setNsCids([]); setNsCidPick("nao_informado");
    setNsAeeDays(""); setNsMediadora("");
  };

  // Foco automático no primeiro campo + Esc para fechar o modal de cadastrar aluno
  useEffect(() => {
    if (!newStudentOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") fecharModalAluno(); };
    window.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>('.inc-modal-overlay.open .inc-modal input:not([type="hidden"]), .inc-modal-overlay.open .inc-modal select, .inc-modal-overlay.open .inc-modal textarea');
      el?.focus();
    }, 60);
    return () => { window.removeEventListener("keydown", onKey); window.clearTimeout(t); };
  }, [newStudentOpen]);
  const [savingStudent, setSavingStudent] = useState(false);
  const [query, setQuery] = useState("");
  const [turmaFilter, setTurmaFilter] = useState<string[]>([]);
  const [diagFilter, setDiagFilter] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState<null | "turma" | "diag">(null);
  const [planYearFilter, setPlanYearFilter] = useState<string>("");
  type RegCat = "ped" | "com" | "sen" | "fam";
  type RegItem = { id: string; when: string; who: string; cat: RegCat; body: string };
  const [regByStudent, setRegByStudent] = usePersistentState<Record<string, RegItem[]>>("inc_reg", {});
  // Registros escritos aqui + anotações que a professora mandou pelo WhatsApp.
  // Só para leitura: quem grava continua sendo o setRegByStudent (inc_reg).
  const anotacoesCelular = useAnotacoesCelular();
  const regTodos = useMemo(() => {
    if (!anotacoesCelular.length) return regByStudent;
    const tudo: Record<string, RegItem[]> = { ...regByStudent };
    for (const st of allStudents) {
      const doCelular = comoRegistros(anotacoesDoAluno(anotacoesCelular, st.id, st.name));
      if (doCelular.length) tudo[st.id] = juntarRegistros(regByStudent[st.id] || [], doCelular);
    }
    return tudo;
  }, [regByStudent, anotacoesCelular, allStudents]);
  const [regFilter, setRegFilter] = useState<"todos" | RegCat>("todos");
  const [regModalOpen, setRegModalOpen] = useState(false);
  // Corrigir e excluir um registro já salvo. As anotações que vieram pelo
  // WhatsApp ficam guardadas em outro lugar: dá para excluir, mas a correção
  // do texto é só para o que foi escrito aqui.
  const [regEditando, setRegEditando] = useState<{ id: string; texto: string } | null>(null);
  const salvarCorrecaoDoRegistro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !regEditando || !regEditando.texto.trim()) return;
    const { id, texto } = regEditando;
    setRegByStudent((all) => corrigirRegistro(all, selectedId, id, texto));
    setRegEditando(null);
    toast.success("Registro corrigido");
  };
  const excluirRegistroDaFicha = async (r: RegItem) => {
    if (!selectedId) return;
    if (!confirm(`Excluir este registro?\n\n"${r.body}"`)) return;
    if (veioDoWhatsapp(r)) {
      if (!(await apagarAnotacaoDoWhatsapp(r.id))) {
        toast.error("Não consegui excluir o registro.", { description: "Confira a internet e tente de novo." });
        return;
      }
    } else {
      setRegByStudent((all) => excluirRegistro(all, selectedId, r.id));
    }
    setRegEditando((atual) => (atual?.id === r.id ? null : atual));
    toast.success("Registro excluído");
  };
  const [nrBodies, setNrBodies] = useState<Record<RegCat, string>>({ ped: "", com: "", sen: "", fam: "" });
  const REG_CAT_LABEL: Record<RegCat, string> = { ped: "Pedagógico", com: "Comportamental", sen: "Sensorial", fam: "Família" };
  const REG_QUICK: Record<RegCat, string[]> = {
    ped: [
      "Demonstrou progresso na atividade proposta.",
      "Necessitou de apoio individualizado.",
      "Concluiu a tarefa com adaptação visual.",
      "Apresentou dificuldade na compreensão da consigna.",
    ],
    com: [
      "Manteve postura colaborativa com os colegas.",
      "Apresentou episódio de desregulação emocional.",
      "Recusou-se a iniciar a atividade.",
      "Respondeu bem ao redirecionamento positivo.",
    ],
    sen: [
      "Reagiu a estímulos sonoros do ambiente.",
      "Buscou recurso sensorial (fone/abafador).",
      "Apresentou desconforto com texturas.",
      "Necessitou de pausa sensorial durante a aula.",
    ],
    fam: [
      "Família relatou boa rotina de sono na semana.",
      "Comunicado enviado sobre evolução pedagógica.",
      "Reunião agendada com responsáveis.",
      "Família solicitou orientações sobre rotina em casa.",
    ],
  };
  const toggleQuick = (cat: RegCat, s: string) => {
    setNrBodies((prev) => {
      const cur = prev[cat] || "";
      // split por ". " mantendo conteúdo livre digitado
      const parts = cur.split(/\.\s+/).map((p) => p.replace(/\.$/, "").trim()).filter(Boolean);
      const has = parts.includes(s.replace(/\.$/, "").trim());
      const next = has
        ? parts.filter((p) => p !== s.replace(/\.$/, "").trim())
        : [...parts, s.replace(/\.$/, "").trim()];
      return { ...prev, [cat]: next.length ? next.join(". ") + "." : "" };
    });
  };
  const handleSaveReg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentKey || studentKey === "_none") return;
    const cats = (["ped", "com", "sen", "fam"] as RegCat[]).filter((c) => (nrBodies[c] || "").trim());
    if (cats.length === 0) return;
    const now = new Date();
    const when = now.toLocaleDateString("pt-BR") + " · " + now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const items: RegItem[] = [];
    cats.forEach((c) => {
      // cada item marcado (e cada frase escrita) vira um registro próprio
      const partes = nrBodies[c].split(/\.\s+/).map((p) => p.replace(/\.$/, "").trim()).filter(Boolean);
      (partes.length > 0 ? partes : [nrBodies[c].trim()]).forEach((frase, i) => {
        items.push({ id: `r_${Date.now()}_${c}_${i}`, when, who: "Você", cat: c, body: frase });
      });
    });
    setRegByStudent((all) => ({ ...all, [studentKey]: [...items, ...(all[studentKey] || [])] }));
    setNrBodies({ ped: "", com: "", sen: "", fam: "" });
    setRegModalOpen(false);
  };
  const [anamOpen, setAnamOpen] = useState<Record<string, boolean>>({});
  const studentKey = selectedId || "_none";
  const selected = students.find((s) => s.id === selectedId) ?? null;
  // Mapa de uso: a lista de alunos ou, na ficha de um aluno, a aba aberta.
  useParteDaTela("inclusao", view === "detail" && selected ? tab : "lista");
  const studentRegs = regTodos[studentKey] || [];
  const selectedForAnam = students.find((s) => s.id === selectedId);
  // Tempo economizado neste aluno (escopo Inclusão): soma ações com o nome do
  // aluno no `motivo`. Esses minutos já fazem parte do contador global
  // "Tempo devolvido a você" do Painel.
  const { minutos: tempoAlunoMin } = useTempoEconomizado(
    selected?.name
      ? {
          acoes: ["anamnese_baixa", "anamnese_alta", "pei_aluno", "planejamento_inclusao", "registro", "relatorio_pcd"],
          motivoContains: selected.name,
        }
      : undefined,
  );
  const isEISelected =
    isEducacaoInfantilSerie(selectedForAnam?.anoEscolar) ||
    (!selectedForAnam?.anoEscolar && isEducacaoInfantilSerie(selectedForAnam?.turma));
  const buildBlankAnam = () => {
    const base = isEISelected ? ANAMNESE_EIXOS_EI : ANAMNESE_EIXOS;
    return base.map((e) => ({ l: e.l, items: e.items.map((i) => ({ ...i })), obs: "" }));
  };
  const [anamByStudent, setAnamByStudent] = usePersistentState<Record<string, ReturnType<typeof buildBlankAnam>>>("inc_anam", {});
  const anamData = anamByStudent[studentKey] || buildBlankAnam();
  // Observação geral da anamnese (texto livre por aluno) — usada pela Sofia ao montar pareceres/relatórios.
  const [anamObsGeralByStudent, setAnamObsGeralByStudent] = usePersistentState<Record<string, string>>("inc_anam_obs_geral", {});
  const anamObsGeral = anamObsGeralByStudent[studentKey] || "";
  const setAnamObsGeral = (txt: string) => {
    if (!studentKey || studentKey === "_none") return;
    setAnamObsGeralByStudent((all) => ({ ...all, [studentKey]: txt }));
  };
  // Atualiza o "Ano de referência pedagógico" do aluno selecionado.
  // Persistido na coluna `ano_referencia_pedagogico` (e replicado em `data`).
  const setAnoReferenciaPedagogico = async (value: string) => {
    if (!selected) return;
    const novo = value || undefined;
    try {
      await updateStudent(selected.id, { anoReferenciaPedagogico: novo });
      toast.success(
        novo
          ? `Ano de referência: ${novo}`
          : "Ano de referência removido",
      );
    } catch (e) {
      toast.error(
        "Não foi possível salvar o ano de referência. " +
        (e instanceof Error ? e.message : ""),
      );
    }
  };
  // PEI persistido pelo PEIFormModal — mesmo storage key
  const [peiByStudent, setPeiByStudent] = usePersistentState<Record<string, Record<string, unknown>>>("inc_pei", {});
  // PEIs que a Sofia escreveu e a professora salvou na página PEI / PDI. Contam
  // na ficha junto com o PEI preenchido aqui: aviso do topo, aba PEI, próximo
  // passo, quadro da lista, relatório, aula adaptada e conversa com a Sofia.
  const { data: peisDaSofia } = useQuery({
    queryKey: ["pei_pdi_salvos"],
    queryFn: listarPeisDaSofia,
    // Lida de novo a cada vez que a página abre: ao voltar da página PEI / PDI,
    // o PEI que acabou de ser salvo já aparece.
    staleTime: 0,
  });
  const peiDaSofiaPorAluno = useMemo(() => peiMaisNovoPorAluno(peisDaSofia ?? []), [peisDaSofia]);
  // O texto do PEI escrito com a Sofia do aluno aberto, para a aula adaptada.
  // (O relatório lê de novo na hora de gerar, para não sair sem ele.)
  const { data: peiSofiaDoAberto } = useQuery({
    queryKey: ["pei_pdi_do_aluno", selectedId],
    queryFn: () => lerPeiDaSofia(selectedId ?? ""),
    enabled: !!selectedId,
    staleTime: 0,
  });
  const peiResumoDoAberto = selectedId
    ? [
        resumoDoPeiParaSofia(peiByStudent[selectedId] as PEIData | undefined),
        peiSofiaDoAberto ? resumoPeiPdi(peiSofiaDoAberto) : "",
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  const [objetivosModalOpen, setObjetivosModalOpen] = useState(false);
  const [previewParecerOpen, setPreviewParecerOpen] = useState(false);
  const [editandoParecer, setEditandoParecer] = useState(false);
  const [parecerDraft, setParecerDraft] = useState<Parecer | null>(null);

  const startEditParecer = () => {
    if (!parecerAtual) return;
    setParecerDraft({ ...parecerAtual });
    setEditandoParecer(true);
  };
  const cancelEditParecer = () => {
    setParecerDraft(null);
    setEditandoParecer(false);
  };
  const saveEditParecer = () => {
    if (!selected || !parecerDraft) return;
    setParecerByStudent((all) => ({ ...all, [selected.id]: { ...parecerDraft } }));
    setEditandoParecer(false);
    setParecerDraft(null);
    toast.success("Parecer salvo.");
  };

  const exportarParecerWord = () => {
    if (!parecerAtual || !selected) return;
    const esc = (s: string) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
    const ul = (arr?: string[]) => arr && arr.length ? `<ul>${arr.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : "";
    const dataStr = new Date().toLocaleDateString("pt-BR");
    const textoFallback = parecerAtual.texto || [
      parecerAtual.resumo,
      parecerAtual.pedagogico,
      parecerAtual.comportamental,
      parecerAtual.sensorial,
      parecerAtual.familia,
      parecerAtual.comunicacao_familias,
    ].filter(Boolean).join("\n\n");
    const corpo = parecerAtual.formato === "texto" && textoFallback
      ? `<div>${esc(textoFallback).split(/\n+/).map((p) => `<p style="text-align:justify;margin:0 0 10pt;">${p}</p>`).join("")}</div>`
      : `
        ${parecerAtual.resumo ? `<p><b>Resumo:</b> ${esc(parecerAtual.resumo)}</p>` : ""}
        ${parecerAtual.pedagogico ? `<h3>Pedagógico</h3><p>${esc(parecerAtual.pedagogico)}</p>` : ""}
        ${parecerAtual.comportamental ? `<h3>Comportamental</h3><p>${esc(parecerAtual.comportamental)}</p>` : ""}
        ${parecerAtual.sensorial ? `<h3>Sensorial</h3><p>${esc(parecerAtual.sensorial)}</p>` : ""}
        ${parecerAtual.familia ? `<h3>Família</h3><p>${esc(parecerAtual.familia)}</p>` : ""}
        ${parecerAtual.avancos?.length ? `<h3>Avanços</h3>${ul(parecerAtual.avancos)}` : ""}
        ${parecerAtual.desafios?.length ? `<h3>Desafios</h3>${ul(parecerAtual.desafios)}` : ""}
        ${parecerAtual.encaminhamentos?.length ? `<h3>Encaminhamentos</h3>${ul(parecerAtual.encaminhamentos)}` : ""}
        ${parecerAtual.comunicacao_familias ? `<h3>Comunicação à família</h3><p>${esc(parecerAtual.comunicacao_familias)}</p>` : ""}
      `;
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"/><title>Parecer · ${esc(selected.name)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
  @page WordSection1 { size: A4; mso-page-orientation: portrait; margin: 2cm; mso-border-surround-header: 1pt solid #000; mso-border-surround-footer: 1pt solid #000; }
  div.WordSection1 { page: WordSection1; border:1px solid #000; padding:6mm; }
  body, p, li, td, h1, h2, h3, h4 { font-family: Arial, sans-serif !important; line-height:1.5 !important; }
  body { color:#14161F; font-size:12pt; }
  h1 { font-size:16pt; margin:0 0 6pt; border-bottom:2px solid #0B7A55; padding-bottom:4pt; page-break-after:avoid; }
  h3 { font-size:12pt; margin:12pt 0 4pt; color:#0B7A55; text-transform:uppercase; page-break-after:avoid; }
  .meta { font-size:11pt; color:#6B7691; margin-bottom:10pt; }
  ul, p, table { page-break-inside:avoid; }
  ul { margin:4pt 0 0 18pt; }
  .legal { margin-top:16pt; font-size:10pt; color:#6B7691; border-top:1px dashed #ccc; padding-top:6pt; }
  table.sig { width:100%; margin-top:24pt; }
  table.sig td { border-top:1px solid #333; padding-top:4pt; font-size:11pt; text-align:center; width:50%; }
</style></head>
<body><div class="WordSection1">
<h1>${esc(parecerAtual.titulo || "Parecer descritivo")}</h1>
<div class="meta">
  <b>Aluno(a):</b> ${esc(selected.name)} · ${esc(selected.anoEscolar || "")} · ${esc(selected.turma || "")}<br/>
  <b>Diagnóstico:</b> ${esc(selected.diag || "—")} ${selected.cid ? "· " + esc(selected.cid) : ""}<br/>
  <b>Período:</b> ${esc(parecerAtual.periodoLabel || "")} · <b>Gerado em:</b> ${esc(parecerAtual.geradoEm || "")}
</div>
${corpo}
<table class="sig"><tr><td>Professor(a) regente</td><td>Coordenação pedagógica</td></tr></table>
<div class="legal">${esc(fraseLegalInclusao(selected))}</div>
</div></body></html>`;
    const blob = new Blob(["\ufeff", html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = selected.name.replace(/[^\p{L}\p{N}_-]+/gu, "_");
    a.href = url;
    a.download = `Parecer_${safeName}_${(parecerAtual.periodoLabel || "").replace(/\s+/g, "_") || "Inclusao"}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    anotarSaida("word", "relatorio_de_inclusao");
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const setAnamData = (updater: (prev: ReturnType<typeof buildBlankAnam>) => ReturnType<typeof buildBlankAnam>) => {
    setAnamByStudent((all) => ({ ...all, [studentKey]: updater(all[studentKey] || buildBlankAnam()) }));
  };
  const eixoPct = (items: Array<{ s: AnamStatus }>) => {
    if (!items.length) return 0;
    const sum = items.reduce((a, i) => a + ANAM_STATUS_VALUE[i.s], 0);
    return Math.round(sum / items.length);
  };
  const eixoTone = (p: number, items: Array<{ s: AnamStatus }>): "ok" | "warn" | "muted" => {
    if (items.every((i) => i.s === "naoObservado")) return "muted";
    if (p >= 80) return "ok";
    if (p >= 40) return "warn";
    return "muted";
  };
  const setItemStatus = (eixoIdx: number, itemIdx: number, s: AnamStatus) => {
    setAnamData((prev) => prev.map((e, i) => i !== eixoIdx ? e : ({
      ...e, items: e.items.map((it, j) => j === itemIdx ? { ...it, s } : it)
    })));
  };
  const setEixoObs = (eixoIdx: number, obs: string) => {
    setAnamData((prev) => prev.map((e, i) => i !== eixoIdx ? e : ({ ...e, obs })));
  };
  const appendEixoSugestao = (eixoIdx: number, txt: string) => {
    setAnamData((prev) => prev.map((e, i) => {
      if (i !== eixoIdx) return e;
      const cur = (e.obs || "").trim();
      const next = cur ? cur + (cur.endsWith(".") ? " " : ". ") + txt : txt;
      return { ...e, obs: next };
    }));
  };
  const eixosPreenchidos = useMemo(
    () => anamData.filter((e) => e.items.some((i) => i.s !== "naoObservado") || (e.obs && e.obs.trim())).length,
    [anamData]
  );

  // Detecta se a Anamnese preenchida usa o conjunto de eixos da Educação Infantil
  // (independente do segmento atual do aluno — permite trocar o ano sem perder o
  // contexto rápido / habilidades já calculados).
  const anamUsesEI = useMemo(
    () => anamData.some((e) =>
      e.l === "O eu, o outro e o nós" ||
      e.l === "Autonomia e cuidados de si" ||
      e.l === "Emoção e autorregulação" ||
      e.l === "Escuta, fala, pensamento e imaginação"
    ),
    [anamData],
  );
  // Aluno da Educação Infantil (pelo ano/turma ou pelo modelo da anamnese):
  // nada de porcentagem nem "desempenho acadêmico".
  const mostrarComoEI = anamUsesEI || isEISelected;
  const [confirmarTrocaAnamEI, setConfirmarTrocaAnamEI] = useState(false);
  // Habilidades · evolução — recalcula automaticamente sempre que muda anamnese ou registros
  const skillsEvolucao = useMemo(() => {
    const POS = ["progresso", "avanço", "avancou", "avançou", "consegui", "conclu", "evolu", "melhor", "interagiu", "participou", "iniciou", "consolidou", "autônom", "autonom", "calmo", "regulou", "respondeu bem", "colabor"];
    const NEG = ["dificuldade", "recusou", "não conseguiu", "nao conseguiu", "agitad", "desregul", "não participou", "nao participou", "frustr", "chorou", "isolou", "regrediu", "abandonou"];
    const regs = regTodos[studentKey] || [];
    const calc = (label: string, eixoLabel: string, cats: string[]) => {
      const e = anamData.find((x) => x.l === eixoLabel);
      const observed = e ? e.items.some((i) => i.s !== "naoObservado") : false;
      const baseline = e && observed ? eixoPct(e.items) : 0;
      const relevantes = regs.filter((r) => cats.includes(r.cat));
      let pos = 0, neg = 0;
      for (const r of relevantes) {
        const t = (r.body || "").toLowerCase();
        const isNeg = NEG.some((k) => t.includes(k));
        const isPos = POS.some((k) => t.includes(k));
        if (isNeg && !isPos) neg++;
        else pos++; // todo registro relevante conta como evolução positiva por padrão
      }
      const delta = (pos - neg) * 3 + Math.min(relevantes.length, 5); // bônus por engajamento
      const p = Math.max(0, Math.min(100, baseline + delta));
      const c: "" | "warn" | "green" = !observed && relevantes.length === 0 ? "" : p >= 80 ? "green" : p >= 40 ? "" : "warn";
      const trend: "up" | "down" | "flat" = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
      return { l: label, p, c, observed, baseline, delta, trend, pos, neg, count: relevantes.length };
    };
    if (anamUsesEI) {
      return [
        calc("Atenção e permanência", "Memória e atenção", ["ped", "com"]),
        calc("Linguagem e expressão", "Escuta, fala, pensamento e imaginação", ["ped", "com"]),
        calc("Interação com pares", "O eu, o outro e o nós", ["com", "ped"]),
        calc("Autonomia nos cuidados de si", "Autonomia e cuidados de si", ["ped", "com"]),
        calc("Autorregulação emocional", "Emoção e autorregulação", ["com", "sen"]),
      ];
    }
    return [
      calc("Atenção sustentada", "Aspectos Pedagógicos", ["ped", "com"]),
      ...(isEISelected ? [] : [calc("Leitura / Escrita / Cálculo", "Desempenho Acadêmico", ["ped"])]),
      calc("Interação em dupla", "Interações Sociais", ["com", "ped"]),
      calc("Autonomia", "Autonomia", ["ped", "com"]),
      calc("Autorregulação", "Emoção", ["com", "sen"]),
    ];
  }, [anamData, regTodos, studentKey, anamUsesEI, isEISelected]);

  // Planos adaptados gerados pela Sofia, persistidos por aluno
  const [plansByStudent, setPlansByStudent] = usePersistentState<Record<string, PlanoInclusao[]>>("inc_plans", {});
  const studentPlansRaw = (selectedId && plansByStudent[selectedId]) || [];
  // Ordena por data (mais próxima → mais distante). Sem data vai para o fim.
  const studentPlans = [...studentPlansRaw].sort((a, b) => {
    if (!a.data && !b.data) return 0;
    if (!a.data) return 1;
    if (!b.data) return -1;
    return a.data.localeCompare(b.data);
  });
  const [viewPlanId, setViewPlanId] = useState<string | null>(null);
  // Seleção de aulas por aluno, persistida no storage
  const [agendarSelByStudent, setAgendarSelByStudent] = usePersistentState<Record<string, Record<string, boolean>>>("inc_plan_sel", {});
  const agendarSel = (selectedId && agendarSelByStudent[selectedId]) || {};
  const setAgendarSel = (updater: Record<string, boolean> | ((prev: Record<string, boolean>) => Record<string, boolean>)) => {
    if (!selectedId) return;
    setAgendarSelByStudent((all) => {
      const prev = all[selectedId] || {};
      const next = typeof updater === "function" ? (updater as (p: Record<string, boolean>) => Record<string, boolean>)(prev) : updater;
      return { ...all, [selectedId]: next };
    });
  };
  const [agendando, setAgendando] = useState(false);
  const [agendarPeriodOpen, setAgendarPeriodOpen] = useState(false);
  type PeriodoAg = "dia" | "semana" | "mes" | "bimestre" | "trimestre" | "semestre" | "intervalo";
  const [periodoAg, setPeriodoAg] = useState<PeriodoAg>("semana");
  const [intervaloIni, setIntervaloIni] = useState("");
  const [intervaloFim, setIntervaloFim] = useState("");
  const [planViewMode, setPlanViewMode] = useState<"completo" | "topicos">("completo");
  const viewingPlan = studentPlans.find((p) => p.id === viewPlanId) || null;
  const selecionadosCount = Object.values(agendarSel).filter(Boolean).length;
  const todosSelecionados = studentPlans.length > 0 && studentPlans.every((p) => agendarSel[p.id]);
  const toggleSelTodos = () => {
    if (todosSelecionados) {
      setAgendarSel({});
    } else {
      const next: Record<string, boolean> = {};
      for (const p of studentPlans) next[p.id] = true;
      setAgendarSel(next);
    }
  };

  const updatePlan = (planId: string, patch: Partial<PlanoInclusao>) => {
    if (!selectedId) return;
    setPlansByStudent((all) => ({
      ...all,
      [selectedId]: (all[selectedId] || []).map((p) => (p.id === planId ? { ...p, ...patch } : p)),
    }));
  };

  const nextWeekday = (from: Date): Date => {
    const d = new Date(from);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return d;
  };

  // Janela total de dias para cada período (a partir de hoje)
  const PERIODO_DIAS: Record<PeriodoAg, number> = {
    dia: 1, semana: 7, mes: 30, bimestre: 60, trimestre: 90, semestre: 180, intervalo: 0,
  };
  const PERIODO_LABEL: Record<PeriodoAg, string> = {
    dia: "no mesmo dia", semana: "ao longo da semana", mes: "ao longo do mês",
    bimestre: "ao longo do bimestre", trimestre: "ao longo do trimestre", semestre: "ao longo do semestre",
    intervalo: "no período escolhido",
  };

  // Gera N datas distribuídas em dias úteis dentro da janela do período.
  const gerarDatasDistribuidas = (n: number, periodo: PeriodoAg): string[] => {
    const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (periodo === "intervalo") {
      if (!intervaloIni || !intervaloFim) return [];
      const ini = new Date(intervaloIni + "T00:00:00");
      const fim = new Date(intervaloFim + "T00:00:00");
      if (isNaN(ini.getTime()) || isNaN(fim.getTime()) || fim < ini) return [];
      const uteisInt: Date[] = [];
      const cur = new Date(ini);
      while (cur <= fim) {
        if (cur.getDay() !== 0 && cur.getDay() !== 6) uteisInt.push(new Date(cur));
        cur.setDate(cur.getDate() + 1);
      }
      if (uteisInt.length === 0) return [];
      const res: string[] = [];
      if (n <= uteisInt.length) {
        const step = uteisInt.length / n;
        for (let i = 0; i < n; i++) res.push(toIso(uteisInt[Math.min(uteisInt.length - 1, Math.floor(i * step))]));
      } else {
        for (let i = 0; i < n; i++) res.push(toIso(uteisInt[i % uteisInt.length]));
      }
      return res;
    }
    const start = nextWeekday(new Date());
    if (periodo === "dia") {
      const iso = brDateKey(start);
      return Array(n).fill(iso);
    }
    const totalDias = PERIODO_DIAS[periodo];
    // Lista de dias úteis dentro da janela
    const uteis: Date[] = [];
    for (let i = 0; i < totalDias; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      if (d.getDay() !== 0 && d.getDay() !== 6) uteis.push(d);
    }
    if (uteis.length === 0) return [];
    const resultado: string[] = [];
    if (n <= uteis.length) {
      // espaça uniformemente
      const step = uteis.length / n;
      for (let i = 0; i < n; i++) {
        const idx = Math.min(uteis.length - 1, Math.floor(i * step));
        resultado.push(brDateKey(uteis[idx]));
      }
    } else {
      // mais planos do que dias — ciclo
      for (let i = 0; i < n; i++) resultado.push(brDateKey(uteis[i % uteis.length]));
    }
    return resultado;
  };

  const abrirAgendarPeriodo = () => {
    if (!selectedId) return;
    const ids = Object.keys(agendarSel).filter((k) => agendarSel[k]);
    if (ids.length === 0) {
      toast.error("Selecione ao menos uma atividade para agendar.");
      return;
    }
    setAgendarPeriodOpen(true);
  };

  const imprimirSelecionados = () => {
    if (!selected) return;
    const ids = Object.keys(agendarSel).filter((k) => agendarSel[k]);
    const escolhidos = studentPlans.filter((p) => ids.includes(p.id));
    if (escolhidos.length === 0) {
      toast.error("Selecione ao menos uma atividade para imprimir.");
      return;
    }
    const esc = (s: string) =>
      String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));
    const fmtData = (d: string) => (d ? d.split("-").reverse().join("/") : "—");
    const dataStr = new Date().toLocaleDateString("pt-BR");
    const blocos = escolhidos.map((p) => {
      const metaLinha = `<p style="color:#444;font-size:11px;margin:0 0 6px;">${esc(fmtData(p.data))} · ${esc(p.disciplina || "")}${p.duracao ? " · " + esc(p.duracao) : ""}</p>`;
      if (planViewMode === "topicos") {
        return `<section>
  <h2>${esc(p.titulo || "")}</h2>
  ${metaLinha}
  ${p.tema ? `<p><b>Conteúdo:</b> ${esc(p.tema)}</p>` : ""}
</section>`;
      }
      return `<section>
  <h2>${esc(p.titulo || "")}</h2>
  ${metaLinha}
  ${p.tema ? `<p><b>Conteúdo:</b> ${esc(p.tema)}</p>` : ""}
  ${p.objetivo ? `<p><b>Objetivo:</b> ${esc(p.objetivo)}</p>` : ""}
  ${p.abertura ? `<p><b>Abertura:</b> ${esc(p.abertura)}</p>` : ""}
  ${p.desenvolvimento ? `<p><b>Desenvolvimento:</b> ${esc(p.desenvolvimento)}</p>` : ""}
  ${p.fechamento ? `<p><b>Fechamento:</b> ${esc(p.fechamento)}</p>` : ""}
  ${p.materiais?.length ? `<p><b>Materiais:</b> ${p.materiais.map(esc).join(", ")}</p>` : ""}
  ${p.metodologia ? `<p><b>Metodologia:</b> ${esc(p.metodologia)}</p>` : ""}
  ${p.avaliacao ? `<p><b>Avaliação:</b> ${esc(p.avaliacao)}</p>` : ""}
  ${p.habilidades?.length ? `<p><b>BNCC:</b> ${p.habilidades.map((h) => esc(h.codigo) + " — " + esc(h.descricao)).join("; ")}</p>` : ""}
  ${p.adaptacoes?.length ? `<p><b>Adaptações:</b> ${p.adaptacoes.map((a) => esc(a.categoria) + ": " + esc(a.texto)).join("; ")}</p>` : ""}
  ${p.observacoes ? `<p><b>Observações:</b> ${esc(p.observacoes)}</p>` : ""}
</section>`;
    }).join("\n");
    const identFields: Array<{ label: string; value: string }> = [];
    identFields.push({ label: "Estudante", value: selected.name });
    if (selected.turma) identFields.push({ label: "Turma", value: selected.turma });
    if (selected.anoEscolar) identFields.push({ label: "Ano/Série", value: selected.anoEscolar });
    if (user.name) identFields.push({ label: "Professor(a)", value: user.name });
    identFields.push({ label: "Atividades", value: `${escolhidos.length} (modo ${planViewMode === "topicos" ? "tópicos" : "completo"})` });
    const ident = `<div class="grid-2">${identFields.map((f) => `<div class="field-box"><div class="field-label">${esc(f.label)}</div><div class="field-value">${esc(f.value)}</div></div>`).join("")}</div>`;
    const inner = `<article class="report">
<h1>Atividades · ${esc(selected.name)}</h1>
${ident}
${blocos}
<div class="foot">Documento gerado em ${esc(dataStr)} · Sofia · Atividades</div>
</article>`;
    const html = wrapStandardPrintHtml(`Atividades · ${esc(selected.name)}`, inner, {
      extraCss: `.report{page-break-after:always;}.report:last-of-type{page-break-after:auto;}`,
      professorNome: user.name,
      docType: "plano-adaptado",
    });
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    document.body.appendChild(iframe);
    iframe.contentDocument!.open();
    iframe.contentDocument!.write(html);
    iframe.contentDocument!.close();
    anotarSaida("impressao", "plano_adaptado");
    iframe.onload = () => {
      try { iframe.contentWindow!.focus(); iframe.contentWindow!.print(); } catch { /* ignore */ }
      setTimeout(() => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); }, 1000);
    };
  };

  const agendarPlanos = async () => {
    if (!selectedId || !selected) return;
    const ids = Object.keys(agendarSel).filter((k) => agendarSel[k]);
    const escolhidos = studentPlans.filter((p) => ids.includes(p.id));
    if (escolhidos.length === 0) {
      toast.error("Selecione ao menos uma atividade para agendar.");
      return;
    }
    if (periodoAg === "intervalo" && (!intervaloIni || !intervaloFim || new Date(intervaloFim) < new Date(intervaloIni))) {
      toast.error("Defina as datas de início e fim (o fim não pode ser antes do início).");
      return;
    }
    setAgendando(true);
    try {
      const datas = gerarDatasDistribuidas(escolhidos.length, periodoAg);
      let okCount = 0;
      for (let i = 0; i < escolhidos.length; i++) {
        const p = escolhidos[i];
        const dataEvento = datas[i] || datas[datas.length - 1];
        updatePlan(p.id, { data: dataEvento });
        await createAgendaEvent({
          title: `${p.titulo} · ${selected.name.split(" ")[0]}`,
          date: dataEvento,
          type: "aula",
          notes: `Plano adaptado · ${p.disciplina}${p.tema ? " · " + p.tema : ""}\nObjetivo: ${p.objetivo || "—"}`,
        });
        okCount++;
      }
      toast.success(`Sofia agendou ${okCount} atividade(s) ${PERIODO_LABEL[periodoAg]}.`);
      setAgendarSel({});
      setAgendarPeriodOpen(false);
    } catch (e) {
      console.error(e);
      toast.error("Erro ao agendar", { description: e instanceof Error ? e.message : "" });
    } finally {
      setAgendando(false);
    }
  };
  const anamneseResumo = useMemo(() => {
    if (!selectedId) return "";
    const data = anamByStudent[selectedId];
    const obsGeral = (anamObsGeralByStudent[selectedId] || "").trim();
    if (!data && !obsGeral) return "";
    const eixosTxt = (data || [])
      .map((e) => {
        const itens = e.items
          .filter((i) => i.s !== "naoObservado")
          .map((i) => `${i.d} (${ANAM_STATUS_LABEL[i.s]})`)
          .join("; ");
        const obs = (e.obs || "").trim();
        if (!itens && !obs) return "";
        return `• ${e.l}: ${itens}${obs ? ` — Obs.: ${obs}` : ""}`;
      })
      .filter(Boolean)
      .join("\n");
    const partes: string[] = [];
    if (eixosTxt) partes.push(eixosTxt);
    if (obsGeral) partes.push(`Observações gerais do(a) professor(a):\n${obsGeral}`);
    return partes.join("\n\n");
  }, [selectedId, anamByStudent, anamObsGeralByStudent]);

  // Parecer descritivo gerado pela Sofia (por aluno)
  type Parecer = {
    titulo?: string; resumo?: string;
    pedagogico?: string; comportamental?: string; sensorial?: string; familia?: string;
    avancos?: string[]; desafios?: string[]; encaminhamentos?: string[];
    comunicacao_familias?: string;
    texto?: string;
    periodoLabel?: string;
    formato?: "topicos" | "texto";
    geradoEm?: string;
    peiReferenciaId?: string;
    peiAtualizadoEm?: string;
    peiConsiderado?: boolean;
  };
  const [parecerByStudent, setParecerByStudent] = usePersistentState<Record<string, Parecer>>("inc_parecer", {});
  const [anamHistByStudent, setAnamHistByStudent] = usePersistentState<Record<string, { resumo: string; data: string }[]>>("inc_anam_hist_v1", {});
  const [m6EntriesGlobal] = usePersistentState<Array<{ id: string; emoji?: string; title?: string; text?: string; tags?: string[]; date?: string; turma?: string; atividadeTitulo?: string }>>("plan_m6_entries", []);
  const [gerandoParecer, setGerandoParecer] = useState(false);
  const parecerAtual = (selectedId && parecerByStudent[selectedId]) || null;

  // Período / formato do relatório IA
  type RelTipo = "bimestre" | "trimestre" | "semestre" | "anual";
  const [relTipo, setRelTipo] = useState<RelTipo>("bimestre");
  // Default: período atual (bimestre vigente) baseado no mês corrente,
  // para que registros recém-criados caiam no intervalo automaticamente.
  const [relNumero, setRelNumero] = useState<number>(() => {
    const m = new Date().getMonth(); // 0-based
    return Math.min(4, Math.floor(m / 3) + 1);
  });
  const [relAno, setRelAno] = useState<number>(new Date().getFullYear());
  const [relFormato, setRelFormato] = useState<"" | "topicos" | "texto">("");

  const relMaxNumero = relTipo === "bimestre" ? 4 : relTipo === "trimestre" ? 3 : relTipo === "semestre" ? 2 : 1;
  // Garante que o número não ultrapassa o máximo do tipo
  useEffect(() => { if (relNumero > relMaxNumero) setRelNumero(1); }, [relTipo, relMaxNumero, relNumero]);

  const relIntervalo = useMemo((): { inicio: Date; fim: Date; label: string } => {
    const ano = relAno;
    if (relTipo === "anual") {
      return { inicio: new Date(ano, 0, 1), fim: new Date(ano, 11, 31, 23, 59, 59), label: `Ano letivo ${ano}` };
    }
    const span = relTipo === "bimestre" ? 3 : relTipo === "trimestre" ? 4 : 6;
    const startMonth = (relNumero - 1) * span;
    const endMonth = Math.min(startMonth + span - 1, 11);
    const tipoLbl = relTipo === "bimestre" ? "Bimestre" : relTipo === "trimestre" ? "Trimestre" : "Semestre";
    return {
      inicio: new Date(ano, startMonth, 1),
      fim: new Date(ano, endMonth + 1, 0, 23, 59, 59),
      label: `${relNumero}º ${tipoLbl} · ${ano}`,
    };
  }, [relTipo, relNumero, relAno]);

  // Parse "DD/MM/YYYY · HH:MM" do registro
  const parseRegDate = (when: string): Date | null => {
    const m = (when || "").match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (!m) return null;
    return new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]));
  };
  const regsDoPeriodo = useMemo(() => {
    if (!selectedId) return [] as RegItem[];
    const all = regTodos[selectedId] || [];
    return all.filter((r) => {
      const d = parseRegDate(r.when);
      return d ? d >= relIntervalo.inicio && d <= relIntervalo.fim : false;
    });
  }, [selectedId, regTodos, relIntervalo]);

  const handleGerarParecer = async () => {
    if (!selected) return;
    if (relFormato !== "topicos" && relFormato !== "texto") {
      toast.error("Selecione o formato (texto corrido ou estruturado) antes de gerar.");
      return;
    }
    const okGate = await creditosGate.checar({
      custo: CUSTOS.relatorio_inclusao,
      acao: descricaoDoc("Relatório de inclusão", selected.name),
    });
    if (!okGate) return;
    setGerandoParecer(true);
    try {
      // Usa registros do período; se vazio, faz fallback para TODOS os
      // registros do aluno para garantir que a Sofia tenha contexto real
      // mesmo quando o período padrão não cobre as datas dos registros.
      const todosRegs = regTodos[selected.id] || [];
      const usarTodos = regsDoPeriodo.length === 0 && todosRegs.length > 0;
      const fonteRegs = usarTodos ? todosRegs : regsDoPeriodo;
      const regs = fonteRegs.map((r) => ({
        when: r.when, cat: r.cat, body: r.body,
      }));
      const intervaloLabel = usarTodos
        ? `${relIntervalo.inicio.toLocaleDateString("pt-BR")} a ${relIntervalo.fim.toLocaleDateString("pt-BR")} (sem registros no período — considerando todos os registros disponíveis do aluno)`
        : `${relIntervalo.inicio.toLocaleDateString("pt-BR")} a ${relIntervalo.fim.toLocaleDateString("pt-BR")}`;
      // O PEI escrito com a Sofia (página PEI / PDI) é lido na hora, para valer o
      // mais novo. Se não der para ler, o relatório não sai sem ele.
      let peiSofia: Awaited<ReturnType<typeof lerPeiDaSofia>>;
      try {
        peiSofia = await lerPeiDaSofia(selected.id);
      } catch {
        toast.error("Não consegui ler o PEI escrito com a Sofia.", {
          description: "Confira a internet e tente de novo.",
        });
        return;
      }
      // Resumo do PEI real do aluno (não dos planos de aula)
      const pei = (peiByStudent[selected.id] || {}) as Partial<PEIData>;
      // Apenas campos preenchidos pelo educador são enviados — campos vazios nunca vão ao prompt da Sofia.
      // Um PEI só com os dados do cadastro (diagnóstico, CID, série) não conta como PEI.
      const peiResumo = [resumoDoPeiParaSofia(pei), peiSofia ? resumoPeiPdi(peiSofia) : ""]
        .filter(Boolean)
        .join("\n");
      const peiSalvoEm =
        typeof pei.atualizadoEm === "string" && pei.atualizadoEm
          ? pei.atualizadoEm
          : (peiSofia?.gerado_em ?? "");
      const peiAtualizadoEm = peiSalvoEm ? new Date(peiSalvoEm).toLocaleString("pt-BR") : "";
      const temPei = Boolean(peiResumo);
      const peiReferenciaId = temPei ? `${selected.id}::${peiSalvoEm || "sem-data"}` : "";
      const m6DoAluno = (m6EntriesGlobal || [])
  .filter((e) => {
    const alunoIds = (e as unknown as { alunoIds?: unknown }).alunoIds;
    if (Array.isArray(alunoIds)) {
      return (alunoIds as string[]).includes(selected.id);
    }
    // fallback para entradas antigas que ainda não têm alunoIds
    const nomeAluno = selected.name.toLowerCase().trim();
    const primeiroNome = nomeAluno.split(" ")[0];
    const txt = `${e.title || ""} ${e.text || ""} ${e.atividadeTitulo || ""}`.toLowerCase();
    return txt.includes(primeiroNome) || txt.includes(nomeAluno);
  })
        .slice(0, 20)
        .map((e) => ({ when: e.date || "—", cat: "diario", body: `${e.emoji || ""} ${e.title || ""}${e.text ? ` — ${e.text}` : ""}${e.tags?.length ? ` [${e.tags.join(", ")}]` : ""}` }));
      const anamSnaps = anamHistByStudent[selected.id] ?? [];
      const anamAnteriorResumo = anamSnaps.length > 0
        ? `Registro anterior (${anamSnaps[anamSnaps.length - 1].data}):\n${anamSnaps[anamSnaps.length - 1].resumo}`
        : "";
      // Só segue com parecer de verdade (N1/N8): sem conteúdo, nada é gravado,
      // o parecer anterior fica e não há cobrança.
      const data = await invocarIA<{ parecer?: Parecer }>("gerar-parecer-inclusao", {
        validar: (d) =>
          !!d?.parecer &&
          (temTexto(d.parecer.texto) || temTexto(d.parecer.resumo) || temTexto(d.parecer.pedagogico)),
        body: {
          descricaoCobranca: descricaoDoc("Relatório de inclusão", selected?.name),
          aluno: selected.name,
          diagnostico: selected.diag || "",
          periodo: relIntervalo.label,
          intervalo: intervaloLabel,
          formato: relFormato,
          anamneseResumo,
          anamAnteriorResumo,
          registros: [...regs, ...m6DoAluno],
          peiResumo,
          peiAtualizadoEm,
          anoEscolar: selected.anoEscolar || "",
          anoReferenciaPedagogico: selected.anoReferenciaPedagogico || "",
          anoReferenciaInstrucao: buildAnoReferenciaPromptBlock(
            selected.anoEscolar,
            selected.anoReferenciaPedagogico,
          ),
        },
      });
      const parecer: Parecer = {
        ...(data.parecer as Parecer),
        periodoLabel: relIntervalo.label,
        formato: relFormato,
        geradoEm: new Date().toLocaleString("pt-BR"),
        peiConsiderado: temPei,
        peiReferenciaId,
        peiAtualizadoEm,
      };
      setParecerByStudent((all) => ({ ...all, [selected.id]: parecer }));
      const partesToast: string[] = ["Parecer gerado"];
      partesToast.push(temPei ? "PEI considerado" : "sem PEI cadastrado");
      partesToast.push(`${regs.length} registro${regs.length === 1 ? "" : "s"}${usarTodos ? " (todos disponíveis)" : ""}`);
      if (anamneseResumo) partesToast.push("anamnese considerada");
      toast.success(partesToast.join(" · "));
      void import("@/lib/admin/track").then(({ trackEvent }) =>
        trackEvent("parecer_inclusao_gerado", {
          formato: relFormato,
          tem_pei: temPei,
          num_registros: regs.length,
        })
      );
      void acumularTempo("relatorio_pcd", `Relatório PCD — ${selected?.name ?? ""}`);
    } catch (e) {
      toast.error("Não consegui gerar o parecer.", { description: mensagemAmigavel(e) });
    } finally {
      setGerandoParecer(false);
    }
  };

  const imprimirParecer = () => {
    if (!parecerAtual || !selected) return;
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    document.body.appendChild(iframe);
    const esc = (s: string) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
    const ul = (arr?: string[]) => arr && arr.length ? `<ul>${arr.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : "";
    const textoFallback = parecerAtual.texto || [
      parecerAtual.resumo,
      parecerAtual.pedagogico,
      parecerAtual.comportamental,
      parecerAtual.sensorial,
      parecerAtual.familia,
      parecerAtual.comunicacao_familias,
    ].filter(Boolean).join("\n\n");
    const corpoInterno = parecerAtual.formato === "texto" && textoFallback
      ? `<div>${esc(textoFallback).split(/\n+/).map((p) => `<p>${p}</p>`).join("")}</div>`
      : `
        ${parecerAtual.resumo ? `<p><b>Resumo:</b> ${esc(parecerAtual.resumo)}</p>` : ""}
        ${parecerAtual.pedagogico ? `<h3>Pedagógico</h3><p>${esc(parecerAtual.pedagogico)}</p>` : ""}
        ${parecerAtual.comportamental ? `<h3>Comportamental</h3><p>${esc(parecerAtual.comportamental)}</p>` : ""}
        ${parecerAtual.sensorial ? `<h3>Sensorial</h3><p>${esc(parecerAtual.sensorial)}</p>` : ""}
        ${parecerAtual.familia ? `<h3>Família</h3><p>${esc(parecerAtual.familia)}</p>` : ""}
        ${parecerAtual.avancos?.length ? `<h3>Avanços</h3>${ul(parecerAtual.avancos)}` : ""}
        ${parecerAtual.desafios?.length ? `<h3>Desafios</h3>${ul(parecerAtual.desafios)}` : ""}
        ${parecerAtual.encaminhamentos?.length ? `<h3>Encaminhamentos</h3>${ul(parecerAtual.encaminhamentos)}` : ""}
        ${parecerAtual.comunicacao_familias ? `<h3>Comunicação à família</h3><p>${esc(parecerAtual.comunicacao_familias)}</p>` : ""}
      `;
    // Identificação no padrão dos relatórios (.grid-2 / .field-box).
    const identFields: Array<{ label: string; value: string }> = [];
    identFields.push({ label: "Estudante", value: selected.name });
    if (selected.turma) identFields.push({ label: "Turma", value: selected.turma });
    if (selected.anoEscolar) identFields.push({ label: "Ano/Série", value: selected.anoEscolar });
    const diagTxt = [selected.diag, selected.cid].filter((x) => x && !/não informado/i.test(x)).join(" · ");
    if (diagTxt) identFields.push({ label: "Diagnóstico/CID", value: diagTxt });
    if (parecerAtual.periodoLabel) identFields.push({ label: "Período avaliado", value: parecerAtual.periodoLabel });
    if (user.name) identFields.push({ label: "Professor(a)", value: user.name });
    const ident = identFields.length
      ? `<div class="grid-2">${identFields.map((f) => `<div class="field-box"><div class="field-label">${esc(f.label)}</div><div class="field-value">${esc(f.value)}</div></div>`).join("")}</div>`
      : "";
    const dataStr = new Date().toLocaleDateString("pt-BR");
    const inner = `<article class="report">
<h1>${esc(parecerAtual.titulo || "Parecer descritivo")}</h1>
${ident}
<section>
  <h2>Parecer descritivo</h2>
  ${corpoInterno}
  <div style="margin-top:14px;border:1px solid #555;border-radius:6px;padding:7px 10px;font-size:10px;color:#333;line-height:1.4;">${esc(fraseLegalInclusao(selected))}</div>
</section>
<div class="sig">
  <div>Professor(a) responsável<br/>${esc(user.name || "")}</div>
  <div>Coordenação pedagógica</div>
  <div>Família / Responsável</div>
</div>
<div class="foot">Documento gerado em ${esc(dataStr)} · Sofia · Parecer descritivo</div>
</article>`;
    iframe.contentDocument!.open();
    iframe.contentDocument!.write(wrapStandardPrintHtml(`Parecer · ${esc(selected.name)}`, inner, {
      extraCss: `.report{page-break-after:always;}.report:last-of-type{page-break-after:auto;}.sig{page-break-inside:avoid;break-inside:avoid;}`,
      professorNome: user.name,
      docType: "parecer",
    }));
    iframe.contentDocument!.close();
    anotarSaida("impressao", "relatorio_de_inclusao");
    iframe.onload = () => {
      try { iframe.contentWindow!.focus(); iframe.contentWindow!.print(); } catch { /* ignore */ }
      setTimeout(() => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); }, 1000);
    };
  };

  const goView = (v: ViewKey) => {
    const safe: ViewKey = v === "detail" && students.length === 0 ? "list" : v;
    setView(safe);
    navigate({ search: (prev: Record<string, unknown>) => ({ ...prev, view: v }) as never, replace: true });
  };
  // O endereço pede a ficha de um aluno que não existe (ou que saiu da Inclusão):
  // depois que os alunos chegam, fica na lista.
  useEffect(() => {
    if (view !== "detail" || selected || studentsLoading) return;
    setView("list");
    navigate({ search: (prev: Record<string, unknown>) => ({ ...prev, view: "list" }) as never, replace: true });
  }, [view, selected, studentsLoading, navigate]);
  const openStudent = useCallback((id: string) => {
    setSelectedId(id);
    setView("detail");
    navigate({ search: (prev: Record<string, unknown>) => ({ ...prev, view: "detail", aluno: id }) as never, replace: true });
  }, [navigate]);
   // Injeta o aluno selecionado no contexto da Sofia para que ela responda
  // de forma contextualizada quando a professora fizer perguntas no chat.
  // setAlunoAtual é estável (setter de useState), então pode ser dependência
  // do efeito sem causar re-execução em loop a cada recálculo do contexto.
  const { setAlunoAtual } = sofiaCtx;
  useEffect(() => {
    if (!selected) {
      setAlunoAtual(null);
      return;
    }
    const anamData = anamByStudent[selected.id] || [];
    const eixosPreenchidos = anamData.filter(
      (e: { items: Array<{ s: string }>; obs: string }) =>
        e.items.some((i) => i.s !== "naoObservado") || (e.obs && e.obs.trim())
    ).length;
    // Mesma conta do topo da ficha: as partes do PEI que a professora escreveu.
    const peiDele = peiByStudent[selected.id] as PEIData | undefined;
    const peiStatus = situacaoDoPei(
      peiTemConteudo(peiDele) ? peiPartesPreenchidas(peiDele) : 0,
      PEI_TOTAL_PARTES,
      peiDaSofiaPorAluno.has(selected.id),
    );
    const totalRegs = (regTodos[selected.id] || []).length;
    setAlunoAtual({
      id: selected.id,
      nome: selected.name,
      primeiro_nome: selected.name.split(" ")[0],
      ano_escolar: selected.anoEscolar || "",
      turma: selected.turma || "",
      cid: selected.cid || null,
      condicao_label: selected.diag || null,
      mediadora: null,
      anamnese_eixos_preenchidos: eixosPreenchidos,
      anamnese_eixos_total: anamData.length || 14,
      pei_status: peiStatus,
      adaptacoes_registradas: totalRegs,
    });
  }, [selected, anamByStudent, peiByStudent, peiDaSofiaPorAluno, regTodos, setAlunoAtual]);

  /**
   * Garante que TODOS os CIDs do(a) aluno(a) selecionado(a) sejam enviados
   * para a Sofia em qualquer interação, evitando que ela considere apenas
   * o primeiro diagnóstico (ou ignore comorbidades).
   */
  const openSofiaForSelected = useCallback(
    (opts: { prompt: string; context?: string }) => {
      if (!selected) {
        sofia.openSofia(opts);
        return;
      }
      const cidBlock = buildCidsPromptBlock(selected.cids, selected.cid);
      const baseCtx = opts.context ?? "";
      const ctx = cidBlock
        ? (baseCtx ? `${baseCtx}\n\n${cidBlock}` : cidBlock)
        : baseCtx || undefined;
      sofia.openSofia({ prompt: opts.prompt, context: ctx });
    },
    [selected, sofia],
  );

  // ---- Sugestões proativas da Sofia (Tray) ----
  // Dispara apenas uma vez por aluno por sessão para não virar ruído.
  const proactiveSeen = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (view !== "detail" || !selected) return;
    const key = `aluno:${selected.id}`;
    if (proactiveSeen.current.has(key)) return;
    proactiveSeen.current.add(key);
    const eixosDele = anamByStudent[selected.id] || [];
    const peiDele = peiByStudent[selected.id] as PEIData | undefined;
    const { message, actionLabel, actionPrompt } = sugestaoDaSofiaParaOAluno({
      nome: selected.name,
      diag: selected.diag,
      cid: selected.cid,
      proxima: sofiaCtx.dataState.proxima_aula,
      eixosFeitos: contarEixosPreenchidos(eixosDele),
      eixosTotal: eixosDele.length,
      peiPartes: peiTemConteudo(peiDele) ? peiPartesPreenchidas(peiDele) : 0,
      peiTotal: PEI_TOTAL_PARTES,
    });
    const t = setTimeout(() => {
      sofia.pushProactive({
        message,
        action: { label: actionLabel, prompt: actionPrompt },
      });
    }, 800);
    return () => clearTimeout(t);
  }, [view, selected, sofia, sofiaCtx, anamByStudent, peiByStudent]);

  useEffect(() => {
    if (view !== "list") return;
    const key = "list:inclusao";
    if (proactiveSeen.current.has(key)) return;
    proactiveSeen.current.add(key);
    const t = setTimeout(() => {
      sofia.pushProactive({
        message: "Bem-vindo(a) à Inclusão. Quer que eu te mostre quem precisa de atenção esta semana?",
        action: {
          label: "Ver prioridades da semana",
          prompt: "Quais alunos da Inclusão precisam de atenção esta semana? Liste em ordem de urgência.",
        },
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [view, sofia]);

  const setActiveTab = (t: TabKey) => {
    setTab(t);
    navigate({ search: (prev: Record<string, unknown>) => ({ ...prev, tab: t }) as never, replace: true });
  };

  const { turmas: turmasCadastradas } = useTurmas();
  const turmasUnicas = Array.from(
    new Set([
      ...turmasCadastradas.map((t) => t.name).filter(Boolean),
      ...students.map((s) => s.turma).filter(Boolean),
    ])
  ).sort();
  const diagsUnicos = Array.from(new Set(students.map((s) => s.diag).filter(Boolean))).sort();
  // Resumo de todos os alunos PCD, mostrado no topo da lista.
  const resumoTurma = useMemo(() => {
    let anamCompletas = 0;
    let anamIniciadas = 0;
    let peiAtivos = 0;
    let peiCompletos = 0;
    let registros = 0;
    let objTotal = 0;
    let objAtingidos = 0;
    for (const st of students) {
      const m = /(\d+)\s*\/\s*(\d+)/.exec(anamneseDoCartao(anamByStudent[st.id], st.anamnese));
      const feitos = m ? Number(m[1]) : 0;
      const total = m ? Number(m[2]) : 0;
      if (total > 0 && feitos >= total) anamCompletas++;
      else if (feitos > 0) anamIniciadas++;
      const pei = (peiByStudent[st.id] || {}) as Record<string, unknown>;
      // O PEI escrito com a Sofia conta como PEI pronto, igual ao da ficha completo.
      const daSofia = peiDaSofiaPorAluno.has(st.id);
      if (peiTemConteudo(pei as Partial<PEIData>) || daSofia) {
        peiAtivos++;
        if (daSofia || peiPartesPreenchidas(pei as Partial<PEIData>) >= PEI_TOTAL_PARTES) peiCompletos++;
      }
      const objs = objetivosDoPei(pei);
      objTotal += objs.length;
      objAtingidos += objs.filter((o) => objetivoConcluido(o.status)).length;
      registros += (regTodos[st.id] || []).length;
    }
    return { total: students.length, anamCompletas, anamIniciadas, peiAtivos, peiCompletos, registros, objTotal, objAtingidos };
  }, [students, anamByStudent, peiByStudent, peiDaSofiaPorAluno, regTodos]);

  const filtered = students.filter((s) => {
    if (turmaFilter.length > 0 && !turmaFilter.includes(s.turma)) return false;
    if (diagFilter.length > 0 && !diagFilter.includes(s.diag)) return false;
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.turma.toLowerCase().includes(q) || s.diag.toLowerCase().includes(q);
  });

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingStudent) return;
    const name = nomeProprio(nsName);
    if (!name) return;
    // Quem já existe com esse nome e essa turma: o aluno que está só na lista
    // da turma é trazido para a Inclusão (não vira um aluno repetido).
    const jaExiste = quemJaExiste(allStudents, name, nsTurma, editingStudentId);
    if (jaExiste.tipo === "repetido") {
      toast.error("Já existe um aluno cadastrado com esses dados.");
      return;
    }
    const initials = name.split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase();
    const cidOpts = nsCids
      .map((v) => CID_OPTIONS.find((o) => o.value === v))
      .filter((o): o is (typeof CID_OPTIONS)[number] => !!o && o.value !== "nao_informado");
    const diagLabel = cidOpts.length > 0
      ? cidOpts.map((o) => o.label.split(" — ")[0]).join(" + ")
      : "Não informado";
    const cidCodes = cidOpts.map((o) => o.cid).filter((c) => c && c !== "—");
    const cidCode = cidCodes.length > 0 ? `CID ${cidCodes.join(", ")}` : "CID não informado";
    const aeeLabel = nsAeeDays
      ? `AEE ${nsAeeDays}x/sem`
      : "AEE a definir";
    const mediadora = nsMediadora.trim();
    const baseStudent: Omit<Student, "id"> = {
      name,
      initials: initials || "AL",
      age: "—",
      turma: nsTurma.trim() || "Sem turma",
      anoEscolar: nsAnoEscolar.trim() || "",
      diag: diagLabel,
      cid: cidCode,
      cids: cidCodes,
      aee: mediadora ? `${aeeLabel} · Mediadora: ${mediadora}` : aeeLabel,
      anamnese: "0/14",
      registros: "0",
      trend: "—",
      trendTone: "muted",
    };
    try {
      setSavingStudent(true);
      if (editingStudentId) {
        // Em edição, preserva campos calculados (anamnese, registros, trend, etc.)
        await updateStudent(editingStudentId, {
          name: baseStudent.name,
          initials: baseStudent.initials,
          turma: baseStudent.turma,
          anoEscolar: baseStudent.anoEscolar,
          diag: baseStudent.diag,
          cid: baseStudent.cid,
          cids: baseStudent.cids,
          aee: baseStudent.aee,
        });
        toast.success("Dados do(a) aluno(a) atualizados", { description: name });
      } else if (jaExiste.tipo === "na_turma") {
        const daTurma = jaExiste.aluno;
        await updateStudent(
          daTurma.id,
          paraTrazerParaAInclusao({
            anoEscolar: baseStudent.anoEscolar,
            diag: baseStudent.diag,
            cid: baseStudent.cid,
            cids: cidCodes,
            aee: baseStudent.aee,
          }),
        );
        toast.success(`${daTurma.name} agora está na Inclusão`, {
          description:
            daTurma.turma && daTurma.turma !== "Sem turma" ? `Continua na turma ${daTurma.turma}.` : undefined,
        });
      } else {
        await createStudent(baseStudent);
        toast.success("Aluno(a) cadastrado(a)", { description: name });
      }
      fecharModalAluno();
    } catch (err) {
      console.error("[Inclusao] erro ao salvar aluno:", err);
      toast.error("Não foi possível salvar o(a) aluno(a)", {
        description: (err as Error)?.message ?? "Tente novamente em alguns instantes.",
      });
    } finally {
      setSavingStudent(false);
    }
  };

  const voltarParaALista = () => {
    setSelectedId(null);
    setView("list");
    navigate({
      search: (prev: Record<string, unknown>) => ({ ...prev, view: "list", aluno: undefined }) as never,
      replace: true,
    });
  };

  // Tirar da Inclusão: o aluno volta a ser só aluno da turma, sem diagnóstico,
  // CID nem AEE no cadastro (é por eles que as outras telas tratam o aluno como
  // PCD). A ficha (anamnese, PEI, planos, registros e relatório) fica guardada e
  // volta junto se o aluno entrar de novo na Inclusão pelo cadastro.
  const tirarAlunoDaInclusao = async () => {
    if (!alunoEmEdicao || savingStudent) return;
    const { id, name, turma } = alunoEmEdicao;
    try {
      setSavingStudent(true);
      await updateStudent(id, paraTirarDaInclusao());
      toast.success(`${name} saiu da Inclusão`, {
        description:
          turma && turma !== "Sem turma"
            ? `Continua na turma ${turma}. A ficha fica guardada.`
            : "A ficha fica guardada.",
      });
      fecharModalAluno();
      voltarParaALista();
    } catch (err) {
      console.error("[Inclusao] erro ao tirar aluno da Inclusão:", err);
      toast.error("Não foi possível tirar o(a) aluno(a) da Inclusão", {
        description: (err as Error)?.message ?? "Tente novamente em alguns instantes.",
      });
    } finally {
      setSavingStudent(false);
    }
  };

  // Apagar de vez: o aluno sai da lista do app inteiro e a ficha da Inclusão é
  // apagada. Primeiro sai o aluno do banco: se isso falhar, nada mais é mexido.
  // Só depois de dar certo é que saem as anotações do WhatsApp e a ficha
  // guardada (não dá para desfazer).
  const apagarAlunoDeVez = async () => {
    if (!alunoEmEdicao || savingStudent) return;
    const { id, name } = alunoEmEdicao;
    const doWhatsapp = anotacoesDoAluno(anotacoesCelular, id, name).map((a) => a.id);
    try {
      setSavingStudent(true);
      await removeStudent(id);
    } catch (err) {
      console.error("[Inclusao] erro ao apagar aluno:", err);
      toast.error("Não foi possível apagar o(a) aluno(a)", {
        description: (err as Error)?.message ?? "Tente novamente em alguns instantes.",
      });
      setSavingStudent(false);
      return;
    }
    // O aluno já foi apagado: uma falha aqui não pode impedir a limpeza da ficha.
    const semAnotacoes = await descartarAnotacoesDoWhatsapp(doWhatsapp).catch(() => false);
    if (!semAnotacoes) console.warn("[Inclusao] anotações do WhatsApp do aluno apagado ficaram guardadas");
    setRegByStudent((all) => semOAluno(all, id));
    setAnamByStudent((all) => semOAluno(all, id));
    setAnamObsGeralByStudent((all) => semOAluno(all, id));
    setAnamHistByStudent((all) => semOAluno(all, id));
    setPeiByStudent((all) => semOAluno(all, id));
    setPlansByStudent((all) => semOAluno(all, id));
    setAgendarSelByStudent((all) => semOAluno(all, id));
    setParecerByStudent((all) => semOAluno(all, id));
    toast.success(`Cadastro de ${name} apagado`, {
      description: "A ficha da Inclusão também foi apagada.",
    });
    setSavingStudent(false);
    fecharModalAluno();
    voltarParaALista();
  };

  const saveTab = (label: string) => {
    if (!selected) {
      toast.error("Selecione um aluno antes de salvar.");
      return;
    }

    // Recalcula contadores reais do localStorage e sincroniza no banco
    const regsDoAluno = regTodos[selected.id] || [];
    const anamDoAluno = anamByStudent[selected.id] || buildBlankAnam();
    const eixosTotal = anamDoAluno.length;
    const eixosOk = anamDoAluno.filter(
      (e) => e.items.some((i) => i.s !== "naoObservado") || (e.obs && e.obs.trim())
    ).length;
    const peiDoAluno = (peiByStudent[selected.id] || {}) as Record<string, unknown>;
    const objsArr = objetivosDoPei(peiDoAluno);
    const objsTotal = objsArr.length;
    const objsAtingidos = objsArr.filter((o) => objetivoConcluido(o.status)).length;
    const trendTone: "ok" | "warn" | "muted" =
      objsTotal === 0 ? "muted" : objsAtingidos / objsTotal >= 0.5 ? "ok" : "warn";
    const trendLabel =
      objsTotal === 0 ? "—" : `${objsAtingidos}/${objsTotal}`;

    void updateStudent(selected.id, {
      anamnese: `${eixosOk}/${eixosTotal}`,
      registros: String(regsDoAluno.length),
      trend: trendLabel,
      trendTone,
    });

    // Tempo devolvido — Anamnese (idempotente por aluno)
    if (label === "Anamnese" && eixosTotal > 0 && eixosOk > 0) {
      const pct = eixosOk / eixosTotal;
      const keyBaixa = `tempo:anamnese:baixa:${selected.id}`;
      const keyAlta = `tempo:anamnese:alta:${selected.id}`;
      try {
        if (!localStorage.getItem(keyBaixa)) {
          localStorage.setItem(keyBaixa, "1");
          void acumularTempo("anamnese_baixa", `Anamnese iniciada — ${selected.name}`);
        }
        if (pct >= 0.5 && !localStorage.getItem(keyAlta)) {
          localStorage.setItem(keyAlta, "1");
          void acumularTempo("anamnese_alta", `Anamnese ≥ 50% — ${selected.name}`);
        }
      } catch { /* localStorage indisponível */ }
    }

    toast.success(`${label} salvo`, { description: `Sincronizado para ${selected.name}.` });
  };

  // ---- Ficha do aluno aberto ----
  const primeiroNome = selected ? selected.name.split(" ")[0] : "";
  const temDiagnostico = !!selected?.diag && selected.diag.trim() !== "" && selected.diag !== "Não informado";
  // O PEI é medido de um jeito só em toda a ficha: pelas partes que a
  // professora escreveu (o que veio sozinho do cadastro do aluno não conta).
  const peiDoAluno = (selected ? peiByStudent[selected.id] : undefined) as Partial<PEIData> | undefined;
  const peiComConteudo = peiTemConteudo(peiDoAluno);
  const peiPartes = peiComConteudo ? peiPartesPreenchidas(peiDoAluno) : 0;
  // O PEI que a Sofia escreveu para este aluno (o mais novo), se houver.
  const peiDaSofiaDoAluno = (selected && peiDaSofiaPorAluno.get(selected.id)) || null;
  const peiDaFicha = peiNaFicha({
    partes: peiPartes,
    total: PEI_TOTAL_PARTES,
    atualizadoEm: typeof peiDoAluno?.atualizadoEm === "string" ? peiDoAluno.atualizadoEm : "",
    daSofia: peiDaSofiaDoAluno,
  });
  const objetivosDoAluno = objetivosDoPei(peiDoAluno as Record<string, unknown> | undefined);
  const objetivosFeitos = objetivosDoAluno.filter((o) => objetivoConcluido(o.status)).length;
  const passo = proximoPasso({
    nome: primeiroNome,
    eixosFeitos: eixosPreenchidos,
    eixosTotal: anamData.length,
    peiPartes,
    peiTotal: PEI_TOTAL_PARTES,
    peiDaSofia: !!peiDaSofiaDoAluno,
    registros: studentRegs.length,
  });
  const seguirProximoPasso = () => {
    setActiveTab(ABA_DA_ETAPA[passo.etapa]);
    if (passo.etapa === "registros") setRegModalOpen(true);
  };
  // O que a anamnese já mostra do aluno: o nível dos eixos que mais pesam na
  // sala de aula e os descritores consolidados ou ainda não alcançados.
  const daAnamnese = (() => {
    const nivel = (rotulo: string, eixo: string) => {
      const e = anamData.find((x) => x.l === eixo);
      if (!e || e.items.every((i) => i.s === "naoObservado")) return null;
      const p = eixoPct(e.items);
      return { l: rotulo, v: mostrarComoEI ? nivelEI(p) : `${p}%`, t: p >= 80 ? "ok" : "warn" };
    };
    const niveis = (
      anamUsesEI
        ? [
            nivel("Linguagem e expressão", "Escuta, fala, pensamento e imaginação"),
            nivel("Quantidades e relações", "Espaços, tempos, quantidades e relações"),
            nivel("Eu, outro e nós", "O eu, o outro e o nós"),
            nivel("Autonomia e cuidados de si", "Autonomia e cuidados de si"),
            nivel("Emoção e autorregulação", "Emoção e autorregulação"),
          ]
        : [
            mostrarComoEI ? null : nivel("Desempenho acadêmico", "Desempenho Acadêmico"),
            nivel("Aspectos pedagógicos", "Aspectos Pedagógicos"),
            nivel("Interações sociais", "Interações Sociais"),
            nivel("Autonomia", "Autonomia"),
            nivel("Emoção / Autorregulação", "Emoção"),
          ]
    ).filter((n): n is { l: string; v: string; t: string } => n !== null);
    const itens = anamData.flatMap((e) => e.items);
    return {
      niveis,
      destaques: itens.filter((i) => i.s === "consolidado").map((i) => i.d).slice(0, 3),
      naoAlcancados: itens.filter((i) => i.s === "naoAlcancado").map((i) => i.d).slice(0, 3),
    };
  })();
  const temResumoDaAnamnese =
    daAnamnese.niveis.length > 0 || daAnamnese.destaques.length > 0 || daAnamnese.naoAlcancados.length > 0;

  return (
    <div className="pn inc-root">
      <style dangerouslySetInnerHTML={{ __html: painelTokensCss + tempoChipCss + css + emptyStateCss + printCss + incPainelCss }} />
      <PainelNav />
      <div className="inc-app">
        <main className="inc-main">
          <div className="inc-content">
            {view === "list" && (
              <>
                <div className="pn-strip">
                  <TempoChip />
                </div>
                <h1 className="inc-title">Inclusão</h1>

                <h2 className="inc-block-title">O que você quer fazer?</h2>
                <div className="inc-actions">
                  <button type="button" className="inc-action main" onClick={() => setNewStudentOpen(true)}>
                    <span className="ic" aria-hidden><Plus size={22} /></span>
                    <span className="tx"><b>Cadastrar aluno PCD</b><small>Nome, turma, diagnóstico, CID e AEE.</small></span>
                  </button>
                  <Link to="/inclusao/pei" className="inc-action">
                    <span className="ic sky" aria-hidden><FileText size={22} /></span>
                    <span className="tx"><b>PEI / PDI</b><small>Acesse o aluno e escreva o PEI com a Sofia.</small></span>
                  </Link>
                  <Link to="/planejamento" search={{ m: "pcd" } as never} className="inc-action">
                    <span className="ic sun" aria-hidden><Sparkles size={22} /></span>
                    <span className="tx"><b>Atividade adaptada</b><small>Planeje uma atividade com adaptações por necessidade.</small></span>
                  </Link>
                  <button type="button" className="inc-action" onClick={() => setTutorialOpen(true)}>
                    <span className="ic ink" aria-hidden><HelpCircle size={22} /></span>
                    <span className="tx"><b>Como funciona</b><small>Tutorial rápido da Inclusão.</small></span>
                  </button>
                </div>

                {resumoTurma.total > 0 && (
                  <>
                    <h2 className="inc-block-title">Situação dos alunos</h2>
                    <div className="inc-resumo">
                      <div className="inc-res">
                        <span className="ic green" aria-hidden><Plus size={16} /></span>
                        <span className="lb">Alunos PCD</span>
                        <b>{resumoTurma.total}</b>
                        <small>cadastrados na Inclusão</small>
                      </div>
                      <div className="inc-res">
                        <span className="ic sky" aria-hidden><FileText size={16} /></span>
                        <span className="lb">Anamnese completa</span>
                        <b>{resumoTurma.anamCompletas}<span>/{resumoTurma.total}</span></b>
                        <small>{resumoTurma.anamIniciadas > 0 ? `${resumoTurma.anamIniciadas} em andamento` : "nenhuma em andamento"}</small>
                      </div>
                      <div className="inc-res">
                        <span className="ic sun" aria-hidden><CheckCircle2 size={16} /></span>
                        <span className="lb">PEI completo</span>
                        <b>{resumoTurma.peiCompletos}<span>/{resumoTurma.total}</span></b>
                        <small>{resumoTurma.peiAtivos > resumoTurma.peiCompletos ? `${resumoTurma.peiAtivos - resumoTurma.peiCompletos} em construção · ` : ""}{resumoTurma.objTotal > 0 ? `${resumoTurma.objAtingidos}/${resumoTurma.objTotal} objetivos realizados` : "sem objetivos definidos"}</small>
                      </div>
                      <div className="inc-res">
                        <span className="ic coral" aria-hidden><Pencil size={16} /></span>
                        <span className="lb">Registros de aula</span>
                        <b>{resumoTurma.registros}</b>
                        <small>somando todos os alunos</small>
                      </div>
                    </div>
                  </>
                )}

                <h2 className="inc-block-title">Seus alunos</h2>
                <p className="inc-block-sub">Toque em um aluno para abrir PEI, Anamnese, Planejamento, Registros e Relatório.</p>
                <div className="list-toolbar">
                  <div className="list-search">
                    <Search size={14} />
                    <input
                      placeholder="Buscar aluno…"
                      aria-label="Buscar por nome, turma ou diagnóstico"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                  <div style={{ position: "relative" }}>
                    <button
                      className="list-filter"
                      onClick={() => setFilterOpen(filterOpen === "turma" ? null : "turma")}
                      aria-expanded={filterOpen === "turma"}
                    >
                      Turma: {turmaFilter.length === 0 ? "Todas" : turmaFilter.length === 1 ? turmaFilter[0] : `${turmaFilter.length} selecionadas`}
                    </button>
                    {filterOpen === "turma" && (
                      <FilterPopover
                        options={turmasUnicas}
                        selected={turmaFilter}
                        onToggle={(v) => setTurmaFilter((prev) => prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v])}
                        onClear={() => setTurmaFilter([])}
                        onClose={() => setFilterOpen(null)}
                        emptyLabel="Nenhuma turma cadastrada."
                      />
                    )}
                  </div>
                  <div style={{ position: "relative" }}>
                    <button
                      className="list-filter"
                      onClick={() => setFilterOpen(filterOpen === "diag" ? null : "diag")}
                      aria-expanded={filterOpen === "diag"}
                    >
                      Diagnóstico: {diagFilter.length === 0 ? "Todos" : diagFilter.length === 1 ? diagFilter[0] : `${diagFilter.length} selecionados`}
                    </button>
                    {filterOpen === "diag" && (
                      <FilterPopover
                        options={diagsUnicos}
                        selected={diagFilter}
                        onToggle={(v) => setDiagFilter((prev) => prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v])}
                        onClear={() => setDiagFilter([])}
                        onClose={() => setFilterOpen(null)}
                        emptyLabel="Nenhum diagnóstico registrado."
                      />
                    )}
                  </div>
                  <div className="list-actions">
                    <button className="btn btn-primary bg-emerald-400 text-emerald-400 btn-cadastrar" onClick={() => setNewStudentOpen(true)}><Plus size={14} /> Cadastrar aluno</button>
                  </div>
                </div>
                <div className="list-grid">
                  {studentsLoading && allStudents.length === 0 ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <div key={`sk-${i}`} className="student-card" style={{ pointerEvents: "none" }}>
                        <div className="sc-head">
                          <Skeleton className="h-10 w-10 rounded-full" />
                          <div className="sc-info" style={{ flex: 1 }}>
                            <Skeleton className="h-3 w-32 mb-2" />
                            <Skeleton className="h-3 w-20" />
                          </div>
                        </div>
                        <div className="sc-tags">
                          <Skeleton className="h-5 w-16" />
                          <Skeleton className="h-5 w-12" />
                          <Skeleton className="h-5 w-14" />
                        </div>
                        <div className="sc-stats">
                          <Skeleton className="h-8" />
                          <Skeleton className="h-8" />
                          <Skeleton className="h-8" />
                        </div>
                      </div>
                    ))
                  ) : null}
                  {!studentsLoading && filtered.length === 0 && (
                    <EmptyState
                      icon="🤝"
                      title={
                        allStudents.length === 0
                          ? "Nenhum aluno PCD cadastrado ainda."
                          : "Nenhum aluno PCD encontrado com os filtros atuais."
                      }
                      description="A página de Inclusão exibe apenas alunos marcados como PCD. A Sofia organiza PEI, anamnese, registros e relatórios para cada um."
                      ctaLabel="Cadastrar aluno PCD"
                      onCta={() => setNewStudentOpen(true)}
                    />
                  )}
                  {!studentsLoading && filtered.map((s) => {
                    const pei = peiByStudent[s.id];
                    return (
                      <AlunoCard
                        key={s.id}
                        // Contagens ao vivo, sem depender do botão "Salvar": anamnese,
                        // registros (do app + anotações do WhatsApp) e objetivos do PEI.
                        student={{
                          ...s,
                          anamnese: anamneseDoCartao(anamByStudent[s.id], s.anamnese),
                          registros: String((regTodos[s.id] || []).length),
                          ...objetivosDoCartao(pei ? objetivosDoPei(pei).map((o) => o.status) : null, s),
                        }}
                        onSelect={openStudent}
                      />
                    );
                  })}
                </div>
              </>
            )}

            {view === "detail" && !selected && (
              <p className="ficha-abrindo" role="status">Abrindo a ficha do aluno…</p>
            )}

            {view === "detail" && selected && (
              <>
                <header className="ficha-topo">
                  <button type="button" className="back" onClick={() => goView("list")}><ArrowLeft size={13} /> Voltar à lista</button>
                  <div className="ficha-cab">
                    <div className="ficha-quem">
                      <h1>{selected.name}</h1>
                      <p className="ficha-info">
                        {temDiagnostico && <span className="ficha-diag">{selected.diag}</span>}
                        <span>{linhaDoAluno(selected)}</span>
                        <button
                          type="button"
                          className="ficha-editar"
                          onClick={() => abrirEditarAluno(selected)}
                          title="Editar nome, turma, ano escolar, CIDs e AEE"
                        >
                          Editar
                        </button>
                      </p>
                      {(selected.anoReferenciaPedagogico || peiDaFicha.aviso) && (
                        <p className="ficha-avisos">
                          {selected.anoReferenciaPedagogico && (
                            <span className="ficha-aviso" title="Ano usado pela Sofia ao gerar conteúdos pedagógicos">
                              Ano de referência: <b>{selected.anoReferenciaPedagogico}</b>
                              {isAnoReferenciaDivergente(selected.anoEscolar, selected.anoReferenciaPedagogico) && " ⚠️"}
                            </span>
                          )}
                          {peiDaFicha.aviso && (
                            <span
                              className={"ficha-aviso " + peiDaFicha.aviso.tom}
                              title="Plano Educacional Individualizado salvo. A Sofia usa este PEI ao gerar relatórios."
                            >
                              <b>{peiDaFicha.aviso.texto}</b>
                              {peiDaFicha.aviso.quando ? ` · ${peiDaFicha.aviso.quando}` : ""}
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary ficha-acao"
                      onClick={() => openSofiaForSelected({ prompt: `Adapte a aula de hoje para ${selected.name}`, context: `Aluno PCD: ${selected.name} · Inclusão` })}
                    >
                      <Sparkles size={15} /> Adaptar aula de hoje
                    </button>
                  </div>
                </header>

                <div className="inc-abas" role="tablist" aria-label={`Partes da ficha de ${primeiroNome}`}>
                  {ABAS_DA_FICHA.map((a) => (
                    <button
                      key={a.k}
                      type="button"
                      role="tab"
                      id={`ficha-aba-${a.k}`}
                      aria-selected={tab === a.k}
                      aria-controls={`ficha-painel-${a.k}`}
                      onClick={() => setActiveTab(a.k)}
                    >
                      {a.nome}
                    </button>
                  ))}
                </div>

                {/* Resumo: um próximo passo só e o que já se sabe do aluno */}
                <div className={"panel ficha-resumo" + (tab === "hoje" ? " active" : "")} role="tabpanel" id="ficha-painel-hoje" aria-labelledby="ficha-aba-hoje">
                  <section className="ficha-card" aria-labelledby="ficha-proximo-passo">
                    <h2 id="ficha-proximo-passo">{passo.titulo}</h2>
                    <p className="ficha-mu">{passo.texto}</p>
                    <ol className="ficha-passos">
                      {passo.passos.map((p, i) => (
                        <li key={p.etapa}>
                          <button
                            type="button"
                            className={"ficha-passo " + p.estado}
                            aria-current={p.estado === "agora" ? "step" : undefined}
                            onClick={() => setActiveTab(ABA_DA_ETAPA[p.etapa])}
                          >
                            <span className="n" aria-hidden>{p.estado === "feito" ? "✓" : i + 1}</span>
                            <span className="tx"><b>{p.nome}</b><small>{p.detalhe}</small></span>
                          </button>
                        </li>
                      ))}
                    </ol>
                    <div className="ficha-acoes">
                      <button type="button" className="btn btn-primary" onClick={seguirProximoPasso}>
                        {passo.botao} <ChevronRight size={15} />
                      </button>
                    </div>
                  </section>

                  {objetivosDoAluno.length > 0 && (
                    <section className="ficha-card ficha-card-linha" aria-labelledby="ficha-objetivos">
                      <div>
                        <h2 id="ficha-objetivos">Objetivos do PEI</h2>
                        <p className="ficha-mu">
                          {objetivosFeitos} de {objetivosDoAluno.length} realizado{objetivosDoAluno.length === 1 ? "" : "s"}
                        </p>
                      </div>
                      <button type="button" className="btn btn-secondary" onClick={() => setObjetivosModalOpen(true)}>
                        Ver objetivos
                      </button>
                    </section>
                  )}

                  <section className="ficha-card" aria-labelledby="ficha-ultimos-registros">
                    <div className="ficha-card-topo">
                      <h2 id="ficha-ultimos-registros">Últimos registros</h2>
                      {studentRegs.length > 3 && (
                        <button type="button" className="ficha-link" onClick={() => setActiveTab("reg")}>
                          Ver todos os {studentRegs.length} registros
                        </button>
                      )}
                    </div>
                    {studentRegs.length === 0 ? (
                      <p className="ficha-vazio">Nenhum registro ainda. O que você anotar nas aulas aparece aqui.</p>
                    ) : (
                      <div className="ficha-registros">
                        {studentRegs.slice(0, 3).map((r) => (
                          <div key={r.id} className="reg-item">
                            <div className="reg-item-head">
                              <span className="reg-when">{r.when}</span>
                              <span className="reg-author">· {r.who}</span>
                              <span className={"reg-cat " + r.cat}>{REG_CAT_LABEL[r.cat]}</span>
                            </div>
                            <div className="reg-body">{r.body}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {eixosPreenchidos > 0 && temResumoDaAnamnese && (
                    <section className="ficha-card" aria-labelledby="ficha-da-anamnese">
                      <div className="ficha-card-topo">
                        <h2 id="ficha-da-anamnese">O que a anamnese mostra</h2>
                        <button type="button" className="ficha-link" onClick={() => setActiveTab("anam")}>
                          Abrir a anamnese
                        </button>
                      </div>
                      {daAnamnese.niveis.length > 0 && (
                        <div className="ficha-niveis">
                          {daAnamnese.niveis.map((n) => (
                            <div className="ficha-nivel" key={n.l}>
                              <span>{n.l}</span>
                              <b className={n.t}>{n.v}</b>
                            </div>
                          ))}
                        </div>
                      )}
                      {(daAnamnese.destaques.length > 0 || daAnamnese.naoAlcancados.length > 0) && (
                        <div className="ficha-listas">
                          {daAnamnese.destaques.length > 0 && (
                            <div>
                              <b>{mostrarComoEI ? "Conquistas" : "Destaques"}</b>
                              <ul>{daAnamnese.destaques.map((d) => <li key={d}>{d}</li>)}</ul>
                            </div>
                          )}
                          {daAnamnese.naoAlcancados.length > 0 && (
                            <div>
                              <b>Ainda não alcançado</b>
                              <ul>{daAnamnese.naoAlcancados.map((d) => <li key={d}>{d}</li>)}</ul>
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  )}

                  {eixosPreenchidos > 0 && studentRegs.length >= 3 && (
                    <section className="ficha-card" aria-labelledby="ficha-evolucao">
                      <h2 id="ficha-evolucao">Evolução das habilidades</h2>
                      <p className="ficha-mu">Pela anamnese e pelos {studentRegs.length} registros de aula.</p>
                      <div className="ficha-skills">
                        {skillsEvolucao.map((s) => {
                          const arrow = s.trend === "up" ? "↑" : s.trend === "down" ? "↓" : "→";
                          const arrowColor = s.trend === "up" ? "var(--success)" : s.trend === "down" ? "var(--danger)" : "var(--muted)";
                          const visible = s.observed || s.count > 0;
                          return (
                            <div className="skill" key={s.l}>
                              <div className="skill-head">
                                <b>{s.l}</b>
                                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                  {visible && s.delta !== 0 && !mostrarComoEI && (
                                    <span style={{ color: arrowColor, fontSize: 11, fontWeight: 700 }} title={`Anamnese ${s.baseline}% · ${s.pos > 0 ? `+${s.pos}` : ""}${s.pos > 0 && s.neg > 0 ? " / " : ""}${s.neg > 0 ? `-${s.neg}` : ""} registros`}>
                                      {arrow} {s.delta > 0 ? `+${s.delta}` : s.delta}
                                    </span>
                                  )}
                                  <span>{visible ? (mostrarComoEI ? nivelEI(s.p) : `${s.p}%`) : "—"}</span>
                                </span>
                              </div>
                              <div className="skill-bar"><div className={"skill-fill" + (s.c ? " " + s.c : "")} style={{ width: s.p + "%" }} /></div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  <p className="ficha-lei">{fraseLegalCurtaInclusao(selected)}</p>
                </div>

                {/* PEI: o plano do aluno, os objetivos e a escrita com a Sofia */}
                <div className={"panel" + (tab === "pei" ? " active" : "")} role="tabpanel" id="ficha-painel-pei" aria-labelledby="ficha-aba-pei">
                  <section className="ficha-card" aria-labelledby="ficha-pei">
                    <h2 id="ficha-pei">PEI de {primeiroNome}</h2>
                    {peiDaFicha.situacao.map((linha) => (
                      <p className="ficha-mu" key={linha}>{linha}</p>
                    ))}
                    <p className="ficha-texto">
                      O PEI (Plano Educacional Individualizado) reúne os objetivos, as adaptações e os apoios de {primeiroNome}.
                      Você pode preencher aqui ou pedir para a Sofia escrever com você.
                    </p>
                    {/* Quando o único PEI é o que a Sofia escreveu, ele vem primeiro. */}
                    {peiDaSofiaDoAluno && !peiComConteudo ? (
                      <div className="ficha-acoes">
                        <Link to="/inclusao/pei" search={{ aluno: selected.id } as never} className="btn btn-primary">
                          <Sparkles size={15} /> Ver o PEI escrito com a Sofia
                        </Link>
                        <button type="button" className="btn btn-secondary" onClick={() => setPeiOpen(true)}>
                          <FileText size={15} /> Preencher o PEI na ficha
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => setObjetivosModalOpen(true)}>
                          <CheckCircle2 size={15} /> Objetivos do PEI
                        </button>
                      </div>
                    ) : (
                      <div className="ficha-acoes">
                        <button type="button" className="btn btn-primary" onClick={() => setPeiOpen(true)}>
                          <FileText size={15} /> {peiComConteudo ? "Abrir o PEI" : "Começar o PEI"}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => setObjetivosModalOpen(true)}>
                          <CheckCircle2 size={15} /> Objetivos do PEI
                        </button>
                        <Link to="/inclusao/pei" search={{ aluno: selected.id } as never} className="btn btn-secondary">
                          <Sparkles size={15} /> {peiDaSofiaDoAluno ? "Ver o PEI escrito com a Sofia" : "Escrever o PEI com a Sofia"}
                        </Link>
                      </div>
                    )}
                  </section>
                </div>

                {/* Anamnese */}
                <div className={"panel" + (tab === "anam" ? " active" : "")} role="tabpanel" id="ficha-painel-anam" aria-labelledby="ficha-aba-anam">
                  <div className="section">
                    <div className="section-head">
                      <h3>Anamnese · {eixosPreenchidos} de {anamData.length} eixos preenchidos</h3>
                      <span className="legal">{[selected?.anoEscolar, selected?.turma, selected?.diag].filter(Boolean).join(" · ")}</span>
                      <button className="btn btn-secondary" onClick={() => { setAnamPrintMode("completo"); setAnamPrintOpen(true); }}><Printer size={14} /> Imprimir Anamnese</button>
                      <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => saveTab("Anamnese")}><CheckCircle2 size={14} /> Salvar</button>
                    </div>
                    {isEISelected && !anamUsesEI && (
                      <div style={{ margin: "8px 0", padding: 10, borderRadius: 8, background: "color-mix(in oklab, var(--warn) 12%, transparent)", border: "1px solid color-mix(in oklab, var(--warn) 35%, transparent)", fontSize: 12 }}>
                        <b>Esta anamnese está no modelo do Ensino Fundamental</b>, mas {selected?.name?.split(" ")[0] || "a criança"} é da Educação Infantil.
                        {" "}O modelo da Educação Infantil segue os campos de experiência da BNCC.
                        <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {!confirmarTrocaAnamEI ? (
                            <button className="btn btn-secondary" style={{ fontSize: 11, padding: "4px 8px" }} onClick={() => setConfirmarTrocaAnamEI(true)}>
                              Usar o modelo da Educação Infantil
                            </button>
                          ) : (
                            <>
                              <span>As marcações desta anamnese serão apagadas. Continuar?</span>
                              <button className="btn btn-primary" style={{ fontSize: 11, padding: "4px 8px" }} onClick={() => { setAnamByStudent((prev) => ({ ...prev, [studentKey]: buildBlankAnam() })); setConfirmarTrocaAnamEI(false); }}>
                                Sim, trocar
                              </button>
                              <button className="btn btn-secondary" style={{ fontSize: 11, padding: "4px 8px" }} onClick={() => setConfirmarTrocaAnamEI(false)}>
                                Cancelar
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                    {/* Ano de Referência Pedagógico — define o parâmetro
                        pedagógico real do aluno, que pode diferir do ano de
                        matrícula. A Sofia respeita este valor em toda geração
                        de conteúdo (atividades, adaptações, pareceres, PEI). */}
                    {selected && (() => {
                      const ref = selected.anoReferenciaPedagogico || "";
                      const divergente = isAnoReferenciaDivergente(
                        selected.anoEscolar,
                        ref,
                      );
                      return (
                        <div
                          style={{
                            marginTop: 10,
                            background: "#fff",
                            border: "1px solid var(--border)",
                            borderRadius: 10,
                            padding: "12px 14px",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <label
                            htmlFor="ano-ref-pedagogico"
                            style={{ fontSize: 13, fontWeight: 700 }}
                          >
                            📚 Ano de Referência Pedagógico
                          </label>
                          <select
                            id="ano-ref-pedagogico"
                            value={ref}
                            onChange={(e) =>
                              setAnoReferenciaPedagogico(e.target.value)
                            }
                            style={{
                              padding: "8px 10px",
                              border: "1px solid var(--border)",
                              borderRadius: 8,
                              fontSize: 13,
                              background: "#fff",
                              maxWidth: 460,
                            }}
                          >
                            <option value="">Selecione…</option>
                            {ANO_REFERENCIA_GROUPS.map((g) => (
                              <optgroup
                                key={g.label}
                                label={`${g.emoji} ${g.label.toUpperCase()}`}
                              >
                                {g.options.map((o) => (
                                  <option key={o} value={o}>{o}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          <p
                            style={{
                              margin: 0,
                              fontSize: 11.5,
                              color: "var(--muted)",
                            }}
                          >
                            O ano de referência indica o nível pedagógico em
                            que o aluno se encontra — pode ser diferente do
                            ano escolar em que está matriculado. A Sofia usa
                            este valor ao gerar atividades, adaptações,
                            planejamentos, pareceres e PEI.
                          </p>
                          {divergente && (
                            <div
                              style={{
                                marginTop: 4,
                                fontSize: 11.5,
                                color: "#064E36",
                                background: "#E8F6EF",
                                border: "1px solid #CDEFE2",
                                borderRadius: 8,
                                padding: "6px 10px",
                              }}
                            >
                              ⚠️ Ano de referência diferente do ano de
                              matrícula
                              {selected.anoEscolar
                                ? ` (matriculado em ${selected.anoEscolar})`
                                : ""}.
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    <p style={{ color: "var(--muted)", fontSize: 13 }}>Clique em cada eixo para abrir os descritores e marcar o status: <b>Não observado</b>, <b>Não alcançado</b>, <b>Em desenvolvimento</b> ou <b>Consolidado</b>. As barras se atualizam automaticamente.</p>
                    <div className="anam-list">
                      {anamData.map((e, ei) => {
                        const p = eixoPct(e.items);
                        const tone = eixoTone(p, e.items);
                        const open = !!anamOpen[e.l];
                        const sugs = (isEISelected ? ANAM_SUGESTOES_EI[e.l] : ANAM_SUGESTOES[e.l]) || ANAM_SUGESTOES[e.l] || [];
                        const sugVisible = sugOpenFor === e.l;
                        return (
                          <div className="anam-item" key={e.l}>
                            <button
                              className={"anam-summary" + (open ? " open" : "")}
                              onClick={() => setAnamOpen((o) => ({ ...o, [e.l]: !o[e.l] }))}
                              aria-expanded={open}
                            >
                              <div className="label">
                                <b>{e.l} <span style={{ fontWeight: 500, color: "var(--muted)", fontSize: 11 }}>· {e.items.length} descritores</span></b>
                                <div className="bar"><div className={tone} style={{ width: p + "%" }} /></div>
                              </div>
                              <span className="pct">{p}%</span>
                              <ChevronRight size={16} className="chev" />
                            </button>
                            {open && (
                              <div className="anam-body">
                                {e.items.map((it, ii) => (
                                  <div className="anam-desc" key={ii}>
                                    <p>{it.d}</p>
                                    <div className="anam-status-group" role="radiogroup" aria-label={it.d}>
                                      {(["naoObservado", "naoAlcancado", "desenvolvimento", "consolidado"] as AnamStatus[]).map((s) => (
                                        <button
                                          key={s}
                                          className={"anam-status-btn " + s + (it.s === s ? " active" : "")}
                                          onClick={() => setItemStatus(ei, ii, s)}
                                          role="radio"
                                          aria-checked={it.s === s}
                                        >
                                          {ANAM_STATUS_LABEL[s]}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                                <div style={{ background:"#fff", border:"1px solid var(--border)", borderRadius:9, padding:"10px 12px", display:"flex", flexDirection:"column", gap:8 }}>
                                  <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                                    <b style={{ fontSize:12.5 }}>Observações do eixo</b>
                                    <span style={{ fontSize:11, color:"var(--muted)" }}>(salva automaticamente)</span>
                                    {sugs.length > 0 && (
                                      <button
                                        type="button"
                                        className="inc-btn-ghost"
                                        style={{ marginLeft:"auto" }}
                                        onClick={() => setSugOpenFor(sugVisible ? null : e.l)}
                                      >
                                        <Lightbulb size={13} /> Sugestões rápidas
                                      </button>
                                    )}
                                  </div>
                                  {sugVisible && (
                                    <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                                      {sugs.map((s) => (
                                        <button
                                          key={s}
                                          type="button"
                                          className="anam-status-btn"
                                          onClick={() => appendEixoSugestao(ei, s)}
                                          title="Adicionar à observação"
                                        >
                                          + {s}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                  <textarea
                                    value={e.obs || ""}
                                    onChange={(ev) => setEixoObs(ei, ev.target.value)}
                                    placeholder="Anote observações sobre este eixo…"
                                    style={{ width:"100%", minHeight:70, padding:"8px 10px", border:"1px solid var(--border)", borderRadius:8, resize:"vertical", fontFamily:"inherit", fontSize:12.5, color:"var(--text)", background:"#fff" }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ marginTop: 16, background:"#fff", border:"1px solid var(--border)", borderRadius:10, padding:"12px 14px", display:"flex", flexDirection:"column", gap:8 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                        <b style={{ fontSize: 13 }}>Observações gerais sobre o(a) aluno(a)</b>
                        <span style={{ fontSize: 11, color: "var(--muted)" }}>
                          (a Sofia usa este texto ao gerar PEI, pareceres e relatórios)
                        </span>
                      </div>
                      <textarea
                        value={anamObsGeral}
                        onChange={(ev) => setAnamObsGeral(ev.target.value)}
                        placeholder="Descreva aqui contexto familiar, comportamentos recorrentes, avanços, dificuldades, hipóteses pedagógicas ou qualquer informação relevante que a Sofia deva considerar…"
                        style={{ width:"100%", minHeight:120, padding:"10px 12px", border:"1px solid var(--border)", borderRadius:8, resize:"vertical", fontFamily:"inherit", fontSize:13, color:"var(--text)", background:"#fff" }}
                      />
                    </div>
                  </div>
                </div>

                <div className={"panel" + (tab === "plan" ? " active" : "")} role="tabpanel" id="ficha-painel-plan" aria-labelledby="ficha-aba-plan">
                  <div className="section">
                    <div className="section-head">
                      <h3>Planejamento adaptado · {selected?.name || ""}</h3>
                      <span className="legal">{selected?.anoEscolar || "Ano escolar não informado"} · {selected?.turma || ""}</span>
                     <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => setAdaptOpen(true)}><Sparkles size={14} /> Gerar aula adaptada</button>
                      <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => setPeriodoOpen(true)}><Sparkles size={14} /> Atividades por períodos</button>
                      {studentPlans.length > 0 && (
                        <button
                          className="btn btn-primary bg-emerald-400 text-emerald-400"
                          onClick={abrirAgendarPeriodo}
                          disabled={agendando}
                          title="A Sofia distribui as atividades selecionadas em dias úteis na sua agenda."
                        >
                          <Sparkles size={14} /> {agendando ? "Agendando…" : `Sofia preencher agenda${selecionadosCount ? ` (${selecionadosCount})` : ""}`}
                        </button>
                      )}
                      {studentPlans.length > 0 && (
                        <button
                          className="btn btn-primary bg-emerald-400 text-emerald-400"
                          onClick={imprimirSelecionados}
                          disabled={selecionadosCount === 0}
                          title="Imprime as atividades selecionadas no modo escolhido."
                        >
                          <Printer size={14} /> Imprimir{selecionadosCount ? ` (${selecionadosCount})` : ""}
                        </button>
                      )}
                      <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => saveTab("Planejamento")}><CheckCircle2 size={14} /> Salvar</button>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "8px 0 14px" }}>
                      <label style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".06em" }}>Ano de referência</label>
                      <select
                        value={planYearFilter}
                        onChange={(e) => setPlanYearFilter(e.target.value)}
                        style={{ padding: "8px 12px", border: "1px solid var(--border)", borderRadius: 8, background: "#fff", fontFamily: "inherit", fontSize: 13, minWidth: 220 }}
                      >
                        <option value="">Apenas este aluno</option>
                        {[
                          "Educação Infantil",
                          "1º Ano EF","2º Ano EF","3º Ano EF","4º Ano EF","5º Ano EF",
                          "6º Ano EF","7º Ano EF","8º Ano EF","9º Ano EF",
                          "1ª Série EM","2ª Série EM","3ª Série EM",
                        ].map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                    {planYearFilter ? (
                      <div className="plan-list">
                        {students.filter(s => s.anoEscolar === planYearFilter).length === 0 ? (
                          <div style={{ background: "#fff", border: "1px dashed var(--border)", borderRadius: 11, padding: 18, color: "var(--muted)", fontSize: 13 }}>
                            Nenhum aluno encontrado em <b>{planYearFilter}</b>.
                          </div>
                        ) : students.filter(s => s.anoEscolar === planYearFilter).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => openStudent(s.id)}
                            className="plan-item"
                            style={{ textAlign: "left", cursor: "pointer", background: s.id === selectedId ? "var(--accent-soft)" : "#fff" }}
                          >
                            <div className="when">Aluno<b>{s.initials}</b></div>
                            <div>
                              <h5>{s.name}</h5>
                              <div className="meta-row">
                                <span>{s.turma}</span>
                                <span className="bncc">{s.anoEscolar}</span>
                                <span>{s.diag}</span>
                              </div>
                            </div>
                            <span className="inc-btn-ghost"><ChevronRight size={12} /> Abrir</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="plan-list">
                        {studentPlans.length > 0 && (
                          <div className="plan-barra">
                            <button type="button" className="inc-btn-ghost" onClick={toggleSelTodos}>
                              {todosSelecionados ? "Desmarcar todos" : "Selecionar todos"}
                            </button>
                            <span style={{ fontSize: 12, color: "var(--muted)" }}>
                              {selecionadosCount} de {studentPlans.length} selecionado(s)
                            </span>
                            <div className="plan-modo">
                              {(["completo", "topicos"] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setPlanViewMode(m)}
                                  style={{
                                    padding: "6px 12px", fontSize: 12, fontWeight: 600,
                                    background: planViewMode === m ? "var(--accent)" : "#fff",
                                    color: planViewMode === m ? "#fff" : "var(--text)",
                                    border: "none", cursor: "pointer",
                                  }}
                                >
                                  {m === "completo" ? "Plano completo" : "Apenas tópicos"}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        {studentPlans.length === 0 ? (
                          <div style={{ background: "#fff", border: "1px dashed var(--border)", borderRadius: 11, padding: 22, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
                            Nenhum plano de aula registrado para <b>{selected?.name || "este aluno"}</b> ainda.<br />
                            Use <b>Gerar aula adaptada</b> para começar.
                          </div>
                        ) : studentPlans.map((p) => (
                          planViewMode === "topicos" ? (
                          <div className="plan-item" key={p.id} style={{ gridTemplateColumns: "auto 1fr auto", padding: "10px 14px" }}>
                            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: 11.5, color: "var(--muted)" }}>
                              <input
                                type="checkbox"
                                checked={!!agendarSel[p.id]}
                                onChange={(e) => setAgendarSel((s) => ({ ...s, [p.id]: e.target.checked }))}
                                style={{ cursor: "pointer" }}
                              />
                              {p.data ? p.data.split("-").reverse().slice(0,2).join("/") : "—"}
                            </label>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
                              <span className="bncc" style={{ fontSize: 11 }}>{p.disciplina || "Aula"}</span>
                              <b style={{ fontSize: 13.5 }}>{p.tema || p.titulo}</b>
                            </div>
                            <button className="inc-btn-ghost" onClick={() => setViewPlanId(p.id)}>
                              <BookOpen size={12} /> Abrir
                            </button>
                          </div>
                          ) : (
                          <div className="plan-item" key={p.id}>
                            <div className="when">
                              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", textTransform: "none", fontSize: 11 }}>
                                <input
                                  type="checkbox"
                                  checked={!!agendarSel[p.id]}
                                  onChange={(e) => setAgendarSel((s) => ({ ...s, [p.id]: e.target.checked }))}
                                  style={{ cursor: "pointer" }}
                                />
                                Agendar
                              </label>
                              <b style={{ marginTop: 4 }}>{p.disciplina || "Aula"}</b>
                            </div>
                            <div>
                              <h5>{p.titulo}</h5>
                              <div className="meta-row">
                                <span>{p.tema || p.tipoAtividade}</span>
                                {p.habilidades?.[0]?.codigo && <span className="bncc">{p.habilidades[0].codigo}</span>}
                                <span className="adapted">Adaptado pela Sofia</span>
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                                <label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".06em" }}>Dia</label>
                                <input
                                  type="date"
                                  value={p.data}
                                  onChange={(e) => updatePlan(p.id, { data: e.target.value })}
                                  style={{ padding: "5px 8px", border: "1px solid var(--border)", borderRadius: 7, fontSize: 12, fontFamily: "inherit", background: "#fff" }}
                                />
                              </div>
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                              <button
                                className="inc-btn-ghost"
                                onClick={() => setViewPlanId(p.id)}
                              ><BookOpen size={12} /> Abrir / Editar</button>
                              <button
                                className="inc-btn-ghost"
                                onClick={() => {
                                  if (!selectedId) return;
                                  if (!confirm(`Excluir o plano "${p.titulo}"?`)) return;
                                  setPlansByStudent((all) => ({ ...all, [selectedId]: (all[selectedId] || []).filter((x) => x.id !== p.id) }));
                                  toast.success("Plano excluído");
                                }}
                              ><X size={12} /> Excluir</button>
                            </div>
                          </div>
                          )
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className={"panel" + (tab === "reg" ? " active" : "")} role="tabpanel" id="ficha-painel-reg" aria-labelledby="ficha-aba-reg">
                  <div className="section">
                    <div className="section-head">
                      <h3>Registros pedagógicos · {studentRegs.length}</h3>
                      <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => setRegModalOpen(true)}><Plus size={14} /> Novo registro</button>
                      <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => saveTab("Registros")}><CheckCircle2 size={14} /> Salvar</button>
                    </div>
                    <div className="reg-filters">
                      {([
                        { k: "todos", l: "Todos" },
                        { k: "ped", l: "Pedagógicos" },
                        { k: "com", l: "Comportamentais" },
                        { k: "sen", l: "Sensoriais" },
                        { k: "fam", l: "Família" },
                      ] as const).map(f => {
                        const count = f.k === "todos" ? studentRegs.length : studentRegs.filter(r => r.cat === f.k).length;
                        return (
                          <button key={f.k} type="button" onClick={() => setRegFilter(f.k)} className={"reg-filter" + (regFilter === f.k ? " active" : "")}>{f.l} · {count}</button>
                        );
                      })}
                    </div>
                    <div className="reg-list">
                      {studentRegs.filter(r => regFilter === "todos" || r.cat === regFilter).length === 0 ? (
                        <div style={{ background: "#fff", border: "1px dashed var(--border)", borderRadius: 11, padding: 22, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
                          Nenhum registro ainda. Clique em <b>Novo registro</b> para começar.
                        </div>
                      ) : studentRegs.filter(r => regFilter === "todos" || r.cat === regFilter).map((r) => (
                        <div className="reg-item" key={r.id}>
                          <div className="reg-item-head">
                            <span className="reg-when">{r.when}</span>
                            <span className="reg-author">· {r.who}</span>
                            <span className={"reg-cat " + r.cat}>{REG_CAT_LABEL[r.cat]}</span>
                          </div>
                          {regEditando?.id === r.id ? (
                            <form className="reg-corrigir" onSubmit={salvarCorrecaoDoRegistro}>
                              <textarea
                                aria-label="Texto do registro"
                                rows={3}
                                value={regEditando.texto}
                                onChange={(e) => setRegEditando({ id: r.id, texto: e.target.value })}
                                autoFocus
                              />
                              <div className="reg-acoes">
                                <button type="button" className="inc-btn-ghost" onClick={() => setRegEditando(null)}>Cancelar</button>
                                <button type="submit" className="btn btn-primary" disabled={!regEditando.texto.trim()}>
                                  <CheckCircle2 size={14} /> Salvar correção
                                </button>
                              </div>
                            </form>
                          ) : (
                            <>
                              <div className="reg-body">{r.body}</div>
                              <div className="reg-acoes">
                                {!veioDoWhatsapp(r) && (
                                  <button type="button" className="inc-btn-ghost" onClick={() => setRegEditando({ id: r.id, texto: r.body })}>
                                    <Pencil size={12} /> Corrigir
                                  </button>
                                )}
                                <button type="button" className="inc-btn-ghost" onClick={() => void excluirRegistroDaFicha(r)}>
                                  <X size={12} /> Excluir
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className={"panel" + (tab === "rel" ? " active" : "")} role="tabpanel" id="ficha-painel-rel" aria-labelledby="ficha-aba-rel">
                  <div className="section">
                    <div className="section-head">
                      <h3>Relatórios · Pareceres descritivos</h3>
                      <span className="legal">{leisCurtoInclusao(selected)}</span>
                      <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => saveTab("Relatórios")}><CheckCircle2 size={14} /> Salvar</button>
                    </div>
                    <div className="rel-feature">
                      <h4>Parecer descritivo · {relIntervalo.label}</h4>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end", marginBottom: 12, padding: 12, background: "#fff", border: "1px solid var(--border)", borderRadius: 10 }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          <label style={{ fontSize: 10, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em" }}>Período</label>
                          <select value={relTipo} onChange={(e) => setRelTipo(e.target.value as RelTipo)} style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "#fff" }}>
                            <option value="bimestre">Bimestral</option>
                            <option value="trimestre">Trimestral</option>
                            <option value="semestre">Semestral</option>
                            <option value="anual">Anual</option>
                          </select>
                        </div>
                        {relTipo !== "anual" && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                            <label style={{ fontSize: 10, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em" }}>Qual</label>
                            <select value={relNumero} onChange={(e) => setRelNumero(parseInt(e.target.value))} style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "#fff" }}>
                              {Array.from({ length: relMaxNumero }).map((_, i) => (
                                <option key={i + 1} value={i + 1}>{i + 1}º</option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          <label style={{ fontSize: 10, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em" }}>Ano letivo</label>
                          <select value={relAno} onChange={(e) => setRelAno(parseInt(e.target.value))} style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "#fff" }}>
                            {[0, -1, -2].map((d) => {
                              const y = new Date().getFullYear() + d;
                              return <option key={y} value={y}>{y}</option>;
                            })}
                          </select>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          <label style={{ fontSize: 10, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em" }}>Formato</label>
                          <select value={relFormato} onChange={(e) => setRelFormato(e.target.value as "" | "topicos" | "texto")} style={{ padding: "6px 10px", borderRadius: 8, border: relFormato ? "1px solid var(--border)" : "1px solid #0B7A55", fontSize: 13, background: "#fff" }}>
                            <option value="" disabled>Escolha o formato…</option>
                            <option value="topicos">Tópicos (estruturado)</option>
                            <option value="texto">Texto corrido</option>
                          </select>
                        </div>
                        <div style={{ marginLeft: "auto", fontSize: 11, color: "var(--muted)" }}>
                          {relIntervalo.inicio.toLocaleDateString("pt-BR")} → {relIntervalo.fim.toLocaleDateString("pt-BR")}
                        </div>
                      </div>
                      <p>
                        A Sofia consolida <b>{regsDoPeriodo.length} registro(s)</b> do período
                        {anamneseResumo ? " e a anamnese" : ""} de {selected.name.split(" ")[0]} em um parecer pronto para exportar e assinar.
                      </p>
                      {(() => {
                        const peiSel = (peiByStudent[selected.id] || {}) as Record<string, unknown>;
                        const peiObjs = objetivosDoPei(peiSel);
                        const temPeiNaFicha = peiTemConteudo(peiSel as Partial<PEIData>);
                        const temPEI = temPeiNaFicha || !!peiDaSofiaDoAluno;
                        const temAnam = Boolean(anamneseResumo);
                        const temRegs = regsDoPeriodo.length > 0;
                        const items = [
                          { ok: temAnam, label: "Anamnese", detail: temAnam ? "eixos preenchidos" : "ainda não preenchida" },
                          { ok: temRegs, label: "Registros do período", detail: temRegs ? `${regsDoPeriodo.length} registro(s)` : "nenhum no período" },
                          { ok: temPEI, label: "PEI", detail: temPEI ? (peiObjs.length ? `${peiObjs.length} objetivo(s)` : temPeiNaFicha ? "preenchido" : "escrito com a Sofia") : "ainda não cadastrado" },
                        ];
                        return (
                          <div style={{ background: "#fff", border: "1px solid var(--border)", borderRadius: 10, padding: 12, margin: "10px 0", display: "flex", flexDirection: "column", gap: 8 }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".06em" }}>
                              Fontes que serão usadas no parecer
                            </div>
                            {items.map((it) => (
                              <div key={it.label} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
                                <span aria-hidden style={{
                                  width: 18, height: 18, borderRadius: 5, display: "inline-flex", alignItems: "center", justifyContent: "center",
                                  background: it.ok ? "#DCFCE7" : "#F3F4F6",
                                  color: it.ok ? "#166534" : "#9CA3AF",
                                  border: `1px solid ${it.ok ? "#86EFAC" : "#E5E7EB"}`,
                                  fontWeight: 800, fontSize: 12, lineHeight: 1, flexShrink: 0,
                                }}>{it.ok ? "✓" : "—"}</span>
                                <span style={{ minWidth: 0 }}>
                                  <b style={{ color: it.ok ? "var(--text)" : "var(--muted)" }}>{it.label}</b>
                                  <span style={{ color: "var(--muted)", fontSize: 12, marginLeft: 10, display: "inline-block" }}>· {it.detail}</span>
                                </span>
                              </div>
                            ))}
                            {!items.some((i) => i.ok) && (
                              <p style={{ fontSize: 11.5, color: "#B45309", margin: "4px 0 0" }}>
                                Preencha pelo menos uma fonte (anamnese, PEI ou registros) para gerar o parecer.
                              </p>
                            )}
                            {!temPEI && items.some((i) => i.ok) && (
                              <p style={{ fontSize: 11.5, color: "#B45309", margin: "4px 0 0", display: "flex", alignItems: "center", gap: 6 }}>
                                ⚠️ Este aluno não possui PEI salvo. O relatório será gerado com base na anamnese e nos registros disponíveis.{" "}
                                <button type="button" className="inc-btn-ghost" style={{ padding: "2px 8px", fontSize: 11 }} onClick={() => setPeiOpen(true)}>
                                  Criar PEI antes
                                </button>
                              </p>
                            )}
                            {temPEI && (
                              <p style={{ fontSize: 11.5, color: "#065F46", margin: "4px 0 0" }}>
                                📋 PEI do aluno será considerado pela Sofia ao gerar este relatório.
                              </p>
                            )}
                          </div>
                        );
                      })()}
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {(() => {
                          const peiSel = (peiByStudent[selected.id] || {}) as Record<string, unknown>;
                          const temPEI = peiTemConteudo(peiSel as Partial<PEIData>) || !!peiDaSofiaDoAluno;
                          const semDados = regsDoPeriodo.length === 0 && !anamneseResumo && !temPEI;
                          return (
                        <button
                          className="btn btn-primary bg-emerald-400 text-emerald-400"
                          onClick={handleGerarParecer}
                          disabled={gerandoParecer || semDados || !relFormato}
                          title={!relFormato ? "Escolha o formato (texto corrido ou estruturado) antes de gerar." : (semDados ? "Preencha a anamnese, o PEI ou adicione registros para gerar o parecer." : "")}
                        >
                          <Sparkles size={14} /> {gerandoParecer ? "Gerando…" : (parecerAtual ? "Regenerar com a Sofia" : "Gerar com a Sofia")}
                        </button>
                          );
                        })()}
                        {parecerAtual && (
                          <button className="inc-btn-ghost" onClick={() => setPreviewParecerOpen(true)}>
                            <FileText size={14} /> Pré-visualizar
                          </button>
                        )}
                        {parecerAtual && (
                          <button className="inc-btn-ghost" onClick={() => { startEditParecer(); setPreviewParecerOpen(true); }}>
                            <Pencil size={14} /> Editar
                          </button>
                        )}
                        {parecerAtual && (
                          <button className="inc-btn-ghost" onClick={exportarParecerWord}>
                            <FileDown size={14} /> Salvar em Word
                          </button>
                        )}
                        {parecerAtual && (
                          <button className="inc-btn-ghost" onClick={imprimirParecer}>
                            <Printer size={14} /> Imprimir / PDF
                          </button>
                        )}
                        {selected && (
                          <GerarRelatorioButton
                            defaultAlunoClientId={selected.id}
                            forcarTipo="pcd"
                            label="Novo editor de Relatório"
                          />
                        )}
                      </div>
                      {parecerAtual && (
                        <div style={{ marginTop: 14, padding: 14, background: "#fff", border: "1px solid var(--border)", borderRadius: 10, display: "flex", flexDirection: "column", gap: 10 }}>
                          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 8, rowGap: 2 }}>
                            <b style={{ fontFamily: "'Sora',serif", fontSize: 15 }}>{parecerAtual.titulo || "Parecer descritivo"}</b>
                            <span style={{ fontSize: 11, color: "var(--muted)" }}>
                              {parecerAtual.periodoLabel ? `${parecerAtual.periodoLabel} · ` : ""}Gerado em {parecerAtual.geradoEm}
                            </span>
                          </div>
                          {parecerAtual.peiConsiderado ? (
                            <div style={{ fontSize: 11.5, color: "#065F46", background: "#ECFDF5", border: "1px solid #A7F3D0", borderRadius: 6, padding: "6px 10px" }}>
                              ✅ PEI do aluno considerado na geração deste relatório
                              {parecerAtual.peiAtualizadoEm ? ` (versão de ${parecerAtual.peiAtualizadoEm})` : ""}.
                            </div>
                          ) : (
                            <div style={{ fontSize: 11.5, color: "#92400E", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 6, padding: "6px 10px" }}>
                              ⚠️ Gerado sem PEI cadastrado — para um relatório mais preciso, cadastre o PEI do aluno.
                            </div>
                          )}
                          {parecerAtual.formato === "texto" && parecerAtual.texto ? (
                            <div style={{ fontSize: 13, lineHeight: 1.6, textAlign: "justify" }}>
                              {parecerAtual.texto.split(/\n+/).map((p, i) => <p key={i} style={{ margin: "0 0 8px" }}>{p}</p>)}
                            </div>
                          ) : (
                            <>
                          {parecerAtual.resumo && <p style={{ margin: 0, fontSize: 13 }}>{parecerAtual.resumo}</p>}
                          {parecerAtual.pedagogico && (<div><b style={{ fontSize: 12 }}>Pedagógico</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAtual.pedagogico}</p></div>)}
                          {parecerAtual.comportamental && (<div><b style={{ fontSize: 12 }}>Comportamental</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAtual.comportamental}</p></div>)}
                          {parecerAtual.sensorial && (<div><b style={{ fontSize: 12 }}>Sensorial</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAtual.sensorial}</p></div>)}
                          {parecerAtual.familia && (<div><b style={{ fontSize: 12 }}>Família</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAtual.familia}</p></div>)}
                          {parecerAtual.avancos && parecerAtual.avancos.length > 0 && (
                            <div><b style={{ fontSize: 12 }}>Avanços</b>
                              <ul style={{ margin: "4px 0 0 18px", fontSize: 13 }}>{parecerAtual.avancos.map((a, i) => <li key={i}>{a}</li>)}</ul>
                            </div>
                          )}
                          {parecerAtual.desafios && parecerAtual.desafios.length > 0 && (
                            <div><b style={{ fontSize: 12 }}>Desafios</b>
                              <ul style={{ margin: "4px 0 0 18px", fontSize: 13 }}>{parecerAtual.desafios.map((a, i) => <li key={i}>{a}</li>)}</ul>
                            </div>
                          )}
                          {parecerAtual.encaminhamentos && parecerAtual.encaminhamentos.length > 0 && (
                            <div><b style={{ fontSize: 12 }}>Encaminhamentos</b>
                              <ul style={{ margin: "4px 0 0 18px", fontSize: 13 }}>{parecerAtual.encaminhamentos.map((a, i) => <li key={i}>{a}</li>)}</ul>
                            </div>
                          )}
                          {parecerAtual.comunicacao_familias && (
                            <div style={{ background: "var(--accent-soft)", padding: 10, borderRadius: 8 }}>
                              <b style={{ fontSize: 12 }}>Comunicação à família</b>
                              <p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAtual.comunicacao_familias}</p>
                            </div>
                          )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

              </>
            )}
          </div>
        </main>
      </div>

      {/* Tutorial */}
      <div className={"inc-modal-overlay" + (tutorialOpen ? " open" : "")} onClick={(e) => { if (e.target === e.currentTarget) setTutorialOpen(false); }}>
        <div className="inc-modal" style={{ maxWidth: 680 }}>
          <div className="inc-modal-bar" />
          <div className="inc-modal-head">
            <h2>Tutorial · Como usar a Inclusão</h2>
            <span className="meta">~3 min de leitura</span>
            <button className="inc-modal-close" onClick={() => setTutorialOpen(false)} aria-label="Fechar"><X size={16} /></button>
          </div>
          <div className="inc-modal-body plain">
            {TUTORIAL_STEPS.map((s, i) => (
              <div className="inc-tut-step" key={i}>
                <div className="inc-tut-num">{i + 1}</div>
                <div><b>{s.t}</b><p>{s.d}</p></div>
              </div>
            ))}
          </div>
          <div className="inc-modal-foot">
            <span className="legal">Pode chamar a Sofia a qualquer momento pelo botão verde com a estrela.</span>
            <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => setTutorialOpen(false)}>Entendi, começar</button>
          </div>
        </div>
      </div>

      {/* Adaptar aula */}
      <PlanoInclusaoModal
        open={adaptOpen}
        onClose={() => setAdaptOpen(false)}
        aluno={selected ? { id: selected.id, name: selected.name, diag: selected.diag, cid: selected.cid, anoEscolar: selected.anoEscolar, anoReferenciaPedagogico: selected.anoReferenciaPedagogico, turma: selected.turma } : null}
        anamneseResumo={anamneseResumo}
        peiResumo={peiResumoDoAberto}
        historico={studentPlans.slice(0, 6).map((p) => {
          const habs = (p.habilidades ?? []).map((h) => h.codigo).filter(Boolean).join(", ");
          return `${p.data ?? ""} — "${p.tema || p.disciplina || "atividade"}"${habs ? ` [${habs}]` : ""}`;
        })}
        diarioBordo={m6EntriesGlobal
          .filter((e) => !selected?.turma || e.turma === selected.turma)
          .slice(0, 8)
          .map((e) => ({ emoji: e.emoji, titulo: e.title, texto: e.text, tags: e.tags, data: e.date, turma: e.turma, atividadeTitulo: e.atividadeTitulo }))}
        onSaved={(novo) => {
          setPlansByStudent((all) => ({ ...all, [novo.alunoId]: [novo, ...(all[novo.alunoId] || [])] }));
        }}
      />

      {/* Atividades do período (bimestre/trimestre/semestre) */}
      <PlanoPeriodoModal
        open={periodoOpen}
        onClose={() => setPeriodoOpen(false)}
       aluno={selected ? { id: selected.id, name: selected.name, diag: selected.diag, cid: selected.cid, anoEscolar: selected.anoEscolar, anoReferenciaPedagogico: selected.anoReferenciaPedagogico, turma: selected.turma } : null}
        anamneseResumo={anamneseResumo}
        peiResumo={peiResumoDoAberto}
        onSavedMany={(novos) => {
          if (!novos.length) return;
          const aid = novos[0].alunoId;
          setPlansByStudent((all) => ({ ...all, [aid]: [...novos, ...(all[aid] || [])] }));
        }}
      />

      {/* Visualizar / editar plano salvo */}
      <PlanoInclusaoVisualizarModal
        open={!!viewingPlan}
        plano={viewingPlan}
        onClose={() => setViewPlanId(null)}
        onSave={(patch) => {
          if (viewPlanId) {
            updatePlan(viewPlanId, patch);
            toast.success("Plano atualizado");
          }
        }}
      />

      {/* Período do agendamento */}
      <div className={"inc-modal-overlay" + (agendarPeriodOpen ? " open" : "")} onClick={(e) => { if (e.target === e.currentTarget) setAgendarPeriodOpen(false); }}>
        <div className="inc-modal" style={{ maxWidth: 520 }}>
          <div className="inc-modal-bar" />
          <div className="inc-modal-head">
            <h2>Como distribuir as atividades?</h2>
            <span className="meta">{selecionadosCount} atividade(s) selecionada(s)</span>
            <button className="inc-modal-close" onClick={() => setAgendarPeriodOpen(false)} aria-label="Fechar"><X size={16} /></button>
          </div>
          <div className="inc-modal-body plain" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p style={{ fontSize: 13, color: "var(--muted)" }}>
              A Sofia distribui as atividades em dias úteis a partir de hoje, conforme o período escolhido.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {([
                { k: "dia", l: "Dia", d: "Todas no mesmo dia útil" },
                { k: "semana", l: "Semana", d: "Próximos 7 dias" },
                { k: "mes", l: "Mês", d: "Próximos 30 dias" },
                { k: "bimestre", l: "Bimestre", d: "Próximos 60 dias" },
                { k: "trimestre", l: "Trimestre", d: "Próximos 90 dias" },
                { k: "semestre", l: "Semestre", d: "Próximos 180 dias" },
                { k: "intervalo", l: "Intervalo de datas", d: "Você escolhe início e fim" },
              ] as Array<{ k: PeriodoAg; l: string; d: string }>).map((opt) => {
                const ativo = periodoAg === opt.k;
                return (
                  <button
                    key={opt.k}
                    type="button"
                    onClick={() => setPeriodoAg(opt.k)}
                    style={{
                      textAlign: "left", padding: "10px 12px", borderRadius: 9, cursor: "pointer",
                      border: ativo ? "2px solid var(--accent)" : "1px solid var(--border)",
                      background: ativo ? "var(--accent-soft)" : "#fff",
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{opt.l}</div>
                    <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{opt.d}</div>
                  </button>
                );
              })}
            </div>
            {periodoAg === "intervalo" && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 4 }}>
                <label style={{ fontSize: 12, color: "var(--muted)", display: "flex", flexDirection: "column", gap: 4 }}>
                  Início
                  <input type="date" value={intervaloIni} onChange={(e) => setIntervaloIni(e.target.value)} style={{ padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 8, fontFamily: "inherit", fontSize: 13 }} />
                </label>
                <label style={{ fontSize: 12, color: "var(--muted)", display: "flex", flexDirection: "column", gap: 4 }}>
                  Fim
                  <input type="date" value={intervaloFim} min={intervaloIni || undefined} onChange={(e) => setIntervaloFim(e.target.value)} style={{ padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 8, fontFamily: "inherit", fontSize: 13 }} />
                </label>
              </div>
            )}
          </div>
          <div style={{ padding: "12px 18px", borderTop: "1px solid var(--border)", display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button className="inc-btn-ghost" onClick={() => setAgendarPeriodOpen(false)}>Cancelar</button>
            <button
              className="btn btn-primary bg-emerald-400 text-emerald-400"
              onClick={agendarPlanos}
              disabled={agendando}
            >
              <Sparkles size={14} /> {agendando ? "Agendando…" : "Confirmar e agendar"}
            </button>
          </div>
        </div>
      </div>

      {/* PEI completo */}
      <PEIFormModal
        open={peiOpen}
        onClose={() => setPeiOpen(false)}
        aluno={selected ? {
          id: selected.id,
          name: selected.name,
          diag: selected.diag,
          cid: selected.cid,
          anoEscolar: selected.anoEscolar,
          anoReferencia: selected.anoReferenciaPedagogico,
          turma: selected.turma,
        } : null}
      />

      {/* Objetivos PEI atingidos */}
      {/* Pré-visualização do Parecer */}
      {selected && parecerAtual && (
        <div
          className={"inc-modal-overlay" + (previewParecerOpen ? " open" : "")}
          onClick={(e) => { if (e.target === e.currentTarget && !editandoParecer) setPreviewParecerOpen(false); }}
        >
          <div className="inc-modal" style={{ maxWidth: 860 }}>
            <div className="inc-modal-bar" />
            <div className="inc-modal-head">
              <div>
                <h2>{editandoParecer ? "Editando parecer" : "Pré-visualização do parecer"}</h2>
                <span className="meta" style={{ display: "block", marginTop: 4 }}>
                  {parecerAtual.periodoLabel || ""} · Formato: {parecerAtual.formato === "texto" ? "Texto corrido" : "Tópicos"}
                </span>
              </div>
              <button className="inc-modal-close" onClick={() => { cancelEditParecer(); setPreviewParecerOpen(false); }} aria-label="Fechar"><X size={16} /></button>
            </div>
            <div className="inc-modal-body" style={{ background: "#E5E7EB", padding: 20 }}>
              <div style={{
                background: "#fff",
                margin: "0 auto",
                maxWidth: 720,
                padding: "32px 36px",
                boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                fontFamily: "'DM Sans',Arial,sans-serif",
                color: "#14161F",
                fontSize: 13,
                lineHeight: 1.55,
              }}>
                <h1 style={{ fontSize: 22, margin: "0 0 6px", borderBottom: "2px solid #0B7A55", paddingBottom: 6 }}>
                  {parecerAtual.titulo || "Parecer descritivo"}
                </h1>
                <div style={{ fontSize: 11.5, color: "#6B7691", marginBottom: 14 }}>
                  <b>Aluno(a):</b> {selected.name} · {selected.anoEscolar || ""} · {selected.turma || ""}<br />
                  <b>Diagnóstico:</b> {selected.diag || "—"} {selected.cid ? `· ${selected.cid}` : ""}<br />
                  <b>Período:</b> {parecerAtual.periodoLabel || ""} · <b>Gerado em:</b> {parecerAtual.geradoEm || ""}
                </div>
                {editandoParecer && parecerDraft ? (
                  (() => {
                    const upd = (patch: Partial<Parecer>) => setParecerDraft((d) => d ? { ...d, ...patch } : d);
                    const updList = (key: "avancos" | "desafios" | "encaminhamentos") => (v: string) =>
                      upd({ [key]: v.split("\n").map((s) => s.trim()).filter(Boolean) } as Partial<Parecer>);
                    if (parecerDraft.formato === "texto") {
                      return (
                        <textarea
                          value={parecerDraft.texto || ""}
                          onChange={(e) => upd({ texto: e.target.value })}
                          rows={18}
                          style={estiloDoCampoDoParecer}
                          placeholder="Texto corrido do parecer…"
                        />
                      );
                    }
                    return (
                      <>
                        <CampoDoParecer title="Resumo" value={parecerDraft.resumo || ""} onChange={(v) => upd({ resumo: v })} rows={2} />
                        <CampoDoParecer title="Pedagógico" value={parecerDraft.pedagogico || ""} onChange={(v) => upd({ pedagogico: v })} />
                        <CampoDoParecer title="Comportamental" value={parecerDraft.comportamental || ""} onChange={(v) => upd({ comportamental: v })} />
                        <CampoDoParecer title="Sensorial" value={parecerDraft.sensorial || ""} onChange={(v) => upd({ sensorial: v })} />
                        <CampoDoParecer title="Família" value={parecerDraft.familia || ""} onChange={(v) => upd({ familia: v })} />
                        <CampoDoParecer title="Avanços (1 por linha)" value={(parecerDraft.avancos || []).join("\n")} onChange={updList("avancos")} rows={4} />
                        <CampoDoParecer title="Desafios (1 por linha)" value={(parecerDraft.desafios || []).join("\n")} onChange={updList("desafios")} rows={3} />
                        <CampoDoParecer title="Encaminhamentos (1 por linha)" value={(parecerDraft.encaminhamentos || []).join("\n")} onChange={updList("encaminhamentos")} rows={4} />
                        <CampoDoParecer title="Comunicação à família" value={parecerDraft.comunicacao_familias || ""} onChange={(v) => upd({ comunicacao_familias: v })} rows={3} />
                      </>
                    );
                  })()
                ) : parecerAtual.formato === "texto" && parecerAtual.texto ? (
                  <div style={{ textAlign: "justify" }}>
                    {parecerAtual.texto.split(/\n+/).map((p, i) => (
                      <p key={i} style={{ margin: "0 0 10px" }}>{p}</p>
                    ))}
                  </div>
                ) : (
                  <>
                    {parecerAtual.resumo && <p><b>Resumo:</b> {parecerAtual.resumo}</p>}
                    {([
                      ["Pedagógico", parecerAtual.pedagogico],
                      ["Comportamental", parecerAtual.comportamental],
                      ["Sensorial", parecerAtual.sensorial],
                      ["Família", parecerAtual.familia],
                    ] as Array<[string, string | undefined]>).map(([t, c]) => c ? (
                      <div key={t}>
                        <h3 style={{ fontSize: 12.5, margin: "14px 0 4px", color: "#0B7A55", textTransform: "uppercase", letterSpacing: ".05em" }}>{t}</h3>
                        <p style={{ margin: 0 }}>{c}</p>
                      </div>
                    ) : null)}
                    {([
                      ["Avanços", parecerAtual.avancos],
                      ["Desafios", parecerAtual.desafios],
                      ["Encaminhamentos", parecerAtual.encaminhamentos],
                    ] as Array<[string, string[] | undefined]>).map(([t, arr]) => arr && arr.length ? (
                      <div key={t}>
                        <h3 style={{ fontSize: 12.5, margin: "14px 0 4px", color: "#0B7A55", textTransform: "uppercase", letterSpacing: ".05em" }}>{t}</h3>
                        <ul style={{ margin: "4px 0 0 18px" }}>
                          {arr.map((a, i) => <li key={i}>{a}</li>)}
                        </ul>
                      </div>
                    ) : null)}
                    {parecerAtual.comunicacao_familias && (
                      <div>
                        <h3 style={{ fontSize: 12.5, margin: "14px 0 4px", color: "#0B7A55", textTransform: "uppercase", letterSpacing: ".05em" }}>Comunicação à família</h3>
                        <p style={{ margin: 0 }}>{parecerAtual.comunicacao_familias}</p>
                      </div>
                    )}
                  </>
                )}
                <div style={{ marginTop: 28, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
                  <div style={{ borderTop: "1px solid #333", paddingTop: 4, fontSize: 10.5, textAlign: "center" }}>Professor(a) regente</div>
                  <div style={{ borderTop: "1px solid #333", paddingTop: 4, fontSize: 10.5, textAlign: "center" }}>Coordenação pedagógica</div>
                </div>
                <div style={{ marginTop: 18, fontSize: 10, color: "#6B7691", borderTop: "1px dashed #ccc", paddingTop: 6 }}>
                  {fraseLegalInclusao(selected)}
                </div>
              </div>
            </div>
            <div className="inc-modal-foot" style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
              {editandoParecer ? (
                <>
                  <button className="inc-btn-ghost" onClick={cancelEditParecer}>Cancelar</button>
                  <button className="btn btn-primary bg-emerald-400 text-emerald-400" data-ajuste="relatorio_de_inclusao.salvar_edicao" onClick={saveEditParecer}>
                    <Save size={14} /> Salvar alterações
                  </button>
                </>
              ) : (
                <>
                  <button className="inc-btn-ghost" onClick={() => { cancelEditParecer(); setPreviewParecerOpen(false); }}>Fechar</button>
                  <button className="inc-btn-ghost" onClick={startEditParecer}>
                    <Pencil size={14} /> Editar
                  </button>
                  <button className="inc-btn-ghost" onClick={exportarParecerWord}>
                    <FileDown size={14} /> Salvar em Word
                  </button>
                  <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => { setPreviewParecerOpen(false); imprimirParecer(); }}>
                    <Printer size={14} /> Imprimir / PDF
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {selected && (() => {
        const STATUS_OPTS: Array<{ v: string; l: string; color: string }> = [
          { v: "a_fazer", l: "A fazer", color: "#6B7280" },
          { v: "em_construcao", l: "Em construção", color: "#B45309" },
          { v: "realizado", l: "Realizado", color: "#166534" },
        ];
        const PRAZO_LBL: Record<string, string> = { curto: "Curto prazo", medio: "Médio prazo", longo: "Longo prazo" };
        const peiSel = (peiByStudent[selected.id] || {}) as Record<string, unknown>;
        const objs = objetivosDoPei(peiSel);
        const atingidos = objs.filter((o) => objetivoConcluido(o.status)).length;
        const setStatus = (id: string, status: string) => {
          setPeiByStudent((all) => {
            const cur = (all[selected.id] || {}) as Record<string, unknown>;
            // Grava o status na fonte correta: metasCurtoPrazo (formulário atual)
            // ou objetivos[] (legado), conforme onde o objetivo existe.
            const metas = (Array.isArray(cur.metasCurtoPrazo) ? cur.metasCurtoPrazo : []) as Array<Record<string, unknown>>;
            if (metas.some((m) => String(m.id) === id)) {
              const nextMetas = metas.map((m) => (String(m.id) === id ? { ...m, status } : m));
              return { ...all, [selected.id]: { ...cur, metasCurtoPrazo: nextMetas, atualizadoEm: new Date().toISOString() } };
            }
            const legado = (Array.isArray(cur.objetivos) ? cur.objetivos : []) as Array<Record<string, unknown>>;
            const nextLeg = legado.map((o) => (String(o.id) === id ? { ...o, status } : o));
            return { ...all, [selected.id]: { ...cur, objetivos: nextLeg, atualizadoEm: new Date().toISOString() } };
          });
        };
        return (
          <div
            className={"inc-modal-overlay" + (objetivosModalOpen ? " open" : "")}
            onClick={(e) => { if (e.target === e.currentTarget) setObjetivosModalOpen(false); }}
          >
            <div className="inc-modal" style={{ maxWidth: 720 }}>
              <div className="inc-modal-bar" />
              <div className="inc-modal-head">
                <div>
                  <h2>Objetivos do PEI · {selected.name}</h2>
                  <span className="meta" style={{ display: "block", marginTop: 4 }}>
                    {atingidos} de {objs.length} realizado(s) · {leisCurtoInclusao(selected)}
                  </span>
                </div>
                <button className="inc-modal-close" onClick={() => setObjetivosModalOpen(false)} aria-label="Fechar"><X size={16} /></button>
              </div>
              <div className="inc-modal-body" style={{ background: "var(--bg)" }}>
                {objs.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "24px 12px" }}>
                    <p style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>
                      Nenhum objetivo cadastrado no PEI ainda. Abra o PEI para definir metas pedagógicas individualizadas.
                    </p>
                    <button className="btn btn-primary bg-emerald-400 text-emerald-400" onClick={() => { setObjetivosModalOpen(false); setPeiOpen(true); }}>
                      <FileText size={14} /> Abrir PEI
                    </button>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {objs.map((o, i) => {
                      const st = STATUS_OPTS.find((s) => s.v === o.status) || STATUS_OPTS[0];
                      return (
                        <div key={o.id} style={{ background: "#fff", border: "1px solid var(--border)", borderRadius: 10, padding: 12 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                            <span style={{ fontSize: 10, fontWeight: 800, padding: "2px 7px", borderRadius: 999, background: "#E9F0FF", color: "#1F4FB8" }}>#{i + 1}</span>
                            {o.prazo && (
                              <span style={{ fontSize: 10, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em" }}>
                                {PRAZO_LBL[o.prazo] || o.prazo}
                              </span>
                            )}
                            <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: st.color, padding: "3px 8px", borderRadius: 999, background: `${st.color}15` }}>
                              ● {st.l}
                            </span>
                          </div>
                          <p style={{ fontSize: 13, margin: "0 0 8px", color: "var(--text)" }}>{o.texto || <i style={{ color: "var(--muted)" }}>(sem descrição)</i>}</p>
                          {o.criterios && (
                            <p style={{ fontSize: 11.5, margin: "0 0 8px", color: "var(--muted)" }}>
                              <b>Critérios:</b> {o.criterios}
                            </p>
                          )}
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                            {STATUS_OPTS.map((s) => (
                              <button
                                key={s.v}
                                type="button"
                                onClick={() => setStatus(o.id, s.v)}
                                style={{
                                  fontSize: 11, padding: "4px 10px", borderRadius: 999,
                                  border: o.status === s.v ? `1.5px solid ${s.color}` : "1px solid var(--border)",
                                  background: o.status === s.v ? `${s.color}18` : "#fff",
                                  color: o.status === s.v ? s.color : "var(--text)",
                                  cursor: "pointer", fontWeight: o.status === s.v ? 700 : 500,
                                }}
                              >
                                {s.l}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="inc-modal-foot">
                <span className="legal">Status sincronizado com o PEI</span>
                <button className="inc-btn-ghost" onClick={() => { setObjetivosModalOpen(false); setPeiOpen(true); }}>
                  <FileText size={14} /> Editar no PEI
                </button>
                <button className="btn btn-primary" onClick={() => setObjetivosModalOpen(false)}>Fechar</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Anamnese: Imprimir */}
      <div className={"inc-modal-overlay" + (anamPrintOpen ? " open" : "")} onClick={(e) => { if (e.target === e.currentTarget) setAnamPrintOpen(false); }}>
        <div className="inc-modal" style={{ maxWidth: 880 }}>
          <div className="inc-modal-bar" />
          <div className="inc-modal-head">
            <h2>Anamnese · {selected?.name || ""}</h2>
            <span className="meta">{selected?.anoEscolar || ""}<br />{selected?.turma || ""}</span>
            <button className="inc-modal-close" onClick={() => setAnamPrintOpen(false)} aria-label="Fechar"><X size={16} /></button>
          </div>
          <div className="inc-modal-body">
            <div style={{ display:"flex", gap:6, marginBottom:12, justifyContent:"center" }}>
              <button
                className={"reg-filter" + (anamPrintMode === "completo" ? " active" : "")}
                onClick={() => setAnamPrintMode("completo")}
              >Documento completo</button>
              <button
                className={"reg-filter" + (anamPrintMode === "preenchido" ? " active" : "")}
                onClick={() => setAnamPrintMode("preenchido")}
              >Apenas preenchidos</button>
            </div>
            <div id="anam-print-area">
              <div className="inc-a4">
                <div className="inc-a4-head">
                  <div className="center">
                    <b>Documento de Anamnese Pedagógica</b>
                    <span>AgilizaProf · Educação Inclusiva<br />{leisCurtoInclusao(selected)} · BNCC</span>
                  </div>
                  <div className="stamp">PROTOCOLO<br />#ANAM-{(selected?.id || "").slice(-6).toUpperCase()}<br />{new Date().toLocaleDateString("pt-BR")}</div>
                </div>
                <h1>Anamnese Pedagógica</h1>
                <div className="ident">
                  <span><b>Educando:</b> {selected?.name || "—"}</span>
                  <span><b>Idade:</b> {selected?.age || "—"}</span>
                  <span><b>Ano escolar:</b> {selected?.anoEscolar || "—"}</span>
                  <span><b>Turma:</b> {selected?.turma || "—"}</span>
                  <span><b>Diagnóstico:</b> {selected?.diag || "—"}</span>
                  <span><b>{selected?.cid || "—"}</b></span>
                  <span style={{ gridColumn: "1 / -1" }}><b>AEE:</b> {selected?.aee || "—"}</span>
                </div>
                {anamData.map((e) => {
                  const itemsToShow = anamPrintMode === "completo"
                    ? e.items
                    : e.items.filter((i) => i.s !== "naoObservado");
                  const obsToShow = (e.obs || "").trim();
                  if (anamPrintMode === "preenchido" && itemsToShow.length === 0 && !obsToShow) return null;
                  return (
                    <div key={e.l}>
                      <h2>{e.l}</h2>
                      {itemsToShow.length > 0 ? (
                        <ul>
                          {itemsToShow.map((it, idx) => (
                            <li key={idx}><b>{ANAM_STATUS_LABEL[it.s]}:</b> {it.d}</li>
                          ))}
                        </ul>
                      ) : (
                        anamPrintMode === "completo" && <p style={{ fontStyle:"italic", color:"#555" }}>Nenhum descritor avaliado.</p>
                      )}
                      {obsToShow ? (
                        <p><b>Observações:</b> {obsToShow}</p>
                      ) : (
                        anamPrintMode === "completo" && <p style={{ fontStyle:"italic", color:"#555" }}><b>Observações:</b> ____________________________________________</p>
                      )}
                    </div>
                  );
                })}
                <div style={{ marginTop: 32, display:"grid", gridTemplateColumns:"1fr 1fr", gap: 40, fontFamily:"'DM Sans',sans-serif", fontSize:12 }}>
                  <div style={{ borderTop:"1px solid #000", paddingTop:6, textAlign:"center" }}>Professor(a) responsável</div>
                  <div style={{ borderTop:"1px solid #000", paddingTop:6, textAlign:"center" }}>Coordenação pedagógica</div>
                </div>
              </div>
            </div>
          </div>
          <div className="inc-modal-foot">
            <span className="legal">{anamPrintMode === "completo" ? "Mostrando todos os eixos (inclusive não preenchidos)." : "Mostrando apenas o que foi preenchido."}</span>
            <button className="inc-btn-ghost" onClick={() => setAnamPrintOpen(false)}>Fechar</button>
            <button
              className="btn btn-secondary"
              onClick={async () => {
                const data = buildAnamneseDocData(selected, anamData, anamPrintMode);
                await downloadAnamneseDocx(data);
                anotarSaida("word", "anamnese");
              }}
            ><FileText size={14} /> Word (.docx)</button>
            <button
              className="btn btn-primary bg-emerald-400 text-emerald-400"
              onClick={() => {
                const data = buildAnamneseDocData(selected, anamData, anamPrintMode);
                printAnamneseDocument(data);
                anotarSaida("impressao", "anamnese");
              }}
            ><Printer size={14} /> Imprimir / PDF</button>
          </div>
        </div>
      </div>

      {/* Cadastrar aluno */}
      <div className={"inc-modal-overlay" + (newStudentOpen ? " open" : "")} onClick={(e) => { if (e.target === e.currentTarget) fecharModalAluno(); }}>
        <div className="inc-modal" style={{ maxWidth: 560 }}>
          <div className="inc-modal-bar" />
          <div className="inc-modal-head">
            <h2>
              {editingStudentId && saidaDoAluno && alunoEmEdicao
                ? `Tirar ${alunoEmEdicao.name.split(" ")[0]} da Inclusão ou apagar`
                : editingStudentId ? "Editar dados do aluno" : "Cadastrar novo aluno"}
            </h2>
            <button className="inc-modal-close" onClick={fecharModalAluno} aria-label="Fechar"><X size={16} /></button>
          </div>
          {editingStudentId && saidaDoAluno && alunoEmEdicao ? (() => {
            const primeiro = alunoEmEdicao.name.split(" ")[0];
            const naTurma = alunoEmEdicao.turma && alunoEmEdicao.turma !== "Sem turma" ? `turma ${alunoEmEdicao.turma}` : "sua lista de alunos";
            return (
              <div className="inc-modal-body plain inc-saidas">
                <p className="inc-saidas-intro">O que você quer fazer com <b>{alunoEmEdicao.name}</b>?</p>
                <section className="inc-saida" aria-labelledby="inc-saida-tirar">
                  <h3 id="inc-saida-tirar">Tirar da Inclusão</h3>
                  <p>
                    {primeiro} deixa de aparecer na Inclusão e continua na {naTurma}. A ficha (anamnese, PEI, planos,
                    registros e relatório) fica guardada e volta se {primeiro} entrar de novo na Inclusão.
                  </p>
                  <p className="mu">O diagnóstico, o CID e o AEE saem do cadastro. Se {primeiro} voltar, é só informar de novo.</p>
                  <button type="button" className="btn btn-secondary" onClick={() => void tirarAlunoDaInclusao()} disabled={savingStudent}>
                    Tirar da Inclusão
                  </button>
                </section>
                <section className="inc-saida perigo" aria-labelledby="inc-saida-apagar">
                  <h3 id="inc-saida-apagar">Apagar o aluno</h3>
                  <p>
                    {primeiro} sai de todas as telas do app, e a ficha da Inclusão é apagada: anamnese, PEI, planos,
                    registros e relatório. Não dá para desfazer.
                  </p>
                  <p className="mu">Os PEIs escritos com a Sofia não são apagados: continuam na página PEI / PDI.</p>
                  {saidaDoAluno === "confirmar" ? (
                    <div className="inc-saida-confirma">
                      <p><b>Tem certeza?</b> Depois de apagar, não dá para trazer {alunoEmEdicao.name} de volta.</p>
                      <div className="inc-saida-botoes">
                        <button type="button" className="btn inc-btn-perigo" onClick={() => void apagarAlunoDeVez()} disabled={savingStudent} aria-busy={savingStudent}>
                          {savingStudent ? "Apagando…" : `Sim, apagar ${alunoEmEdicao.name}`}
                        </button>
                        <button type="button" className="inc-btn-ghost" onClick={() => setSaidaDoAluno("escolher")} disabled={savingStudent}>
                          Não apagar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" className="inc-btn-ghost" onClick={() => setSaidaDoAluno("confirmar")} disabled={savingStudent}>
                      Apagar o aluno
                    </button>
                  )}
                </section>
                <div>
                  <button type="button" className="inc-btn-ghost" onClick={() => setSaidaDoAluno(null)} disabled={savingStudent}>
                    <ArrowLeft size={13} /> Voltar
                  </button>
                </div>
              </div>
            );
          })() : (
          <form className="inc-modal-body plain" onSubmit={handleSaveStudent} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={{ fontSize: 12, fontWeight: 700 }}>Nome completo
              <input required value={nsName} onChange={(e) => setNsName(e.target.value)} style={{ width: "100%", padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8, marginTop: 4 }} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>Ano escolar
              <select
                value={nsAnoEscolar}
                onChange={(e) => setNsAnoEscolar(e.target.value)}
                style={{ width: "100%", padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8, marginTop: 4, background: "#fff", fontFamily: "inherit", fontSize: 13 }}
              >
                <option value="">Não informado</option>
                <option value="Educação Infantil">Educação Infantil</option>
                <option value="1º Ano EF">1º Ano · Ensino Fundamental</option>
                <option value="2º Ano EF">2º Ano · Ensino Fundamental</option>
                <option value="3º Ano EF">3º Ano · Ensino Fundamental</option>
                <option value="4º Ano EF">4º Ano · Ensino Fundamental</option>
                <option value="5º Ano EF">5º Ano · Ensino Fundamental</option>
                <option value="6º Ano EF">6º Ano · Ensino Fundamental</option>
                <option value="7º Ano EF">7º Ano · Ensino Fundamental</option>
                <option value="8º Ano EF">8º Ano · Ensino Fundamental</option>
                <option value="9º Ano EF">9º Ano · Ensino Fundamental</option>
                <option value="1ª Série EM">1ª Série · Ensino Médio</option>
                <option value="2ª Série EM">2ª Série · Ensino Médio</option>
                <option value="3ª Série EM">3ª Série · Ensino Médio</option>
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>Turma
              <input
                value={nsTurma}
                onChange={(e) => setNsTurma(e.target.value)}
                list="inc-turmas-cadastradas"
                style={{ width: "100%", padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8, marginTop: 4 }}
                placeholder={turmasCadastradas.length > 0 ? "Selecione ou digite uma turma" : "Ex.: 2º Ano A"}
              />
              <datalist id="inc-turmas-cadastradas">
                {turmasCadastradas.map((t) => (
                  <option key={t.id} value={t.name}>
                    {[t.school, t.grade, t.shift].filter(Boolean).join(" · ")}
                  </option>
                ))}
              </datalist>
            </label>
            <div style={{ fontSize: 12, fontWeight: 700 }}>Diagnóstico / CID <span style={{ fontWeight: 400, color: "var(--muted)" }}>(pode adicionar mais de um)</span>
              <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                <select
                  value={nsCidPick}
                  onChange={(e) => setNsCidPick(e.target.value)}
                  style={{ flex: 1, minWidth: 0, padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8, background: "#fff", fontFamily: "inherit", fontSize: 13 }}
                >
                  <option value="nao_informado">Selecione um CID…</option>
                  {CID_OPTIONS.filter((o) => o.value !== "nao_informado" && !nsCids.includes(o.value)).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.cid && o.cid !== "—" ? `${o.label} · CID ${o.cid}` : o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (nsCidPick && nsCidPick !== "nao_informado" && !nsCids.includes(nsCidPick)) {
                      setNsCids((prev) => [...prev, nsCidPick]);
                      setNsCidPick("nao_informado");
                    }
                  }}
                  disabled={!nsCidPick || nsCidPick === "nao_informado"}
                  style={{ padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8, background: "var(--cream, #F2FAF6)", fontWeight: 700, fontSize: 12, cursor: nsCidPick && nsCidPick !== "nao_informado" ? "pointer" : "not-allowed", whiteSpace: "nowrap" }}
                >
                  ＋ Adicionar
                </button>
              </div>
              {nsCids.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                  {nsCids.map((v) => {
                    const o = CID_OPTIONS.find((c) => c.value === v);
                    if (!o) return null;
                    const labelShort = o.label.split(" — ")[0];
                    const code = o.cid && o.cid !== "—" ? ` · ${o.cid}` : "";
                    return (
                      <span key={v} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 8px 4px 10px", background: "var(--cream, #F2FAF6)", border: "1px solid var(--border)", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                        {labelShort}{code}
                        <button
                          type="button"
                          aria-label={`Remover ${labelShort}`}
                          onClick={() => setNsCids((prev) => prev.filter((x) => x !== v))}
                          style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--muted)", fontSize: 14, lineHeight: 1, padding: 0 }}
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
            <label style={{ fontSize: 12, fontWeight: 700 }}>AEE — frequência semanal <span style={{ fontWeight: 400, color: "var(--muted)" }}>(opcional)</span>
              <select
                value={nsAeeDays}
                onChange={(e) => setNsAeeDays(e.target.value)}
                style={{ width: "100%", padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8, marginTop: 4, background: "#fff", fontFamily: "inherit", fontSize: 13 }}
              >
                <option value="">Não informado</option>
                <option value="1">1 dia por semana</option>
                <option value="2">2 dias por semana</option>
                <option value="3">3 dias por semana</option>
                <option value="4">4 dias por semana</option>
                <option value="5">5 dias por semana</option>
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>Mediadora <span style={{ fontWeight: 400, color: "var(--muted)" }}>(opcional)</span>
              <input
                value={nsMediadora}
                onChange={(e) => setNsMediadora(e.target.value)}
                placeholder="Nome da mediadora"
                style={{ width: "100%", padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8, marginTop: 4 }}
              />
            </label>
            {alunoDaTurma && (
              <p role="status" style={{ margin: 0, padding: "10px 12px", borderRadius: 8, background: "var(--cream, #F2FAF6)", border: "1px solid var(--border)", fontSize: 12.5, lineHeight: 1.45 }}>
                <b>{alunoDaTurma.name}</b> já está na {alunoDaTurma.turma && alunoDaTurma.turma !== "Sem turma" ? `turma ${alunoDaTurma.turma}` : "sua lista de alunos"}, fora da Inclusão.
                {" "}Ao salvar, {alunoDaTurma.name.split(" ")[0]} entra na Inclusão{alunoDaTurma.turma && alunoDaTurma.turma !== "Sem turma" ? " e continua nessa turma" : ""}, sem virar um aluno repetido.
              </p>
            )}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 6 }}>
              {editingStudentId && (
                <button type="button" className="inc-btn-ghost" style={{ marginRight: "auto" }} onClick={() => setSaidaDoAluno("escolher")}>
                  Tirar da Inclusão ou apagar
                </button>
              )}
              <button type="button" className="inc-btn-ghost" onClick={fecharModalAluno}>Cancelar</button>
              <button type="submit" className="btn btn-primary bg-emerald-400 text-emerald-400" disabled={savingStudent} aria-busy={savingStudent}>
                {savingStudent ? "Salvando…" : (editingStudentId ? "Salvar alterações" : alunoDaTurma ? "Trazer para a Inclusão" : "Salvar aluno")}
              </button>
            </div>
          </form>
          )}
        </div>
      </div>

      {/* Novo registro */}
      <div className={"inc-modal-overlay" + (regModalOpen ? " open" : "")} onClick={(e) => { if (e.target === e.currentTarget) setRegModalOpen(false); }}>
        <div className="inc-modal" style={{ maxWidth: 600 }}>
          <div className="inc-modal-bar" />
          <div className="inc-modal-head">
            <h2>Novo registro {selected ? "· " + selected.name : ""}</h2>
            <button className="inc-modal-close" onClick={() => setRegModalOpen(false)} aria-label="Fechar"><X size={16} /></button>
          </div>
          <form className="inc-modal-body plain" onSubmit={handleSaveReg} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <p style={{ fontSize: 12, color: "var(--muted)", margin: 0 }}>
              Marque opções e/ou escreva em quantas categorias quiser. Ao salvar, cada item marcado vira um registro próprio.
            </p>
            {(["ped","com","sen","fam"] as RegCat[]).map((k) => {
              const body = nrBodies[k] || "";
              const norm = body.split(/\.\s+/).map((p) => p.replace(/\.$/, "").trim()).filter(Boolean);
              return (
                <div key={k} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 12, background: "#fff", display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <b style={{ fontSize: 13 }}>{REG_CAT_LABEL[k]}</b>
                    {body.trim() && <span style={{ fontSize: 11, color: "var(--accent)", fontWeight: 700 }}>● selecionado</span>}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {REG_QUICK[k].map((s) => {
                      const sel = norm.includes(s.replace(/\.$/, "").trim());
                      return (
                        <button
                          type="button"
                          key={s}
                          onClick={() => toggleQuick(k, s)}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 8,
                            border: sel ? "1px solid var(--accent)" : "1px solid var(--border)",
                            background: sel ? "var(--accent)" : "#fff",
                            color: sel ? "#fff" : "var(--text)",
                            fontSize: 12,
                            cursor: "pointer",
                            textAlign: "left",
                            fontWeight: sel ? 600 : 400,
                          }}
                        >{sel ? "✓ " : "+ "}{s}</button>
                      );
                    })}
                  </div>
                  <textarea
                    value={body}
                    onChange={(e) => setNrBodies((prev) => ({ ...prev, [k]: e.target.value }))}
                    rows={2}
                    placeholder={`Descrição livre para ${REG_CAT_LABEL[k]} (opcional)…`}
                    style={{ width: "100%", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 8, fontFamily: "inherit", fontSize: 12.5, resize: "vertical" }}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
                    <BotaoDitado onTexto={(t) => setNrBodies((prev) => ({ ...prev, [k]: juntarDitado(prev[k] || "", t) }))} />
                  </div>
                </div>
              );
            })}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 6 }}>
              <button type="button" className="inc-btn-ghost" onClick={() => setRegModalOpen(false)}>Cancelar</button>
              <button
                type="submit"
                className="btn btn-primary bg-emerald-400 text-emerald-400"
                disabled={!(["ped","com","sen","fam"] as RegCat[]).some((c) => (nrBodies[c] || "").trim())}
              ><Plus size={14} /> Salvar registros</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

const estiloDoCampoDoParecer: React.CSSProperties = { width: "100%", border: "1px solid var(--border)", borderRadius: 6, padding: 8, fontFamily: "inherit", fontSize: 13, lineHeight: 1.5, color: "#14161F", resize: "vertical" };

/**
 * Uma parte do parecer em tópicos, para editar. Fica fora da página de
 * propósito: definida lá dentro, ela era recriada a cada letra digitada e o
 * cursor saía da caixa.
 */
function CampoDoParecer({ title, value, onChange, rows = 3 }: { title: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <div style={{ marginTop: 12 }}>
      <h3 style={{ fontSize: 12.5, margin: "0 0 4px", color: "#0B7A55", textTransform: "uppercase", letterSpacing: ".05em" }}>{title}</h3>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={rows} style={estiloDoCampoDoParecer} />
    </div>
  );
}

function FilterPopover({
  options,
  selected,
  onToggle,
  onClear,
  onClose,
  emptyLabel,
}: {
  options: string[];
  selected: string[];
  onToggle: (v: string) => void;
  onClear: () => void;
  onClose: () => void;
  emptyLabel: string;
}) {
  return (
    <>
      <div
        onClick={onClose}
        style={{ position: "fixed", inset: 0, zIndex: 40 }}
      />
      <div
        role="menu"
        style={{
          position: "absolute",
          top: "calc(100% + 6px)",
          left: 0,
          zIndex: 50,
          minWidth: 240,
          maxHeight: 320,
          overflowY: "auto",
          background: "#fff",
          border: "1px solid var(--border, #E5E7EB)",
          borderRadius: 10,
          boxShadow: "0 12px 30px rgba(15,23,42,.12)",
          padding: 8,
        }}
      >
        {options.length === 0 ? (
          <div style={{ padding: "10px 8px", fontSize: 12.5, color: "var(--muted, #64748B)" }}>{emptyLabel}</div>
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 6px 8px", borderBottom: "1px solid #F1F5F9", marginBottom: 4 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--muted, #64748B)", textTransform: "uppercase", letterSpacing: ".04em" }}>
                {selected.length} selecionado{selected.length === 1 ? "" : "s"}
              </span>
              <button
                type="button"
                onClick={onClear}
                style={{ fontSize: 11.5, color: "var(--orange, #0B7A55)", fontWeight: 600 }}
              >
                Limpar
              </button>
            </div>
            {options.map((opt) => {
              const checked = selected.includes(opt);
              return (
                <label
                  key={opt}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "7px 8px",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 13,
                    background: checked ? "#E8F6EF" : "transparent",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(opt)}
                  />
                  <span>{opt}</span>
                </label>
              );
            })}
          </>
        )}
      </div>
    </>
  );
}
