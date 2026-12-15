import { BotaoDitado, juntarDitado } from "@/components/shared/BotaoDitado";
import { nomeProprio } from "@/lib/alunos/colarLista";
import { ColarAlunos } from "@/components/shared/ColarAlunos";
import { peiPdiPorAluno, resumoPeiPdi, type LinhaPeiPdi } from "@/lib/pei/resumoPeiPdi";
import {
  areaDaRubrica,
  lerResultados,
  provasDoAluno,
  somarProvas,
  statusPelaProva,
  textoDiario,
  textoProvas,
  type EntradaDiario,
  type ResultadoProva,
} from "@/lib/pareceres/evidencias";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { PainelNav, painelTokensCss } from "@/components/painel/PainelNav";
import { painelCss } from "@/pages/relatoriosPainelCss";
import { EmptyState, emptyStateCss } from "@/components/EmptyState";
import { useUser } from "@/lib/mockData";
import { useSofiaContext } from "@/lib/sofia/sofiaContext";
import { useSofia } from "@/components/sofia/SofiaProvider";
import { usePersistentState } from "@/lib/persist/usePersistentState";
import { resumoDoAluno, useAlfaDados } from "@/lib/alfabetizacao/store";
import { useEiMode } from "@/lib/ei/useEiMode";
import { useInclusaoStudents } from "@/hooks/useInclusaoStudents";
import { useDashClasses } from "@/hooks/useDashLegacyData";
import { Skeleton } from "@/components/ui/skeleton";
import { descricaoDoc } from "@/lib/creditos/consume";
import { acumularTempo } from "@/lib/tempo/acumular";
import { useTempoEconomizado } from "@/lib/tempo/useTempoEconomizado";
import { useCreditosGate } from "@/lib/creditos/CreditosGate";
import { CUSTOS } from "@/lib/creditos/policy";
import { isEducacaoInfantilGrade, EI_GRADE_LABELS, formatTurmaGrade } from "@/lib/turmaGrade";
import { inferirNivelEnsino } from "@/lib/sofia/nivelEnsino";
import {
  Search, Star, Sparkles, ArrowRight, PlayCircle, Clock, Edit3,
  CheckCircle2, FileText, Users, Calendar, Filter, ChevronDown, MoreHorizontal,
  MessageSquare, Download, Copy, X, ClipboardList, UserPlus, RefreshCw, Trash2, Settings,
  ChevronLeft, ChevronRight,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { invocarIA, mensagemAmigavel, temTexto, ErroIA } from "@/lib/sofia/invocarIA";
import { useCurriculoMunicipal } from "@/hooks/useCurriculoMunicipal";
import { useTurmas } from "@/hooks/useTurmas";
import { matchAnoCurriculo } from "@/lib/curriculo/matchAno";
import { wrapParecerPrintHtml as wrapStandardPrintHtml } from "@/lib/print/parecerPrintPlanejamento";
import { RelatorioDialog } from "@/components/documentos/RelatorioDialog";
import { TempoChip, tempoChipCss } from "@/components/painel/TempoChip";
import { nomeExibicao } from "@/lib/nomeExibicao";
import {
  comoDiario,
  juntarDiario,
  registrosComCelular,
  useAnotacoesCelular,
  useAnotacoesDaTurma,
} from "@/lib/whatsapp/anotacoes";

const css = `
.rel-root{
  --primary:#14161F;--primary-dark:#14161F;
  --panel:#0E1422;--muted:#7A8194;--line-soft:#E7E9EF;
  --paper:#F6F4EE;--paper-2:#FBFAF6;
  --accent:#0B7A55;--accent-2:#FFB224;
  --violet:#6E5BE6;--violet-soft:#EDEAFE;
  --green:#16A36B;--green-soft:#E7F6EE;
  --amber:#E9A23B;--amber-soft:#FCF1DC;
  --red:#DC2626;--red-soft:#FDECEC;
  --text:#0B1220;--text-soft:#3B4256;
  --shadow-card:0 1px 0 rgba(17,24,39,.04), 0 8px 24px -12px rgba(17,24,39,.18);
  font-family:'DM Sans',ui-sans-serif,system-ui,sans-serif;background:var(--paper);color:var(--text);
  -webkit-font-smoothing:antialiased;min-height:100vh;display:flex;width:100%;
}
.rel-root *{box-sizing:border-box;}
.rel-root :where(button){font-family:inherit;cursor:pointer;border:0;background:none;color:inherit;}
.rel-root :where(a){color:inherit;text-decoration:none;}
.rel-main{display:flex;flex-direction:column;min-width:0;flex:1;}
.rel-topbar{display:flex;align-items:center;gap:14px;padding:14px 28px;background:var(--paper);
  border-bottom:1px solid rgba(17,24,39,.06);position:sticky;top:0;z-index:5;}
.rel-crumbs{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:13px;}
.rel-crumbs b{color:var(--text);font-weight:600;}
.rel-crumbs .sep{opacity:.5;}
.rel-crumbs .accent{color:var(--accent);font-weight:600;}
.rel-topbar-right{margin-left:auto;display:flex;align-items:center;gap:10px;}
.rel-icon-btn{width:34px;height:34px;border-radius:10px;background:#fff;border:1px solid var(--line-soft);
  display:grid;place-items:center;color:#3B4256;box-shadow:var(--shadow-card);transition:border-color .15s;}
.rel-icon-btn:hover{border-color:#cfd4e1;}
.rel-user-pill{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--line-soft);
  padding:6px 10px 6px 6px;border-radius:999px;box-shadow:var(--shadow-card);}
.rel-user-pill .av{width:24px;height:24px;border-radius:50%;background:linear-gradient(135deg,#0B7A55,#6E5BE6);
  display:grid;place-items:center;color:#fff;font-weight:700;font-size:11px;}
.rel-user-pill b{font-size:12.5px;}
.rel-user-pill small{color:var(--accent);font-size:10.5px;display:block;letter-spacing:.06em;font-weight:700;}

.rel-page{padding:28px 28px 60px;max-width:1280px;width:100%;margin:0 auto;}

.rel-hero{background:linear-gradient(135deg,var(--primary) 0%,var(--primary-dark) 100%);
  border-radius:22px;padding:28px 30px;color:#fff;position:relative;overflow:hidden;
  box-shadow:0 30px 60px -30px rgba(11,18,32,.45);}
.rel-hero::before{content:"";position:absolute;top:-180px;right:-100px;width:480px;height:480px;
  background:radial-gradient(circle, rgba(11,122,85,.26) 0%, transparent 60%);border-radius:50%;pointer-events:none;}
.rel-hero::after{content:"";position:absolute;bottom:-160px;left:-80px;width:380px;height:380px;
  background:radial-gradient(circle, rgba(11,122,85,.10) 0%, transparent 65%);border-radius:50%;pointer-events:none;}
.rel-hero-grid{display:grid;grid-template-columns:1fr 360px;gap:30px;align-items:center;position:relative;}
.rel-eyebrow{font-size:11px;letter-spacing:.16em;color:#FFB224;font-weight:700;display:inline-flex;align-items:center;gap:8px;}
.rel-hero h1{font-family:'Sora',serif;font-weight:600;font-size:38px;line-height:1.12;margin:10px 0 8px;letter-spacing:-.01em;}
.rel-hero h1 em{font-style:normal;color:var(--accent);}
.rel-hero p{margin:0 0 18px;color:#aab2c8;font-size:14.5px;max-width:560px;line-height:1.55;}
.rel-hero-cta{display:flex;gap:10px;flex-wrap:wrap;}
.rel-root .rel-btn-primary{background:linear-gradient(180deg,#0B7A55,#0B7A55);color:#fff;padding:12px 18px;border-radius:12px;
  font-weight:600;font-size:14px;display:inline-flex;align-items:center;gap:8px;
  box-shadow:0 12px 24px -8px rgba(11,122,85,.55), inset 0 1px 0 rgba(255,255,255,.25);transition:filter .15s;}
.rel-root .rel-btn-primary:hover{filter:brightness(1.05);}
.rel-root .rel-btn-ghost{background:rgba(255,255,255,.06);color:#fff;padding:12px 16px;border-radius:12px;
  font-weight:500;font-size:13.5px;display:inline-flex;align-items:center;gap:8px;border:1px solid rgba(255,255,255,.12);transition:background .15s;}
.rel-root .rel-btn-ghost:hover{background:rgba(255,255,255,.10);}

.rel-pc{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.10);
  border-radius:16px;padding:18px;backdrop-filter:blur(6px);}
.rel-pc-title{font-size:11px;letter-spacing:.14em;color:#aab2c8;font-weight:700;text-transform:uppercase;}
.rel-pc-num{font-family:'Sora',serif;font-weight:600;font-size:34px;line-height:1;margin:8px 0 4px;}
.rel-pc-num span{color:#aab2c8;font-size:18px;font-weight:500;}
.rel-pc-bar{height:8px;background:rgba(255,255,255,.10);border-radius:999px;overflow:hidden;margin-top:12px;}
.rel-pc-bar i{display:block;height:100%;background:linear-gradient(90deg,#0B7A55,#0B7A55);border-radius:999px;
  box-shadow:0 0 24px rgba(11,122,85,.6);}
.rel-pc-meta{display:flex;justify-content:space-between;font-size:11.5px;color:#aab2c8;margin-top:8px;}
.rel-pc-tag{display:inline-flex;align-items:center;gap:6px;background:rgba(22,163,107,.18);color:#7EE0AF;
  padding:4px 8px;border-radius:999px;font-size:11px;font-weight:600;margin-top:10px;}

.rel-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:18px;}
.rel-kpi{background:#fff;border:1px solid var(--line-soft);border-radius:14px;padding:16px;
  box-shadow:var(--shadow-card);display:flex;flex-direction:column;gap:6px;}
.rel-kpi-top{display:flex;align-items:center;justify-content:space-between;}
.rel-kpi-label{font-size:11.5px;color:var(--muted);font-weight:600;letter-spacing:.04em;}
.rel-kpi-icon{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;}
.rel-kpi-icon.amber{background:var(--amber-soft);color:#9C6B1F;}
.rel-kpi-icon.violet{background:var(--violet-soft);color:#4B3CA8;}
.rel-kpi-icon.green{background:var(--green-soft);color:#0E7A4F;}
.rel-kpi-icon.orange{background:rgba(11,122,85,.10);color:#096746;}
.rel-kpi-num{font-family:'Sora',serif;font-weight:600;font-size:28px;line-height:1;margin-top:4px;}
.rel-kpi-num small{font-size:14px;color:var(--muted);font-weight:500;font-family:'DM Sans';}
.rel-kpi-foot{font-size:11.5px;color:var(--muted);}
.rel-kpi-foot b.up{color:var(--green);}
.rel-kpi-foot b.urg{color:var(--red);}

.rel-sec-head{display:flex;align-items:flex-end;justify-content:space-between;margin:26px 0 14px;gap:18px;flex-wrap:wrap;}
.rel-sec-head h2{margin:0;font-family:'Sora',serif;font-weight:600;font-size:22px;letter-spacing:-.005em;}
.rel-sec-head p{margin:4px 0 0;color:var(--muted);font-size:13px;}
.rel-sec-actions{display:flex;gap:8px;align-items:center;}

.rel-filters{background:#fff;border:1px solid var(--line-soft);border-radius:14px;padding:10px 12px;
  display:flex;align-items:center;gap:8px;box-shadow:var(--shadow-card);flex-wrap:wrap;}
.rel-tabs{display:flex;gap:4px;background:#F1EFE8;padding:4px;border-radius:10px;}
.rel-tab{padding:6px 10px;border-radius:8px;font-size:12px;font-weight:600;color:#5b6478;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;}
.rel-tab.active{background:#fff;color:var(--text);box-shadow:0 1px 2px rgba(0,0,0,.06);}
.rel-tab .count{background:#E7E9EF;color:#5b6478;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;}
.rel-tab.active .count{background:rgba(11,122,85,.12);color:var(--accent);}
.rel-divider{width:1px;height:22px;background:var(--line-soft);flex:none;}
.rel-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:8px;
  border:1px solid var(--line-soft);background:#fff;font-size:12px;color:var(--text-soft);position:relative;white-space:nowrap;flex:none;cursor:pointer;user-select:none;}
.rel-pill:hover{border-color:#cfd4e1;}
.rel-pill:focus-visible{outline:2px solid var(--accent);outline-offset:2px;}
.rel-search-mini{margin-left:auto;display:flex;align-items:center;gap:8px;background:#F8F6F0;border:1px solid var(--line-soft);
  padding:6px 10px;border-radius:10px;min-width:160px;flex:1 1 200px;}
.rel-search-mini input{border:0;outline:0;background:transparent;font-size:12.5px;width:100%;min-width:0;}
.rel-dropdown{position:absolute;top:calc(100% + 6px);left:0;background:#fff;border:1px solid var(--line-soft);border-radius:10px;
  box-shadow:0 10px 30px -10px rgba(17,24,39,.24);min-width:180px;padding:6px;z-index:60;max-height:280px;overflow-y:auto;}
.rel-pill[aria-haspopup="menu"]{z-index:1;}
.rel-pill[aria-haspopup="menu"]:focus-within,.rel-pill[aria-haspopup="menu"]:hover{z-index:60;}
.rel-dropdown button{display:block;width:100%;text-align:left;padding:8px 10px;border-radius:6px;font-size:12.5px;color:var(--text);background:transparent;border:0;cursor:pointer;}
.rel-dropdown button:hover{background:#F4F2EC;}
@media (max-width: 720px){
  .rel-filters{padding:10px;gap:6px;}
  .rel-tabs{flex-wrap:wrap;}
  .rel-divider{display:none;}
  .rel-search-mini{margin-left:0;flex:1 1 100%;}
}

.rel-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:14px;}
.rel-card{background:#fff;border:1px solid var(--line-soft);border-radius:16px;padding:18px;
  box-shadow:var(--shadow-card);position:relative;display:flex;flex-direction:column;gap:12px;
  transition:transform .15s ease, box-shadow .15s ease, border-color .15s;}
.rel-card:hover{transform:translateY(-2px);border-color:#d8dbe4;box-shadow:0 12px 32px -16px rgba(17,24,39,.22);}
.rel-card-head{display:flex;align-items:center;gap:12px;}
.rel-av{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;color:#fff;font-weight:700;font-size:13px;flex:none;
  background:linear-gradient(135deg,#0B7A55,#0B7A55);}
.rel-av.violet{background:linear-gradient(135deg,#6E5BE6,#9C8CFA);}
.rel-av.green{background:linear-gradient(135deg,#16A36B,#48C893);}
.rel-av.blue{background:linear-gradient(135deg,#3B82F6,#60A5FA);}
.rel-av.pink{background:linear-gradient(135deg,#EC4899,#F472B6);}
.rel-av.amber{background:linear-gradient(135deg,#E9A23B,#F5C26B);}
.rel-stu b{display:block;font-size:14.5px;font-weight:600;letter-spacing:-.005em;}
.rel-stu small{font-size:12px;color:var(--muted);}
.rel-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 8px;border-radius:999px;
  font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;}
.rel-badge.pcd{background:#EEF0FF;color:#4B3CA8;}
.rel-more{margin-left:auto;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:#7a8194;}
.rel-more:hover{background:#F4F2EC;color:var(--text);}

.rel-status{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border-radius:999px;
  font-size:11.5px;font-weight:700;letter-spacing:.02em;width:fit-content;}
.rel-status .dot{width:6px;height:6px;border-radius:50%;}
.rel-status.todo{background:var(--amber-soft);color:#9C6B1F;}
.rel-status.todo .dot{background:var(--amber);}
.rel-status.draft{background:var(--violet-soft);color:#4B3CA8;}
.rel-status.draft .dot{background:var(--violet);}
.rel-status.review{background:rgba(11,122,85,.12);color:#096746;}
.rel-status.review .dot{background:var(--accent);}
.rel-status.done{background:var(--green-soft);color:#0E7A4F;}
.rel-status.done .dot{background:var(--green);}

.rel-progress{height:6px;background:#F1EFE8;border-radius:999px;overflow:hidden;}
.rel-progress i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#0B7A55,#0B7A55);}
.rel-meta{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:12px;flex-wrap:wrap;}
.rel-meta .sep{width:3px;height:3px;border-radius:50%;background:#cfd4e1;}

.rel-card-foot{display:flex;align-items:center;gap:8px;margin-top:auto;padding-top:8px;border-top:1px dashed var(--line-soft);}
.rel-mcol-btn{margin-left:auto;flex-shrink:0;background:none;border:none;cursor:pointer;padding:2px;color:var(--text-soft);display:inline-flex;align-items:center;}
.rel-card.m-collapsed > :not(.rel-card-head):not(.rel-status){display:none;}
.rel-btn-card{flex:1 1 auto;white-space:nowrap;padding:9px 10px;border-radius:10px;font-size:12.5px;font-weight:600;
  display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--line-soft);background:#fff;color:var(--text);transition:background .15s,filter .15s;}
.rel-btn-card:hover{background:#F8F6F0;}
.rel-root .rel-btn-card.dark{background:#0B1220;color:#fff;border-color:#0B1220;}
.rel-root .rel-btn-card.dark:hover{filter:brightness(1.1);background:#0B1220;}
.rel-root .rel-btn-card.accent{background:linear-gradient(180deg,#0B7A55,#0B7A55);color:#fff;border-color:transparent;
  box-shadow:0 8px 18px -8px rgba(11,122,85,.5);}
.rel-root .rel-btn-card.accent:hover{filter:brightness(1.05);}

.rel-bulk{grid-column:span 3;background:linear-gradient(135deg,#F2FAF6 0%,#E3F5EC 100%);border:1px dashed #9FD9C1;
  border-radius:16px;padding:18px 20px;display:flex;align-items:center;gap:18px;}
.rel-bulk-icon{width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,#0B7A55,#0B7A55);
  display:grid;place-items:center;color:#fff;flex:none;box-shadow:0 10px 22px -10px rgba(11,122,85,.6);}
.rel-bulk h3{margin:0 0 2px;font-family:'Sora',serif;font-weight:600;font-size:18px;}
.rel-bulk p{margin:0;font-size:13px;color:#5a3a20;}
.rel-bulk .rel-btn-primary{margin-left:auto;}

.rel-history{background:#fff;border:1px solid var(--line-soft);border-radius:14px;box-shadow:var(--shadow-card);
  margin-top:8px;overflow:hidden;}
.rel-h-row{display:grid;grid-template-columns:36px 1fr auto auto auto;gap:14px;align-items:center;padding:14px 16px;border-bottom:1px solid #F1EFE8;}
.rel-h-row:last-child{border-bottom:0;}
.rel-h-row:hover{background:#FBFAF6;}
.rel-h-av{width:36px;height:36px;border-radius:10px;color:#fff;font-weight:700;font-size:12px;display:grid;place-items:center;}
.rel-h-name b{font-size:13.5px;}
.rel-h-name small{display:block;color:var(--muted);font-size:11.5px;margin-top:2px;}
.rel-h-date{color:var(--muted);font-size:12px;text-align:right;}
.rel-h-actions{display:flex;gap:6px;}
.rel-h-icon{width:30px;height:30px;border-radius:8px;border:1px solid var(--line-soft);background:#fff;
  display:grid;place-items:center;color:#5b6478;}
.rel-h-icon:hover{color:var(--text);border-color:#cfd4e1;}

.rel-modal-bg{position:fixed;inset:0;background:rgba(11,18,32,.55);display:grid;place-items:center;z-index:50;padding:20px;}
.rel-modal{background:#fff;border-radius:18px;max-width:640px;width:100%;max-height:85vh;overflow:auto;padding:28px;box-shadow:0 30px 80px -20px rgba(0,0,0,.4);}
.rel-modal h3{margin:0 0 8px;font-family:'Sora',serif;font-size:22px;font-weight:600;}
.rel-modal .rel-modal-meta{color:var(--muted);font-size:12.5px;margin-bottom:18px;}
.rel-modal-body{font-size:14px;line-height:1.65;color:var(--text-soft);background:var(--paper-2);padding:18px;border-radius:12px;border:1px solid var(--line-soft);}
.rel-modal-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:18px;}

@media (max-width:1100px){
  .rel-hero-grid{grid-template-columns:1fr;}
  .rel-grid{grid-template-columns:repeat(2,1fr);}
  .rel-kpis{grid-template-columns:repeat(2,1fr);}
  .rel-bulk{grid-column:span 2;}
}
@media (max-width:720px){
  .rel-grid{grid-template-columns:1fr;}
  .rel-kpis{grid-template-columns:repeat(2,1fr);}
  .rel-bulk{grid-column:span 1;}
  .rel-hero h1{font-size:28px;}
  .rel-page{padding:18px;}
  /* Card proativo da Sofia ("X alunos prontos pra parecer…") oculto no mobile
   * a pedido — ele cobria/quebrava em telas pequenas. Permanece no desktop. */
  .rel-sofia-bubble{display:none!important;}
  /* Avaliação BNCC: empilha a descrição da habilidade acima dos botões de
   * status (NO/NA/ED/CO), para o texto não quebrar letra a letra. */
  .rel-bncc-row{flex-direction:column;align-items:stretch!important;gap:8px!important;}
  .rel-bncc-btns{justify-content:flex-start;flex-wrap:wrap;}
  /* Rodapé: botões em largura total, sem esmagar. */
  .rel-bncc-foot{flex-direction:column;align-items:stretch;}
  .rel-bncc-foot > button,.rel-bncc-foot > div{width:100%;}
  .rel-bncc-foot > div{flex-direction:column;}
  .rel-bncc-foot > div > button{width:100%;justify-content:center;}
}
@media (max-width:480px){
  .rel-page{padding:14px 12px;}
  .rel-hero h1{font-size:clamp(22px,6vw,26px);line-height:1.18;}
  .rel-hero p,.rel-hero .sub{font-size:13px;}
  .rel-kpis,.rel-grid{gap:10px;}
  .rel-kpi{padding:11px 12px;}
  .rel-kpi-num{font-size:22px;}
  .rel-kpi-num small{font-size:12px;}
  .rel-kpi-label{font-size:10.5px;}
  .rel-kpi-foot{font-size:10.5px;}
  .rel-kpi-icon{width:26px;height:26px;}
  .rel-card{padding:13px 14px;border-radius:13px;}
  .rel-h-row{grid-template-columns:36px 1fr auto;grid-template-areas:"av name arrow" "av tags arrow";align-items:start;row-gap:4px;column-gap:12px;}
  .rel-h-av{grid-area:av;}
  .rel-h-name{grid-area:name;min-width:0;}
  .rel-h-name b{overflow-wrap:break-word;}
  .rel-status{grid-area:tags;justify-self:start;align-self:start;}
  .rel-h-date{display:none;}
  .rel-h-actions{grid-area:arrow;align-self:center;}
  .rel-modal{padding:18px;border-radius:14px;max-height:92dvh;}
  .rel-modal h3{font-size:18px;}
  .rel-modal .rel-modal-meta{font-size:12px;}
  .rel-modal-body{font-size:13.5px;padding:14px;}
  .rel-modal-foot{flex-direction:column-reverse;align-items:stretch;gap:8px;}
  .rel-modal-foot button{width:100%;justify-content:center;}
  /* Evita zoom no iOS quando os inputs estão abaixo de 16px */
  .rel-page input,.rel-page select,.rel-page textarea{font-size:16px;}
}
.kpi-tip-host{position:relative;}
.kpi-tip{position:absolute;left:50%;top:calc(100% + 10px);transform:translate(-50%,4px);min-width:280px;max-width:320px;background:#0B1220;color:#fff;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:12px 14px;box-shadow:0 18px 40px -16px rgba(0,0,0,.6);font-size:12px;line-height:1.45;opacity:0;pointer-events:none;transition:opacity .18s ease, transform .18s ease;z-index:40;}
.kpi-tip,.kpi-tip *{pointer-events:none;}
.kpi-tip-host:hover .kpi-tip,.kpi-tip-host:focus-visible .kpi-tip{opacity:1;transform:translate(-50%,0);}
.kpi-tip-host:hover .kpi-tip,.kpi-tip-host:focus-visible .kpi-tip{opacity:1;transform:translate(-50%,0);}
.kpi-tip-title{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.6);font-weight:700;margin-bottom:8px;}
.kpi-tip-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;}
.kpi-tip-list li{display:flex;justify-content:space-between;gap:14px;color:rgba(255,255,255,.85);}
.kpi-tip-list li b{color:#fff;font-weight:700;white-space:nowrap;}
.kpi-tip-total{margin-top:10px;padding-top:10px;border-top:1px dashed rgba(255,255,255,.14);display:flex;justify-content:space-between;font-weight:700;color:#FFB224;}
.kpi-tip-arrow{position:absolute;top:-6px;left:50%;transform:translateX(-50%) rotate(45deg);width:12px;height:12px;background:#0B1220;border-left:1px solid rgba(255,255,255,.08);border-top:1px solid rgba(255,255,255,.08);border-radius:2px;}
`;

type Status = "todo" | "draft" | "review" | "done";
type Avatar = "" | "violet" | "green" | "blue" | "pink" | "amber";

type Parecer = {
  id: string;
  name: string;
  initials: string;
  meta: string;
  avatar: Avatar;
  status: Status;
  statusLabel: string;
  pcd?: string;
  metaInfo: { icon: "calendar" | "file" | "home" | "clock" | "check" | "user" | "msg" | "edit"; text: string }[];
  progress?: number;
  actions: { label: string; variant?: "default" | "dark" | "accent"; icon?: "preview" | "sofia" | "arrow" | "pdf" | null; action?: "preview" | "sofia" | "edit" }[];
};

const PARECERES: Parecer[] = [];
const HISTORY: { initials: string; name: string; bg: string; meta: string; date: string }[] = [];

const TABS = [
  { key: "all", label: "Todos", count: 0 },
  { key: "todo", label: "A fazer", count: 0 },
  { key: "draft", label: "Rascunho", count: 0 },
  { key: "review", label: "Para revisar", count: 0 },
  { key: "done", label: "Finalizados", count: 0 },
] as const;

const MetaIcon = ({ name }: { name: Parecer["metaInfo"][number]["icon"] }) => {
  const props = { size: 13, strokeWidth: 2 } as const;
  switch (name) {
    case "calendar": return <Calendar {...props} />;
    case "file": return <FileText {...props} />;
    case "home": return <Users {...props} />;
    case "clock": return <Clock {...props} />;
    case "check": return <CheckCircle2 {...props} />;
    case "user": return <Users {...props} />;
    case "msg": return <MessageSquare {...props} />;
    case "edit": return <Edit3 {...props} />;
  }
};

const ActionIcon = ({ name }: { name: NonNullable<Parecer["actions"][number]["icon"]> }) => {
  const props = { size: 13, strokeWidth: 2.2 } as const;
  switch (name) {
    case "preview": return <FileText {...props} />;
    case "sofia": return <Sparkles {...props} />;
    case "arrow": return <ArrowRight {...props} />;
    case "pdf": return <Download {...props} />;
  }
};

function useAnimatedNumber(target: number, duration = 800) {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  useEffect(() => {
    if (target === value) return;
    fromRef.current = value;
    startRef.current = null;
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (ts: number) => {
      if (startRef.current === null) startRef.current = ts;
      const p = Math.min(1, (ts - startRef.current) / duration);
      const next = fromRef.current + (target - fromRef.current) * ease(p);
      setValue(p === 1 ? target : next);
      if (p < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, duration]);
  return value;
}

// Status BNCC clicáveis
type BnccStatus = "no" | "na" | "ed" | "co"; // não observada / não alcançada / em desenvolvimento / consolidada
const BNCC_STATUS: Array<{ k: BnccStatus; label: string; short: string; color: string; bg: string }> = [
  { k: "no", label: "Não observada", short: "NO", color: "#6B7280", bg: "#F3F4F6" },
  { k: "na", label: "Não alcançada", short: "NA", color: "#DC2626", bg: "#FDECEC" },
  { k: "ed", label: "Em desenvolvimento", short: "ED", color: "#E9A23B", bg: "#FCF1DC" },
  { k: "co", label: "Consolidada", short: "CO", color: "#16A36B", bg: "#E7F6EE" },
];
// Mesma chave, rótulos adequados à Educação Infantil (sem linguagem comparativa/capacitista).
const BNCC_STATUS_EI: Array<{ k: BnccStatus; label: string; short: string; color: string; bg: string }> = [
  { k: "no", label: "Não observada", short: "NO", color: "#6B7280", bg: "#F3F4F6" },
  { k: "na", label: "Em construção", short: "EC", color: "#6E5BE6", bg: "#EDEAFE" },
  { k: "ed", label: "Desenvolvendo", short: "DE", color: "#E9A23B", bg: "#FCF1DC" },
  { k: "co", label: "Consolidado", short: "CO", color: "#16A36B", bg: "#E7F6EE" },
];

// ===== Educação Infantil — Campos de Experiência + Direitos de Aprendizagem (BNCC) =====
const EI_CAMPOS_EXPERIENCIA: BnccArea[] = [
  { area: "O eu, o outro e o nós", comps: [
    "Conviver com colegas e adultos respeitando diferenças",
    "Brincar em grupo e participar de combinados coletivos",
    "Expressar sentimentos, necessidades e opiniões",
    "Demonstrar autonomia nas rotinas do dia a dia",
  ]},
  { area: "Corpo, gestos e movimentos", comps: [
    "Explorar movimentos corporais em brincadeiras e jogos",
    "Desenvolver coordenação motora ampla e fina",
    "Cuidar do próprio corpo e da higiene com apoio",
    "Vivenciar diferentes ritmos, sons e expressões corporais",
  ]},
  { area: "Traços, sons, cores e formas", comps: [
    "Explorar materiais artísticos e produções gráficas",
    "Apreciar e produzir música, dança e teatro",
    "Manifestar curiosidade por cores, formas e texturas",
  ]},
  { area: "Escuta, fala, pensamento e imaginação", comps: [
    "Participar de rodas de conversa e narrativas",
    "Demonstrar interesse por livros, histórias e leitura compartilhada",
    "Expressar ideias por meio da oralidade e do faz de conta",
    "Reconhecer letras do próprio nome e da turma",
  ]},
  { area: "Espaços, tempos, quantidades, relações e transformações", comps: [
    "Explorar elementos da natureza e fenômenos do cotidiano",
    "Estabelecer relações de quantidade, ordem e medida",
    "Reconhecer rotinas, sequências e marcações de tempo",
    "Investigar causas e transformações com curiosidade",
  ]},
];

const EI_DIREITOS_APRENDIZAGEM = "Conviver · Brincar · Participar · Explorar · Expressar · Conhecer-se";

type BnccArea = { area: string; comps: string[] };
// Comportamento e socialização — avaliado para todos os alunos, mesmo padrão das demais áreas
const BNCC_SOCIO: string[] = [
  "Autonomia e responsabilidade nas tarefas",
  "Cooperação e respeito nas relações",
  "Autorregulação e persistência diante de desafios",
  "Cumprimento de combinados e regras de convivência",
  "Participação em atividades coletivas e trabalhos em grupo",
  "Resolução de conflitos pelo diálogo",
];
// Inclusão (PEI) — adicionado apenas para alunos PCD, mesmo padrão das demais áreas
const BNCC_INCLUSAO: string[] = [
  "Resposta às adaptações curriculares e recursos de acessibilidade",
  "Comunicação e expressão de necessidades",
  "Autonomia nas atividades da rotina escolar",
  "Interação social e vínculo com colegas",
  "Regulação emocional e tolerância à frustração",
  "Progresso em relação às metas do PEI",
];

// Habilidades BNCC por ano de escolaridade (Ensino Fundamental).
// Resumos didáticos por ano — mantidos curtos pra interface.
const BNCC_BY_YEAR: Record<string, BnccArea[]> = {
  "1": [
    { area: "Língua Portuguesa", comps: ["Reconhecer letras, sílabas e sons", "Ler palavras e frases curtas", "Escrever o próprio nome e palavras simples", "Participar de rodas de conversa"] },
    { area: "Matemática", comps: ["Contar, ler e escrever números até 100", "Adição e subtração com material concreto", "Identificar formas geométricas básicas", "Comparar grandezas (maior/menor)"] },
    { area: "Ciências", comps: ["Observar plantas, animais e fenômenos do dia a dia", "Reconhecer partes do corpo e cuidados de higiene"] },
    { area: "Humanas (História/Geografia)", comps: ["Reconhecer-se na família e na escola", "Identificar lugares de vivência"] },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "2": [
    { area: "Língua Portuguesa", comps: ["Ler frases e pequenos textos com fluência inicial", "Escrever frases com coerência ortográfica básica", "Compreender textos lidos pela professora", "Relatar experiências oralmente"] },
    { area: "Matemática", comps: ["Números até 1000 e valor posicional", "Adição e subtração com reagrupamento", "Medidas de tempo, comprimento e massa", "Sólidos e figuras planas"] },
    { area: "Ciências", comps: ["Ciclo de vida de plantas e animais", "Materiais e suas propriedades"] },
    { area: "Humanas (História/Geografia)", comps: ["Comunidade, bairro e regras de convivência", "Linha do tempo pessoal e familiar"] },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "3": [
    { area: "Língua Portuguesa", comps: ["Leitura fluente de textos curtos", "Produção de textos narrativos simples", "Ortografia regular e pontuação básica", "Oralidade em apresentações curtas"] },
    { area: "Matemática", comps: ["Multiplicação e divisão (ideias iniciais)", "Resolução de problemas em uma operação", "Frações como parte do todo (intuição)", "Leitura de tabelas e gráficos simples"] },
    { area: "Ciências", comps: ["Sistema solar e ambiente terrestre", "Saúde, alimentação e higiene"] },
    { area: "Humanas (História/Geografia)", comps: ["Município, paisagem e mobilidade", "Marcadores de tempo (calendário, gerações)"] },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "4": [
    { area: "Língua Portuguesa", comps: ["Compreensão de textos informativos", "Produção de relatos e cartas", "Ortografia: regras contextuais", "Argumentação oral em debates"] },
    { area: "Matemática", comps: ["Operações com números naturais (até milhar)", "Frações e decimais (introdução)", "Perímetro, área e medidas", "Probabilidade e leitura de gráficos"] },
    { area: "Ciências", comps: ["Cadeia alimentar e ecossistemas", "Ciclo da água e estados físicos"] },
    { area: "Humanas (História/Geografia)", comps: ["Estado, regiões do Brasil e diversidade", "Patrimônio cultural"] },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "5": [
    { area: "Língua Portuguesa", comps: ["Leitura crítica e inferência", "Produção de textos com coesão e revisão", "Análise linguística (classes de palavras)", "Oralidade argumentativa"] },
    { area: "Matemática", comps: ["Operações com naturais e decimais", "Frações: equivalência e operações", "Geometria: ângulos e simetria", "Estatística: média, tabelas e gráficos"] },
    { area: "Ciências", comps: ["Corpo humano e saúde", "Materiais, energia e sustentabilidade"] },
    { area: "Humanas (História/Geografia)", comps: ["Brasil: povos originários e colonização", "Cartografia e representação do espaço"] },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "6": [
    { area: "Língua Portuguesa", comps: ["Gêneros textuais variados (notícia, artigo)", "Produção de textos com revisão autoral", "Análise linguística: morfologia básica", "Práticas de oralidade formal"] },
    { area: "Matemática", comps: ["Números racionais e operações", "Razão, proporção e porcentagem (intro)", "Geometria: figuras e construções", "Estatística e probabilidade"] },
    { area: "Ciências", comps: ["Célula, vida e organização dos seres vivos", "Terra, universo e fenômenos naturais"] },
    { area: "Humanas (História/Geografia)", comps: ["Civilizações antigas e formação cultural", "Espaço geográfico e paisagens"] },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "7": [
    { area: "Língua Portuguesa", comps: ["Argumentação em textos opinativos", "Análise crítica de mídias", "Sintaxe: períodos simples", "Oralidade em debates regrados"] },
    { area: "Matemática", comps: ["Inteiros e racionais: operações", "Equações de 1º grau", "Geometria: ângulos, polígonos e simetrias", "Estatística: amostra e gráficos"] },
    { area: "Ciências", comps: ["Ecossistemas e impactos ambientais", "Máquinas simples, energia e movimento"] },
    { area: "Humanas (História/Geografia)", comps: ["Idade Média e Moderna; Brasil colonial", "Regionalização e dinâmicas populacionais"] },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "8": [
    { area: "Língua Portuguesa", comps: ["Textos argumentativos e dissertativos", "Análise de discursos e ideologia", "Sintaxe: período composto (intro)", "Oralidade: apresentações estruturadas"] },
    { area: "Matemática", comps: ["Potências, raízes e notação científica", "Equações e sistemas de 1º grau", "Geometria: triângulos e quadriláteros", "Probabilidade e estatística aplicadas"] },
    { area: "Ciências", comps: ["Corpo humano: sistemas integrados", "Eletricidade, magnetismo e ondas (intro)"] },
    { area: "Humanas (História/Geografia)", comps: ["Revoluções modernas e Brasil Império", "Globalização e geopolítica"] },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "9": [
    { area: "Língua Portuguesa", comps: ["Produção de artigos de opinião e ensaios", "Leitura crítica de literatura e mídia", "Análise sintática e semântica", "Oralidade em situações públicas"] },
    { area: "Matemática", comps: ["Funções (intro) e equações de 2º grau", "Teorema de Pitágoras e semelhança", "Trigonometria no triângulo retângulo", "Estatística: medidas e inferências"] },
    { area: "Ciências", comps: ["Genética, hereditariedade e evolução", "Química: substâncias, reações e ambiente"] },
    { area: "Humanas (História/Geografia)", comps: ["Século XX: guerras, ditaduras, redemocratização", "Brasil contemporâneo e territórios"] },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
};
const YEAR_OPTIONS = ["1","2","3","4","5","6","7","8","9"];
function bnccAreasFor(year: string): BnccArea[] {
  return BNCC_BY_YEAR[year] || [];
}

function isEiTurma(grade?: string | null): boolean {
  const g = (grade || "").trim();
  if (!g) return false;
  if (isEducacaoInfantilGrade(g)) return true;
  // Aceita também texto livre como "Pré II", "Maternal", "Berçário I",
  // "Educação Infantil", "Creche" — qualquer coisa que infere EI.
  return inferirNivelEnsino(g) === "Educação Infantil";
}

function normalizeTurmaName(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function Relatorios() {
  const user = useUser();
  const ctx = useSofiaContext();
  const sofia = useSofia();
  const navigate = useNavigate();
  const isEi = useEiMode();
  const routeSearch = useSearch({ from: "/relatorios" }) as {
    tab?: "all" | "todo" | "draft" | "review" | "done";
    turma?: string;
    pcd?: "todos" | "apenas";
    focus?: "turmas" | "alunos" | "pareceres" | "horas";
  };
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>(routeSearch.tab ?? "all");
  // Sincroniza com mudanças no search param (ex.: deep-link).
  useEffect(() => {
    if (routeSearch.tab && routeSearch.tab !== tab) setTab(routeSearch.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSearch.tab]);
  const [search, setSearch] = useState("");
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [preview, setPreview] = useState<Parecer | null>(null);

  // Fecha qualquer dropdown da barra de filtros ao clicar fora.
  useEffect(() => {
    if (!openDropdown) return;
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('.rel-pill') || t.closest('.rel-dropdown')) return;
      setOpenDropdown(null);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openDropdown]);

  const [filterTurma, setFilterTurma] = useState(routeSearch.turma ?? "Todas");
  const { curriculos } = useCurriculoMunicipal();
  const { turmas: turmasDb } = useTurmas();
  const curriculosAtivos = useMemo(() => curriculos.filter((c) => c.status === "ativo"), [curriculos]);
  const [curriculoSelecionadoId, setCurriculoSelecionadoId] = useState<string>("bncc");
  // Sincroniza o currículo selecionado com:
  // 1. O currículo vinculado à turma filtrada (quando houver);
  // 2. O currículo padrão, quando a seleção atual não existe mais
  //    (ex.: o usuário removeu o currículo).
  useEffect(() => {
    const turmaAtual = filterTurma !== "Todas"
      ? turmasDb.find((t) => (t.name || "").trim().toLowerCase() === filterTurma.trim().toLowerCase())
      : null;
    const curriculoDaTurma = turmaAtual?.curriculo_id
      ? curriculosAtivos.find((c) => c.id === turmaAtual.curriculo_id)
      : null;
    setCurriculoSelecionadoId((prev) => {
      // Se a turma define um currículo válido, segue ele.
      if (curriculoDaTurma) return curriculoDaTurma.id;
      // Se a seleção atual não existe mais (foi removida) ou ainda é a inicial,
      // cai no padrão / primeiro ativo / BNCC.
      if (prev !== "bncc" && curriculosAtivos.some((c) => c.id === prev)) return prev;
      if (curriculosAtivos.length === 0) return "bncc";
      return curriculosAtivos.find((c) => c.eh_padrao)?.id ?? curriculosAtivos[0]?.id ?? "bncc";
    });
  }, [curriculosAtivos, filterTurma, turmasDb]);
  const [filterPcd, setFilterPcd] = useState(routeSearch.pcd === "apenas" ? "Apenas PCD" : "Todos");

  // Sincroniza filtros com mudanças nos search params (deep-link vindo do Dashboard).
  useEffect(() => {
    if (routeSearch.turma && routeSearch.turma !== filterTurma) setFilterTurma(routeSearch.turma);
    if (routeSearch.pcd === "apenas" && filterPcd !== "Apenas PCD") setFilterPcd("Apenas PCD");
    if (routeSearch.pcd === "todos" && filterPcd !== "Todos") setFilterPcd("Todos");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSearch.turma, routeSearch.pcd]);

  // Rolagem suave para a seção apropriada quando focus= é informado.
  useEffect(() => {
    if (!routeSearch.focus) return;
    const targetId =
      routeSearch.focus === "horas" ? "rel-kpi-horas" :
      routeSearch.focus === "pareceres" ? "rel-kpi-pareceres" :
      "rel-filters-anchor";
    const el = document.getElementById(targetId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [routeSearch.focus]);

  type DashStudent = {
    name: string;
    classRef: string;
    birth: string;
    pcd: string;
    notes: string;
    createdAt?: string;
    anoEscolar?: string;
    anoReferenciaPedagogico?: string;
  };
  // Identidade estável por aluno — usada como CHAVE para todas as avaliações
  // (BNCC, observações, parecer, ano de referência) persistidas em localStorage.
  // CRÍTICO: jamais derivar este id de índices de array; sempre vincular ao
  // registro do aluno (UUID do banco para alunos cadastrados em Inclusão,
  // ou hash determinístico nome+nascimento para alunos legados em localStorage).
  type DashStudentWithId = DashStudent & { id: string };
  type DashClass = { name: string; school: string; grade: string; shift: string; students: string };
  type DashSchool = { name: string; network: string; stage: string; city: string; uf: string; classes: string };
  const dashClasses: DashClass[] = useDashClasses();
  const [dashSchools] = usePersistentState<DashSchool[]>("dash_schools", []);

  // Alunos cadastrados no banco (Inclusão) — entram automaticamente na lista de Relatórios.
  const { students: dbStudents, update: updateDbStudent, create: createDbStudent, loading: studentsLoading } = useInclusaoStudents();
  const combinedStudents = useMemo<DashStudentWithId[]>(() => {
    const seen = new Set<string>();
    const out: DashStudentWithId[] = [];
    // Chave pelo id do aluno (A11): homônimos em turmas diferentes são
    // alunos diferentes e precisam aparecer os dois.
    const push = (s: DashStudent, id: string) => {
      if (!s.name.trim() || !id || seen.has(id)) return;
      seen.add(id);
      out.push({ ...s, id });
    };
    // Alunos do banco (Inclusão) — fonte única de verdade.
    dbStudents.forEach((s) =>
      push(
        {
          name: s.name,
          classRef: s.turma && s.turma !== "Sem turma" ? s.turma : "",
          birth: s.birth ?? "",
          pcd: s.diag || s.pcd || "nao",
          notes: s.notes ?? "",
          createdAt: s.createdAt,
          anoEscolar: s.anoEscolar,
          anoReferenciaPedagogico: s.anoReferenciaPedagogico,
        },
        `db:${s.id}`,
      ),
    );
    return out;
  }, [dbStudents]);

  // Lookup utilitário — sempre por id estável, nunca por nome.
  // Garante que um aluno homônimo NUNCA receba dados de outro registro.
  const getStudentById = useCallback(
    (id: string) => combinedStudents.find((s) => s.id === id),
    [combinedStudents],
  );

  // Cadastro rápido de aluno (vincula a uma turma já criada)
  const [novoAlunoOpen, setNovoAlunoOpen] = useState(false);
  const [novoAluno, setNovoAluno] = useState<DashStudent>({ name: "", classRef: "", birth: "", pcd: "nao", notes: "" });
  // Quando preenchido, o modal opera em modo "editar dados" do aluno selecionado.
  // Guarda o id estável (local:* ou db:*) e os dados originais para localizar
  // o registro correto ao salvar.
  const [editAluno, setEditAluno] = useState<{ id: string; originalName: string; originalBirth: string } | null>(null);
  const abrirNovoAluno = () => {
    setEditAluno(null);
    setNovoAluno({ name: "", classRef: dashClasses[0]?.name || "", birth: "", pcd: "nao", notes: "" });
    setNovoAlunoOpen(true);
  };
  const abrirEditarAluno = (id: string) => {
    const s = getStudentById(id);
    if (!s) { toast.error("Aluno não encontrado."); return; }
    setEditAluno({ id, originalName: s.name, originalBirth: s.birth || "" });
    setNovoAluno({
      name: s.name,
      classRef: s.classRef || "",
      birth: s.birth || "",
      pcd: s.pcd || "nao",
      notes: s.notes || "",
    });
    setNovoAlunoOpen(true);
  };
  const fecharModalAluno = () => {
    setNovoAlunoOpen(false);
    setEditAluno(null);
  };
  const salvarNovoAluno = () => {
    const nome = nomeProprio(novoAluno.name);
    if (!nome) { toast.error("Informe o nome do(a) aluno(a)."); return; }
    if (editAluno) {
      if (editAluno.id.startsWith("db:")) {
        const dbId = editAluno.id.slice(3);
        updateDbStudent(dbId, {
          name: nome,
          turma: novoAluno.classRef || "Sem turma",
          birth: novoAluno.birth || undefined,
          notes: novoAluno.notes || undefined,
          pcd: novoAluno.pcd || undefined,
          diag: novoAluno.pcd && novoAluno.pcd !== "nao" ? novoAluno.pcd : "",
        })
          .then(() => {
            toast.success(`Dados de ${nome} atualizados.`);
            fecharModalAluno();
            setAlunoModal((m) => (m && m.id === editAluno.id ? { ...m, nome, turma: novoAluno.classRef || m.turma, pcd: novoAluno.pcd } : m));
          })
          .catch((err: unknown) => toast.error(`Não foi possível atualizar. ${err instanceof Error ? err.message : ""}`));
      } else {
        toast.error("Aluno legado não encontrado no banco. Recadastre-o.");
      }
      return;
    }
    createDbStudent({
      name: nome,
      initials:
        nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0] ?? "").join("").toUpperCase() || "AL",
      age: "—",
      turma: novoAluno.classRef || "Sem turma",
      diag: novoAluno.pcd && novoAluno.pcd !== "nao" ? novoAluno.pcd : "",
      cid: "",
      aee: "",
      anamnese: "0/14",
      registros: "0",
      trend: "—",
      trendTone: "muted",
      birth: novoAluno.birth || undefined,
      notes: novoAluno.notes || undefined,
      pcd: novoAluno.pcd || undefined,
    })
      .then(() => {
        fecharModalAluno();
        toast.success(`${nome} cadastrado(a) com sucesso.`);
      })
      .catch((err: unknown) => toast.error(`Não foi possível cadastrar. ${err instanceof Error ? err.message : ""}`));
  };

  // Rubrica BNCC por aluno (persistido)
  const [bnccByAluno, setBnccByAluno] = usePersistentState<Record<string, Record<string, BnccStatus>>>("rel_bncc", {});
  // Override de ano de referência por aluno (sobretudo PCD)
  const [yearOverride, setYearOverride] = usePersistentState<Record<string, string>>("rel_bncc_year", {});
  // Observações livres do(a) professor(a) por aluno (persistido junto à avaliação BNCC)
  // ← NOVO: lê dados do /inclusao para alimentar a Sofia no parecer
const [anamByStudent] = usePersistentState<Record<string, Record<string, unknown>>>("inc_anam", {});
  // Leitura e escrita confirmadas em /alfabetizacao: entram como evidência no parecer.
  const { dados: alfaDados } = useAlfaDados();
const [peiByStudent] = usePersistentState<Record<string, Record<string, unknown>>>("inc_pei", {});
const [regByStudent] = usePersistentState<Record<string, Array<{ when: string; cat: string; body: string }>>>("inc_reg", {});
  const anotacoesCelular = useAnotacoesCelular();
  // Inclusão guarda anamnese, PEI e registros pelo id do aluno no banco; aqui a
  // lista usa "db:<id>". Antes a busca era feita com "db:<id>" e nunca achava
  // nada, então o parecer saía sem PEI, anamnese e registros.
  const doInc = <T,>(mapa: Record<string, T>, id: string): T | undefined =>
    mapa[id.startsWith("db:") ? id.slice(3) : id] ?? mapa[id];
  // PEI feito na tela PEI/PDI (tabela pei_pdi): entra quando a ficha não tem PEI.
  const [acharPeiPdi, setAcharPeiPdi] = useState<ReturnType<typeof peiPdiPorAluno>>(() => () => undefined);
  useEffect(() => {
    let vivo = true;
    void supabase
      .from("pei_pdi")
      .select("aluno_client_id, aluno_nome, bimestre, objetivos_longo, objetivos_curto, estrategias, avaliacao, gerado_em")
      .order("gerado_em", { ascending: false })
      .limit(300)
      .then(({ data }) => {
        if (vivo && data) setAcharPeiPdi(() => peiPdiPorAluno(data as LinhaPeiPdi[]));
      });
    return () => {
      vivo = false;
    };
  }, []);
  // Provas corrigidas no Leitor QR de Questões (guardadas na conta) e diário de bordo.
  const [provas, setProvas] = useState<ResultadoProva[]>([]);
  useEffect(() => {
    let vivo = true;
    void supabase.auth.getUser().then(({ data: u }) => {
      if (!u.user) return;
      void supabase
        .from("app_snapshots")
        .select("data")
        .eq("user_id", u.user.id)
        .eq("key", "simulados_dados")
        .maybeSingle()
        .then(({ data }) => {
          if (vivo) setProvas(lerResultados(data?.data));
        });
    });
    return () => {
      vivo = false;
    };
  }, []);
  const [diarioDoApp] = usePersistentState<EntradaDiario[]>("plan_m6_entries", []);
  // Anotações da turma que chegaram pelo WhatsApp entram no diário. A mensagem
  // não diz a turma: só dá para ligar a uma turma quando a professora tem uma só.
  const anotacoesDaTurma = useAnotacoesDaTurma();
  const diarioEntradas = useMemo<EntradaDiario[]>(() => {
    const turmas = [...new Set(dbStudents.map((s) => (s.turma || "").trim()).filter(Boolean))];
    return juntarDiario<EntradaDiario & { id?: string; criadoEm?: string }>(
      diarioDoApp,
      comoDiario(anotacoesDaTurma, turmas.length === 1 ? turmas[0] : ""),
    );
  }, [diarioDoApp, anotacoesDaTurma, dbStudents]);
  const [bnccOpen, setBnccOpen] = useState<{ id: string; nome: string; turma: string; pcd?: string } | null>(null);
  // Estado de expansão do campo de observações no modal BNCC.
  // Começa sempre recolhido (Set vazio) para liberar espaço visual.
  const [bnccObsExpanded, setBnccObsExpanded] = useState<Set<string>>(new Set());
  // Observações livres do(a) professor(a) por aluno
  const [bnccObsByAluno, setBnccObsByAluno] = usePersistentState<Record<string, string>>("rel_bncc_obs", {});
  // Sempre que o modal abre para outro aluno, garantimos início recolhido.
  useEffect(() => {
    if (bnccOpen) setBnccObsExpanded(new Set());
  }, [bnccOpen?.id]);
  const [verTodosHist, setVerTodosHist] = useState(false);
  const HIST_LIMIT = 5;

  // Modal unificado por aluno (todo / draft / review / done)
  type AlunoModalData = { id: string; nome: string; turma: string; pcd: string; status: "todo" | "draft" | "review" | "done"; statusLabel: string };
  const [alunoModal, setAlunoModal] = useState<AlunoModalData | null>(null);

  // Modal de status (A FAZER / EM RASCUNHO / FINALIZADOS) acionado nos KPIs
  const [statusModal, setStatusModal] = useState<"todo" | "draft" | "done" | null>(null);
  const isMobile = useIsMobile();
  // Cards de aluno começam recolhidos no mobile; expandir adiciona o id ao set.
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());
  // Alunos em que a pessoa abriu o seletor de período (por padrão fica escondido).
  const [periodoAberto, setPeriodoAberto] = useState<Set<string>>(new Set());
  const toggleCard = (id: string) =>
    setExpandedCards((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  // Impressão em lote
  const [printSelectOpen, setPrintSelectOpen] = useState(false);
  const [printSelected, setPrintSelected] = useState<Set<string>>(new Set());
  const abrirImpressaoLote = () => {
    // Pré-seleciona os finalizados.
    const finals = alunosLista.filter((a) => a.status === "done").map((a) => a.id);
    setPrintSelected(new Set(finals));
    setPrintSelectOpen(true);
  };
  const togglePrintSelected = (id: string) =>
    setPrintSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  // Tutorial "Como funciona"
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  // ===== Parecer descritivo (mesmo modelo da aba Relatórios da Inclusão) =====
  type ParecerNarrativo = {
   titulo?: string; resumo?: string; evolucao?: string;
    campos?: { campo: string; texto: string }[];
    versao_familia?: { texto: string; destaques?: string[]; geradoEm?: string };
    pedagogico?: string; comportamental?: string; sensorial?: string; familia?: string;
    avancos?: string[]; desafios?: string[]; encaminhamentos?: string[];
    comunicacao_familias?: string;
    texto?: string;
    periodoLabel?: string;
    formato?: "topicos" | "texto";
    geradoEm?: string;
    tipo_relatorio?: "parecer_descritivo" | "relatorio_fundamental" | "relatorio_medio";
    nivel_ensino?: string;
  };
  const [parecerByAluno, setParecerByAluno] = usePersistentState<Record<string, ParecerNarrativo>>("rel_parecer", {});
  // Histórico de pareceres por aluno × período. Base do parecer longitudinal
  // (comparar com o período anterior) e do lote. Aditivo: o rel_parecer acima
  // segue sendo o "mais recente" usado pelas telas atuais; aqui guardamos a série.
  const [parecerHist, setParecerHist] = usePersistentState<Record<string, ParecerNarrativo[]>>("rel_parecer_hist", {});
  const [gerandoParecerId, setGerandoParecerId] = useState<string | null>(null);
  // Estado do "gerar em lote" (progresso da turma/filtro atual).
 const [lote, setLote] = useState<{ ativo: boolean; feitos: number; total: number; itens: { id: string; nome: string; status: "fila" | "gerando" | "ok" | "erro" }[] }>({ ativo: false, feitos: 0, total: 0, itens: [] });
  // Modal de seleção para gerar pareceres em lote (alunos + formato).
  const [loteSelectOpen, setLoteSelectOpen] = useState(false);
  const [loteSelected, setLoteSelected] = useState<Set<string>>(new Set());
  const [loteFormato, setLoteFormato] = useState<"" | "topicos" | "texto">("");
  const abrirLoteSelecao = () => {
    // Pré-seleciona quem ainda não tem parecer no filtro atual.
    const pendentes = alunosFiltered.filter((a) => !parecerByAluno[a.id]).map((a) => a.id);
    setLoteSelected(new Set(pendentes));
    setLoteFormato(formatoParecer || "");
    setLoteSelectOpen(true);
  };
  const toggleLoteSelected = (id: string) =>
    setLoteSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const creditosGate = useCreditosGate();
  const [formatoParecer, setFormatoParecer] = useState<"" | "topicos" | "texto">("");
  type TipoPeriodo = "Bimestral" | "Trimestral" | "Semestral" | "Anual";
  const [tipoPeriodo, setTipoPeriodo] = usePersistentState<TipoPeriodo>("rel_tipo_periodo", "Bimestral");
  // Configuração por turma — sobrescreve o padrão global quando definida.
  const [tipoPeriodoByTurma, setTipoPeriodoByTurma] = usePersistentState<Record<string, TipoPeriodo>>("rel_tipo_periodo_por_turma", {});
  const [configPeriodoOpen, setConfigPeriodoOpen] = useState(false);
  const getTipoPeriodoFor = (turma?: string | null): TipoPeriodo => {
    if (turma && tipoPeriodoByTurma[turma]) return tipoPeriodoByTurma[turma];
    return tipoPeriodo;
  };
  // Override de período por aluno — dá autonomia para antecipar/voltar
  // (avaliar o 1º bim do próximo aluno, refazer o 3º trimestre, etc.).
  type PeriodoAlunoOverride = { tipo: TipoPeriodo; num: number; ano: number };
  const [periodoByAluno, setPeriodoByAluno] = usePersistentState<Record<string, PeriodoAlunoOverride>>("rel_periodo_por_aluno", {});
  const qtdPeriodos = (t: TipoPeriodo) => t === "Bimestral" ? 4 : t === "Trimestral" ? 3 : t === "Semestral" ? 2 : 1;
  const nomePeriodo = (t: TipoPeriodo) => t === "Bimestral" ? "bimestre" : t === "Trimestral" ? "trimestre" : t === "Semestral" ? "semestre" : "ano letivo";
  function resolvePeriodoAluno(alunoId: string, turma?: string | null) {
    const ov = periodoByAluno[alunoId];
    const tipo: TipoPeriodo = ov?.tipo ?? getTipoPeriodoFor(turma);
    const qtd = qtdPeriodos(tipo);
    const numAuto = (() => { const m = new Date().getMonth() + 1; return Math.min(qtd, Math.ceil((m * qtd) / 12)); })();
    const num = Math.min(qtd, Math.max(1, ov?.num ?? numAuto));
    const ano = ov?.ano ?? new Date().getFullYear();
    const nome = nomePeriodo(tipo);
    const tituloLower = tipo === "Anual" ? "ano letivo" : `${num}º ${nome}`;
    const label = `${tituloLower} · ${ano}`;
    return { tipo, qtd, num, ano, nome, tituloLower, label };
  }
  const [editandoParecer, setEditandoParecer] = useState(false);
  const [parecerDraft, setParecerDraft] = useState<ParecerNarrativo | null>(null);

  // Parecer só conta como gerado se tiver texto de verdade (N1).
  const parecerTemConteudo = (p?: ParecerNarrativo | null): boolean =>
    !!p &&
    (temTexto(p.texto) ||
      temTexto(p.resumo) ||
      temTexto(p.pedagogico) ||
      (Array.isArray(p.campos) && p.campos.some((c) => temTexto(c?.texto))));

  const handleGerarParecerSofia = async (
    a: { id: string; nome: string; turma: string; pcd: string },
    opts?: { silent?: boolean; formatoOverride?: "topicos" | "texto" },
  ): Promise<boolean | "aguardar"> => {
    const formatoEfetivo = opts?.formatoOverride ?? formatoParecer;
    if (formatoEfetivo !== "topicos" && formatoEfetivo !== "texto") {
      toast.error("Selecione o formato (estruturado ou texto corrido) antes de gerar.");
      return false;
    }
    const okGate = await creditosGate.checar({ custo: CUSTOS.parecer_descritivo, acao: `Parecer descritivo — ${a.nome}` });
    if (!okGate) return false;
    setGerandoParecerId(a.id);
    try {
      const areas = areasFor(a.id, a.turma, a.pcd);
      const rub = getAlunoRubric(a.id);
      const ei = isEiAluno(a.turma, a.id);
      const linhas = areas.map((area, ai) => {
        const itens = area.comps.map((c, ci) => {
            const lbl = statusLabel(a.turma, rub[`${ai}.${ci}`], a.id);
          return `  - ${c}: ${lbl}`;
        }).join("\n");
        return `${area.area}\n${itens}`;
      }).join("\n\n");
      const leituraEscrita = resumoDoAluno(alfaDados, a.id, a.nome);
      const contextoPedagogico = pedagogicalContextForAluno(a.id, a.turma);
      const { aluno, cls, nivelTexto, anoEscolar, anoReferenciaPedagogico } = contextoPedagogico;
      // Período resolvido por aluno (override individual > padrão da turma > padrão global).
      const periodoResolvido = resolvePeriodoAluno(a.id, a.turma);
      const tipoPeriodoAluno = periodoResolvido.tipo;
      const periodoLabel = periodoResolvido.label;
      const gradeRaw = (nivelTexto || cls?.grade || "").trim();
      const isMedio = /medio|médio|EM\b/i.test(`${gradeRaw} ${anoEscolar} ${a.turma}`);
      // Converte slugs do formulário ("pre-2", "bercario-1", "2") em rótulos
      // legíveis ("Pré II (EI)", "Berçário I (EI)", "2º ano EF") antes de
      // enviar à Sofia. Sem isso, o modelo recebe o slug cru e não entende
      // que se trata de Educação Infantil.
      const prettyGrade = (raw?: string | null) => {
        const t = (raw || "").trim();
        if (!t) return "";
        const fmt = formatTurmaGrade(t);
        return fmt || t;
      };
      const anoEscolarLabel = prettyGrade(anoEscolar);
      const anoReferenciaPedagogicoLabel = prettyGrade(anoReferenciaPedagogico) || anoEscolarLabel;
      const nivelTextoLabel = prettyGrade(nivelTexto) || nivelTexto;
      const nivelEnsino = ei ? "Educação Infantil"
        : isMedio ? "Ensino Médio" : "Ensino Fundamental";
      const tipoRelatorio: ParecerNarrativo["tipo_relatorio"] = ei
        ? "parecer_descritivo"
        : isMedio ? "relatorio_medio" : "relatorio_fundamental";
      const instrucoesEI = ei
        ? `\n\nINSTRUÇÕES OBRIGATÓRIAS (Educação Infantil):\nGere um PARECER DESCRITIVO para criança da Educação Infantil. Use linguagem afetiva, humanizada e acessível à família. Cite os Campos de Experiência da BNCC Infantil trabalhados (${EI_CAMPOS_EXPERIENCIA.map(c => c.area).join("; ")}). Use os Direitos de Aprendizagem como base da avaliação (${EI_DIREITOS_APRENDIZAGEM}). NUNCA use linguagem comparativa entre crianças ou capacitista. Descreva o desenvolvimento de forma narrativa e individualizada. NUNCA mencione ou cite que a informação veio de "observações", "registros", "anotações" ou notas do(a) educador(a) — escreva sempre como conhecimento direto sobre a criança. Prefira expressões como "está desenvolvendo", "demonstra interesse em", "avança em", "em construção" — nunca "não sabe", "não consegue", "fraco" ou similares.`
        : `\n\nINSTRUÇÕES OBRIGATÓRIAS (regra de redação inviolável):\nNUNCA mencione, cite ou faça referência a que a informação veio de "observações", "registros", "anotações", "diário", "anamnese", "PEI", "rubrica BNCC" ou "notas do(a) professor(a)". Escreva sempre como conhecimento direto e consolidado sobre o(a) aluno(a). Evite expressões como "segundo as observações", "de acordo com os registros", "conforme observado", "com base na anamnese" ou "as anotações indicam" — descreva os fatos diretamente, sem citar a origem.`;
      const peiResumo = [
        a.pcd ? `Condição/PCD: ${a.pcd}` : "",
        (anoReferenciaPedagogicoLabel || anoEscolarLabel || nivelTextoLabel)
          ? `Ano/Etapa: ${anoReferenciaPedagogicoLabel || anoEscolarLabel || nivelTextoLabel}`
          : "",
        `Nível de ensino: ${nivelEnsino}`,
        aluno?.notes ? `Observações: ${aluno.notes}` : "",
        instrucoesEI,
      ].filter(Boolean).join("\n");
      // Inclusão (anamnese/PEI) só entra para alunos PCD. Para não-PCD,
      // ignoramos esses dados na geração — sem apagá-los (Opção B).
      const ehPcd = !!(a.pcd && a.pcd.trim());
      // Busca dados reais do aluno cadastrados em /inclusao (apenas se PCD)
      const anamData = ehPcd ? doInc(anamByStudent, a.id) : undefined;
      const anamResumoTexto = anamData
        ? Object.entries(anamData)
            .filter(([, v]) => v && typeof v === "object")
            .map(([k, v]) => `${k}: ${JSON.stringify(v).slice(0, 200)}`)
            .join("\n")
        : "";
      const peiDoAluno = ehPcd ? doInc(peiByStudent, a.id) : undefined;
      const peiPdi = ehPcd ? acharPeiPdi(a.id.startsWith("db:") ? a.id.slice(3) : a.id, a.nome) : undefined;
      const peiResumoCompleto = peiDoAluno
        ? [
            peiDoAluno.objetivos ? `Objetivos: ${peiDoAluno.objetivos}` : "",
            peiDoAluno.estrategias ? `Estratégias: ${peiDoAluno.estrategias}` : "",
            peiDoAluno.adaptacoes ? `Adaptações: ${peiDoAluno.adaptacoes}` : "",
            peiPdi ? resumoPeiPdi(peiPdi) : "",
            peiResumo,
          ].filter(Boolean).join("\n")
        : peiPdi
          ? [resumoPeiPdi(peiPdi), peiResumo].filter(Boolean).join("\n")
          : peiResumo;
      // Registros do diário de inclusão (inc_reg) também só entram para PCD.
      // As anotações que a professora mandou pelo WhatsApp entram para todo aluno.
      const registrosDoAluno = registrosComCelular(
        ehPcd ? doInc(regByStudent, a.id) : [],
        anotacoesCelular,
        a.id,
        a.nome,
      )
        .slice(0, 50)
        .map((r) => ({ when: r.when, cat: r.cat, body: r.body }));

      // Parecer do período anterior (do histórico) p/ a IA descrever a evolução (longitudinal).
      const anteriores = (parecerHist[a.id] || []).filter((p) => p.periodoLabel && p.periodoLabel !== periodoLabel);
      const parecerAnterior = anteriores.length ? anteriores[anteriores.length - 1] : null;
      const parecerAnteriorTexto = parecerAnterior
        ? (parecerAnterior.formato === "texto" && parecerAnterior.texto
            ? parecerAnterior.texto
            : [
                parecerAnterior.resumo, parecerAnterior.pedagogico, parecerAnterior.comportamental,
                parecerAnterior.sensorial, parecerAnterior.familia,
                parecerAnterior.avancos?.length ? `Avanços: ${parecerAnterior.avancos.join("; ")}` : "",
                parecerAnterior.desafios?.length ? `Desafios: ${parecerAnterior.desafios.join("; ")}` : "",
                parecerAnterior.comunicacao_familias,
              ].filter(Boolean).join("\n"))
        : "";

      // invocarIA só devolve com parecer de verdade (N1/N8): sem conteúdo,
      // nada é gravado, o parecer anterior do período fica e não há cobrança.
      const data = await invocarIA<{ parecer?: ParecerNarrativo }>("gerar-parecer-inclusao", {
        validar: (d) => parecerTemConteudo(d?.parecer),
        body: {
          descricaoCobranca: descricaoDoc("Parecer descritivo", a.nome),
          aluno: a.nome,
          diagnostico: a.pcd || "",
          periodo: tipoPeriodoAluno,
          intervalo: periodoLabel,
          formato: formatoEfetivo || "topicos",
          anamneseResumo: anamResumoTexto,
          peiResumo: peiResumoCompleto,
          observacoesProfessor: bnccObsByAluno[a.id]?.trim() || "",
          avaliacaoBncc: [
            linhas,
            leituraEscrita ? `Leitura e escrita (níveis confirmados pela professora)\n  - ${leituraEscrita}` : "",
            textoProvas(provasDoAluno(provas, a.nome, a.turma)),
            textoDiario(diarioEntradas, a.turma, a.nome, [a.id, a.id.replace(/^db:/, "")]),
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
        },
      });
      const parecer: ParecerNarrativo = {
        ...(data.parecer as ParecerNarrativo),
        periodoLabel,
        formato: (formatoEfetivo || "topicos") as "topicos" | "texto",
        geradoEm: new Date().toLocaleString("pt-BR"),
        tipo_relatorio: tipoRelatorio,
        nivel_ensino: nivelEnsino,
      };
      setParecerByAluno((all) => ({ ...all, [a.id]: parecer }));
      // Histórico: 1 parecer por período — substitui o mesmo período, preserva os anteriores.
      setParecerHist((h) => ({
        ...h,
        [a.id]: [...(h[a.id] || []).filter((p) => p.periodoLabel !== parecer.periodoLabel), parecer],
      }));
      const fontesUsadas: string[] = [];
      if (registrosDoAluno.length > 0) fontesUsadas.push(`${registrosDoAluno.length} registros`);
      if (anamResumoTexto) fontesUsadas.push("anamnese");
      if (peiDoAluno) fontesUsadas.push("PEI");
     if (!opts?.silent) toast.success(
        ei ? "Parecer descritivo gerado pela Sofia." : "Parecer gerado pela Sofia.",
        {
          description: fontesUsadas.length > 0
            ? `Considerou: ${fontesUsadas.join(", ")}.`
            : "Baseado na rubrica BNCC. Adicione registros e anamnese em Inclusão para enriquecer.",
          duration: 6000,
        }
      );
     void acumularTempo("relatorio_aluno", `Relatório — ${a.nome}`);
      return true;
    } catch (e) {
      toast.error(`Não consegui gerar o parecer de ${a.nome}.`, { description: mensagemAmigavel(e) });
      if (e instanceof ErroIA && e.tipo === "muitos_pedidos") return "aguardar";
      return false;
    } finally {
      setGerandoParecerId(null);
    }
  };

  // Gera o parecer de todos os alunos do filtro atual que ainda não têm parecer.
  // Sequencial (1 por vez), respeitando o gate de créditos; grava cada um no histórico.
  const handleGerarLote = async (ids?: string[], formatoArg?: "topicos" | "texto") => {
    const formatoEfetivo: "topicos" | "texto" | "" = formatoArg ?? formatoParecer;
    if (formatoEfetivo !== "topicos" && formatoEfetivo !== "texto") {
      toast.error("Selecione o formato (estruturado ou texto corrido) antes de gerar em lote.");
      return;
    }
    const base = ids && ids.length
      ? alunosLista.filter((a) => ids.includes(a.id))
      : alunosFiltered.filter((a) => !parecerByAluno[a.id]);
    const pendentes = base;
    if (pendentes.length === 0) {
      toast.info("Selecione ao menos um(a) aluno(a) para gerar em lote.");
      return;
    }
    if (!window.confirm(`Gerar agora o parecer de ${pendentes.length} aluno(s)? Isso consome créditos e pode levar alguns minutos.`)) return;
    setLote({ ativo: true, feitos: 0, total: pendentes.length, itens: pendentes.map((a) => ({ id: a.id, nome: a.nome, status: "fila" as const })) });
    let ok = 0;
    for (const a of pendentes) {
      setLote((l) => ({ ...l, itens: l.itens.map((it) => (it.id === a.id ? { ...it, status: "gerando" as const } : it)) }));
      const sucesso = await handleGerarParecerSofia({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd }, { silent: true, formatoOverride: formatoEfetivo });
      if (sucesso === true) ok += 1;
      setLote((l) => ({
        ...l,
        feitos: l.feitos + 1,
        itens: l.itens.map((it) => (it.id === a.id ? { ...it, status: sucesso === true ? ("ok" as const) : ("erro" as const) } : it)),
      }));
      // Depois de uma falha (principalmente "muitos pedidos"), dá um respiro
      // antes do próximo aluno para não falhar em cascata.
      if (sucesso !== true) await new Promise((r) => setTimeout(r, sucesso === "aguardar" ? 5000 : 2000));
    }
    setLote((l) => ({ ...l, ativo: false }));
    const falhas = pendentes.length - ok;
    if (falhas === 0) toast.success(`Lote concluído: ${ok} de ${pendentes.length} gerado(s).`);
    else toast.warning(`Lote concluído: ${ok} de ${pendentes.length} gerado(s). ${falhas} com erro: gere de novo esses alunos.`);
  };

  // Versão família: reescreve o parecer JÁ finalizado numa mensagem curta e calorosa.
  const [gerandoFamiliaId, setGerandoFamiliaId] = useState<string | null>(null);
  const handleGerarVersaoFamilia = async (a: { id: string; nome: string; turma: string }, p: ParecerNarrativo) => {
    const base = p.formato === "texto" && p.texto
      ? p.texto
      : [
          p.resumo,
          ...(p.campos?.length ? p.campos.map((c) => `${c.campo}: ${c.texto}`) : [p.pedagogico, p.comportamental, p.sensorial, p.familia]),
          p.avancos?.length ? `Avanços: ${p.avancos.join("; ")}` : "",
          p.desafios?.length ? `Pontos de atenção: ${p.desafios.join("; ")}` : "",
          p.comunicacao_familias,
        ].filter(Boolean).join("\n");
    if (!base.trim()) { toast.error("Gere o parecer antes de criar a versão para a família."); return; }
    setGerandoFamiliaId(a.id);
    try {
      const env = await invocarIA<{ versao_familia?: { texto?: string; destaques?: string[] } }>("gerar-parecer-inclusao", {
        body: { modo: "familia", textoBaseFamilia: base, aluno: a.nome, periodo: p.periodoLabel || "Bimestral", intervalo: p.periodoLabel || "" },
        validar: (d) => temTexto(d?.versao_familia?.texto),
      });
      const vf = env.versao_familia!;
      const versao_familia = { texto: String(vf.texto), destaques: vf.destaques || [], geradoEm: new Date().toLocaleString("pt-BR") };
      setParecerByAluno((all) => ({ ...all, [a.id]: { ...(all[a.id] || p), versao_familia } }));
      setParecerHist((h) => ({
        ...h,
        [a.id]: (h[a.id] || []).map((x) => (x.periodoLabel === p.periodoLabel ? { ...x, versao_familia } : x)),
      }));
      toast.success("Versão para a família gerada.");
    } catch (e) {
      toast.error("Não consegui gerar a versão para a família.", { description: mensagemAmigavel(e) });
    } finally {
      setGerandoFamiliaId(null);
    }
  };

  const turmaByName = useCallback(
    (turma?: string | null) => {
      const nome = normalizeTurmaName(turma);
      if (!nome) return null;
      return turmasDb.find((t) => normalizeTurmaName(t.name) === nome) ?? null;
    },
    [turmasDb],
  );
  const pedagogicalContextForAluno = useCallback(
    (id: string, turma?: string | null) => {
      const aluno = getStudentById(id);
      const cls = turmaByName(turma);
      const candidatos = [
        yearOverride[id],
        aluno?.anoReferenciaPedagogico,
        aluno?.anoEscolar,
        cls?.grade,
        turma,
      ]
        .map((v) => (v || "").trim())
        .filter(Boolean);
      const ehEi =
        isEi
        || isEiTurma(aluno?.anoReferenciaPedagogico)
        || isEiTurma(aluno?.anoEscolar)
        || isEiTurma(cls?.grade)
        || inferirNivelEnsino(turma || "") === "Educação Infantil";
      const nivelTexto =
        candidatos.find((v) => ehEi ? isEiTurma(v) : (inferirNivelEnsino(v) !== null || /^\d{1,2}$/.test(v)))
        ?? candidatos[0]
        ?? "";
      const anoEscolar = (aluno?.anoEscolar || cls?.grade || aluno?.anoReferenciaPedagogico || "").trim();
      const anoReferenciaPedagogico = (
        yearOverride[id]
        || aluno?.anoReferenciaPedagogico
        || (ehEi ? aluno?.anoEscolar : "")
        || cls?.grade
        || aluno?.anoEscolar
        || ""
      ).trim();
      return { aluno, cls, ehEi, nivelTexto, anoEscolar, anoReferenciaPedagogico };
    },
    [getStudentById, isEi, turmaByName, yearOverride],
  );
  const yearForAluno = (id: string, turma: string): string => {
    const { ehEi, anoReferenciaPedagogico, anoEscolar, nivelTexto } = pedagogicalContextForAluno(id, turma);
    if (ehEi) return ""; // Educação Infantil não usa ano do Fundamental
    const g = (anoReferenciaPedagogico || anoEscolar || nivelTexto).replace(/\D/g, "");
    return g && YEAR_OPTIONS.includes(g) ? g : ""; // sem chute para o 2º ano
  };
  const curriculoParaTurma = useCallback(
    (turma?: string | null) => {
      const turmaAtual = turmaByName(turma);
      if (!turmaAtual?.curriculo_id) return null;
      return curriculosAtivos.find((c) => c.id === turmaAtual.curriculo_id) ?? null;
    },
    [curriculosAtivos, turmaByName],
  );
  const labelAvaliacaoParaTurma = useCallback(
    (turma?: string | null, alunoId?: string) => {
      // EI: rótulo dedicado, independente de currículo municipal.
      const cls = turmaByName(turma || "");
      const contextoAluno = alunoId ? pedagogicalContextForAluno(alunoId, turma) : null;
      if (
        contextoAluno?.ehEi
        || isEi
        || isEiTurma(cls?.grade)
        || inferirNivelEnsino(turma || "") === "Educação Infantil"
      ) {
        return "Avaliar Campos de Experiência";
      }
      const curriculo = curriculoParaTurma(turma);
      if (!curriculo) return "Avaliar BNCC";
      return `Avaliar ${curriculo.municipio}${curriculo.estado ? ` (${curriculo.estado})` : ""}`;
    },
    [curriculoParaTurma, turmaByName, pedagogicalContextForAluno, isEi],
  );
  // EI por aluno: usa o grade da turma (ex.: "pre-2", "maternal-1").
  const isEiAluno = (turma: string, alunoId?: string): boolean => {
    if (isEi) return true; // perfil docente em EI: trata tudo como EI
    if (alunoId) return pedagogicalContextForAluno(alunoId, turma).ehEi;
    const cls = turmaByName(turma);
    return isEiTurma(cls?.grade) || inferirNivelEnsino(turma) === "Educação Infantil";
  };
  // Status (rubrica) adaptado por nível.
  const statusListFor = (turma: string, alunoId?: string) =>
    isEiAluno(turma, alunoId) ? BNCC_STATUS_EI : BNCC_STATUS;
  const statusLabel = (turma: string, k?: BnccStatus, alunoId?: string) =>
    (statusListFor(turma, alunoId).find((x) => x.k === k)?.label) || "Não observada";

  const areasFor = (id: string, turma: string, pcd?: string): BnccArea[] => {
    // Educação Infantil tem prioridade absoluta: sempre usar os Campos de
    // Experiência da BNCC Infantil, mesmo quando há currículo municipal
    // configurado (currículos costumam ser do Ensino Fundamental).
    if (isEiAluno(turma, id)) {
      const base = EI_CAMPOS_EXPERIENCIA;
      if (pcd) return [...base, { area: "Inclusão (PEI)", comps: BNCC_INCLUSAO }];
      return base;
    }
    const curriculoDaTurma = curriculoParaTurma(turma);
    // Quando há currículo municipal ativo, agrupa as habilidades por disciplina
    // e usa como competências no modal — substituindo a lista BNCC hardcoded.
    if (curriculoDaTurma && Array.isArray(curriculoDaTurma.habilidades) && curriculoDaTurma.habilidades.length > 0) {
      const turmaAtual = turmaByName(turma);
      const alvoAno = yearOverride[id] || formatTurmaGrade(turmaAtual?.grade) || turmaAtual?.grade || turma;
      const habFiltradas = curriculoDaTurma.habilidades.filter((h) => matchAnoCurriculo(alvoAno, h.ano));
      const habs = habFiltradas.length > 0 ? habFiltradas : curriculoDaTurma.habilidades;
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
    const base = bnccAreasFor(yearForAluno(id, turma));
    if (pcd) return [...base, { area: "Inclusão (PEI)", comps: BNCC_INCLUSAO }];
    return base;
  };
  const competKeysFor = (id: string, turma: string, pcd?: string) => {
    const out: string[] = [];
    areasFor(id, turma, pcd).forEach((a, i) => a.comps.forEach((_c, j) => out.push(`${i}.${j}`)));
    return out;
  };
  const getAlunoRubric = (id: string) => bnccByAluno[id] || {};
  const setAlunoStatus = (id: string, key: string, status: BnccStatus) =>
    setBnccByAluno((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [key]: status } }));
  const setAreaStatus = (id: string, areaIdx: number, count: number, status: BnccStatus) =>
    setBnccByAluno((prev) => {
      const cur = { ...(prev[id] || {}) };
      for (let j = 0; j < count; j++) cur[`${areaIdx}.${j}`] = status;
      return { ...prev, [id]: cur };
    });
  const clearAreaStatus = (id: string, areaIdx: number, count: number) =>
    setBnccByAluno((prev) => {
      const cur = { ...(prev[id] || {}) };
      for (let j = 0; j < count; j++) delete cur[`${areaIdx}.${j}`];
      return { ...prev, [id]: cur };
    });
  const cycleStatus = (cur: BnccStatus | undefined): BnccStatus => {
    const order: BnccStatus[] = ["no", "na", "ed", "co"];
    return order[(order.indexOf(cur || "no") + 1) % order.length];
  };
  const computeProgress = (id: string, turma: string, pcd?: string) => {
    const rub = getAlunoRubric(id);
    const keys = competKeysFor(id, turma, pcd);
    let preenchido = 0; let pesoTotal = 0; let pontos = 0;
    let naoObservadas = 0; let semAvaliacao = 0;
    let consolidados = 0; let emDesenvolvimento = 0;
    keys.forEach((k) => {
      const s = rub[k];
      if (!s) { semAvaliacao += 1; return; }
      if (s === "no") { naoObservadas += 1; return; }
      preenchido += 1;
      pesoTotal += 3;
      if (s === "ed") { pontos += 2; emDesenvolvimento += 1; }
      else if (s === "co") { pontos += 3; consolidados += 1; }
    });
    // Itens marcados como "Não observada" são desconsiderados do denominador.
    const universo = Math.max(0, keys.length - naoObservadas);
    const pctPreenchido = universo > 0 ? Math.round((preenchido / universo) * 100) : 0;
    const pctDesempenho = pesoTotal ? Math.round((pontos / pesoTotal) * 100) : 0;
    // Na Educação Infantil não há nota (LDB, art. 31): o resumo mostra marcos
    // descritivos em vez de porcentagem de desempenho.
    const resumo = isEiAluno(turma, id)
      ? `${consolidados} ${consolidados === 1 ? "conquista consolidada" : "conquistas consolidadas"} · ${emDesenvolvimento} em desenvolvimento`
      : `Desempenho ${pctDesempenho}%`;
    return { pctPreenchido, pctDesempenho, naoObservadas, semAvaliacao, total: keys.length, resumo };
  };

  // ===== Helpers de impressão (parecer único e em lote) =====
  const escHtmlBasic = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  /** Bloco editorial de identificação: só renderiza campos preenchidos. */
  const buildIdentBlock = (info: {
    aluno: { nome: string; turma?: string; pcd?: string };
    escola?: string;
    professor?: string;
    periodo?: string;
  }): string => {
    const fields: Array<{ label: string; value: string }> = [];
    if (info.aluno.nome) fields.push({ label: "Estudante", value: info.aluno.nome });
    if (info.aluno.turma) fields.push({ label: "Turma", value: info.aluno.turma });
    if (info.escola) fields.push({ label: "Escola", value: info.escola });
    if (info.periodo) fields.push({ label: "Período avaliado", value: info.periodo });
    if (info.professor) fields.push({ label: "Professor(a)", value: info.professor });
    if (info.aluno.pcd) fields.push({ label: "PCD", value: info.aluno.pcd });
    if (fields.length === 0) return "";
    const cells = fields
      .map(
        (f) => `<div class="field-box">
    <div class="field-label">${escHtmlBasic(f.label)}</div>
    <div class="field-value">${escHtmlBasic(f.value)}</div>
  </div>`,
      )
      .join("");
    return `<div class="grid-2">${cells}</div>`;
  };

  const buildReportBodyFor = (a: { id: string; nome: string; turma: string; pcd: string }) => {
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const ulHtml = (arr?: string[]) => (arr && arr.length ? `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
    const areas = areasFor(a.id, a.turma, a.pcd);
    const rub = getAlunoRubric(a.id);
    const dataStr = new Date().toLocaleDateString("pt-BR");
    const aluno = getStudentById(a.id);
      const cls = turmaByName(a.turma);
    const escola = dashSchools.find((s) => s.name === cls?.school);
    const parecerAluno = parecerByAluno[a.id] || null;
    const parecerHtml = parecerAluno
      ? (parecerAluno.formato === "texto" && parecerAluno.texto
          ? `<section><h2>Parecer descritivo</h2><div>${esc(parecerAluno.texto).split(/\n+/).map((p) => `<p style="text-align:justify;margin:0 0 8pt;">${p}</p>`).join("")}</div></section>`
          : `<section><h2>Parecer descritivo</h2>
              ${parecerAluno.evolucao ? `<h3>Evolução no período</h3><p>${esc(parecerAluno.evolucao)}</p>` : ""}
              ${parecerAluno.resumo ? `<p><b>Resumo:</b> ${esc(parecerAluno.resumo)}</p>` : ""}
              ${parecerAluno.campos?.length ? parecerAluno.campos.map((c) => `<h3>${esc(c.campo)}</h3><p>${esc(c.texto)}</p>`).join("") : ""}
              ${parecerAluno.pedagogico ? `<h3>Pedagógico</h3><p>${esc(parecerAluno.pedagogico)}</p>` : ""}
              ${parecerAluno.comportamental ? `<h3>Comportamental</h3><p>${esc(parecerAluno.comportamental)}</p>` : ""}
              ${parecerAluno.sensorial ? `<h3>Sensorial</h3><p>${esc(parecerAluno.sensorial)}</p>` : ""}
              ${parecerAluno.familia ? `<h3>Família</h3><p>${esc(parecerAluno.familia)}</p>` : ""}
              ${parecerAluno.avancos?.length ? `<h3>Avanços</h3>${ulHtml(parecerAluno.avancos)}` : ""}
              ${parecerAluno.desafios?.length ? `<h3>Desafios</h3>${ulHtml(parecerAluno.desafios)}` : ""}
              ${parecerAluno.encaminhamentos?.length ? `<h3>Encaminhamentos</h3>${ulHtml(parecerAluno.encaminhamentos)}` : ""}
              ${parecerAluno.comunicacao_familias ? `<h3>Comunicação à família</h3><p>${esc(parecerAluno.comunicacao_familias)}</p>` : ""}
              <div style="margin-top:14px;border:1px solid #555;border-radius:6px;padding:7px 10px;font-size:10px;color:#333;line-height:1.4;">Gerado a partir de registros · sem invenção de fatos · estruturado ${(parecerAluno.tipo_relatorio === "parecer_descritivo" || /infantil/i.test(String(parecerAluno.nivel_ensino || ""))) ? "pelos campos de experiência da BNCC" : "pela BNCC"} · revisado pela professora.</div>
            </section>`)
      : "";
    // Habilidades BNCC removidas do documento exportado — manter somente texto corrido.
    void areas; void rub;
    return `<article class="report">
<h1>Parecer descritivo · ${esc(a.nome)}</h1>
${buildIdentBlock({ aluno: a, escola: escola?.name, professor: user.name, periodo: resolvePeriodoAluno(a.id, a.turma).tituloLower })}
${aluno?.notes ? `<section><h2>Observações</h2><p>${esc(aluno.notes)}</p></section>` : ""}
${parecerHtml}
<div class="sig">
  <div>Professor(a) responsável<br/>${esc(user.name || "")}</div>
  <div>Coordenação pedagógica</div>
  <div>Família / Responsável</div>
</div>
<div class="foot">Documento gerado em ${esc(dataStr)} · Sofia · Pareceres descritivos</div>
</article>`;
  };

  // Apenas regras de quebra de página — toda a tipografia/cores
  // herdam do CSS editorial (editorialPrint.ts).
  const PRINT_CSS = `
.report{page-break-after:always;}
.report:last-of-type{page-break-after:auto;}
.sig{ page-break-inside:avoid; break-inside:avoid; }
`;

  const printBatchReports = (alunos: { id: string; nome: string; turma: string; pcd: string }[]) => {
    if (alunos.length === 0) { toast.error("Selecione ao menos um aluno."); return; }
    const bodies = alunos.map((a) => buildReportBodyFor(a)).join("\n");
    const html = wrapStandardPrintHtml(`Pareceres · ${alunos.length} aluno(s)`, bodies, {
      extraCss: PRINT_CSS,
      professorNome: user.name,
      docType: "parecer",
    });
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    document.body.appendChild(iframe);
    iframe.contentDocument!.open();
    iframe.contentDocument!.write(html);
    iframe.contentDocument!.close();
    iframe.onload = () => {
      try { iframe.contentWindow!.focus(); iframe.contentWindow!.print(); } catch { /* ignore */ }
      setTimeout(() => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); }, 1000);
    };
    toast.success(`Imprimindo ${alunos.length} parecer(es) — escolha 'Salvar como PDF' se preferir.`);
  };

  // Deriva valores do SofiaContext (fallback) — os valores REAIS são recalculados
  // mais abaixo a partir da `alunosLista` desta página (estado real do usuário).
  const alunosCount = combinedStudents.length > 0 ? combinedStudents.length : ctx.dataState.alunos_count;

  // Tempo economizado nesta página = soma das ações de relatórios realizadas
  // pelo usuário (fonte única: `tempo_economizado_historico`). Esse valor já está
  // incluído no contador global "Tempo devolvido a você" do Dashboard.
  const { minutos: totalSavedMin } = useTempoEconomizado({
    acoes: ["relatorio_aluno", "relatorio_ia", "relatorio_pcd"],
  });
  const animatedMin = useAnimatedNumber(totalSavedMin, 900);
  const savedH = Math.floor(animatedMin / 60);
  const savedM = Math.round(animatedMin % 60);
  const [bump, setBump] = useState(false);
  const prevTotalRef = useRef(totalSavedMin);
  useEffect(() => {
    if (prevTotalRef.current !== totalSavedMin) {
      prevTotalRef.current = totalSavedMin;
      setBump(true);
      const t = setTimeout(() => setBump(false), 700);
      return () => clearTimeout(t);
    }
  }, [totalSavedMin]);
  // Período de avaliação selecionado pelo professor (Bimestral/Trimestral/Semestral/Anual)
  // Quando o usuário filtra por uma turma específica, o banner respeita a periodicidade configurada
  // para aquela turma; caso contrário, usa o padrão global.
  const tipoPeriodoEfetivo: TipoPeriodo = filterTurma && filterTurma !== "Todas"
    ? getTipoPeriodoFor(filterTurma)
    : tipoPeriodo;
  const periodoQtd = tipoPeriodoEfetivo === "Bimestral" ? 4 : tipoPeriodoEfetivo === "Trimestral" ? 3 : tipoPeriodoEfetivo === "Semestral" ? 2 : 1;
  const periodoNum = (() => { const m = new Date().getMonth() + 1; return Math.min(periodoQtd, Math.ceil((m * periodoQtd) / 12)); })();
  const periodoNomeLower = tipoPeriodoEfetivo === "Bimestral" ? "bimestre" : tipoPeriodoEfetivo === "Trimestral" ? "trimestre" : tipoPeriodoEfetivo === "Semestral" ? "semestre" : "ano letivo";
  const periodoNomeUpper = periodoNomeLower.toUpperCase();
  const periodoOrdinal = tipoPeriodoEfetivo === "Anual" ? "" : `${periodoNum}º `;
  const periodoTituloUpper = tipoPeriodoEfetivo === "Anual" ? "ANO LETIVO" : `${periodoNomeUpper} ${periodoNum}º`;
  const periodoTituloLower = tipoPeriodoEfetivo === "Anual" ? "ano letivo" : `${periodoNum}º ${periodoNomeLower}`;
  const isPro = ctx.user.plano === "pro" || combinedStudents.length > 0;
  const alunoFoco = ctx.entity.todos_alunos_pcd[0]?.nome || "o primeiro aluno";

  // Lista por aluno (estado Pro)
  const alunosLista = useMemo(() => {
    type Item = { id: string; nome: string; turma: string; pcd: string; status: "done" | "draft" | "review" | "todo"; statusLabel: string; naoObservadas: number };
    const STATUS_LABEL: Record<Item["status"], string> = {
      todo: "A fazer", draft: "Rascunho", review: "Para revisar", done: "Finalizado",
    };
    const deriveStatus = (id: string, turma: string, pcd: string): { status: Item["status"]; naoObservadas: number } => {
      const { pctPreenchido, naoObservadas, total } = computeProgress(id, turma, pcd);
      const temParecer = Boolean(parecerByAluno[id]);
      if (temParecer) return { status: "done", naoObservadas };
      if (total === 0) return { status: "todo", naoObservadas };
      // pctPreenchido considera apenas o universo avaliável (exclui "Não observada").
      if (pctPreenchido >= 100) return { status: "review", naoObservadas };
      if (pctPreenchido > 0) return { status: "draft", naoObservadas };
      return { status: "todo", naoObservadas };
    };
    if (combinedStudents.length > 0) {
      return combinedStudents.map((s): Item => {
        const id = s.id;
        const turma = s.classRef || "";
        const pcd = s.pcd && s.pcd !== "nao" ? s.pcd : "";
        const { status, naoObservadas } = deriveStatus(id, turma, pcd);
        return { id, nome: s.name, turma, pcd, status, statusLabel: STATUS_LABEL[status], naoObservadas };
      });
    }
    if (!isPro || alunosCount === 0) return [] as Item[];
    const out: Item[] = [];
    const pcd = ctx.entity.todos_alunos_pcd;
    for (let i = 0; i < alunosCount; i++) {
      const nome = i < pcd.length ? pcd[i].nome : `Aluno(a) ${i + 1}`;
      const id = `al-${i}`;
      const turma = ctx.entity.turma_atual?.nome || "";
      const { status, naoObservadas } = deriveStatus(id, turma, "");
      out.push({ id, nome, turma, pcd: "", status, statusLabel: STATUS_LABEL[status], naoObservadas });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPro, alunosCount, ctx.entity.todos_alunos_pcd, ctx.entity.turma_atual, combinedStudents, bnccByAluno, parecerByAluno, yearOverride]);

  const alunosFiltered = useMemo(() => alunosLista.filter((a) => {
    if (tab !== "all" && a.status !== tab) return false;
    if (search && !a.nome.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterTurma !== "Todas" && a.turma !== filterTurma) return false;
    if (filterPcd === "Apenas PCD" && !a.pcd) return false;
    return true;
  }), [alunosLista, tab, search, filterTurma, filterPcd]);

  // Contagens reais derivadas da lista de alunos (PROGRESSO DO BIMESTRE / KPIs).
  const finalizados = alunosLista.filter((a) => a.status === "done").length;
  const rascunhos = alunosLista.filter((a) => a.status === "draft").length;
  const aRevisar = alunosLista.filter((a) => a.status === "review").length;
  const aFazer = alunosLista.filter((a) => a.status === "todo").length;
  const totalAlunos = alunosLista.length || alunosCount;
  const pct = totalAlunos > 0 ? Math.round((finalizados / totalAlunos) * 100) : 0;
  const restantes = Math.max(0, totalAlunos - finalizados);

  // Valores reais para o banner — refletem a página, não dados mockados.
  // "Iniciado" = qualquer aluno com observação preenchida ou parecer gerado.
  const iniciados = rascunhos + aRevisar + finalizados;
  const totalBim = iniciados;
  // Estimativa: cada parecer finalizado economiza ~30min de redação manual.
  const horasEcon = Math.round((finalizados * 45) / 60);

  // Bubble Sofia contextual (proativo)
  const bubbleMsg = (() => {
    if (!isPro) return null;
    if (totalBim === 0 && alunosCount > 0) return `${alunosCount} alunos prontos pra parecer. Gero todos em rascunho de uma vez ou começamos pelo ${alunoFoco}?`;
    if (pct >= 100) return `${periodoTituloLower.charAt(0).toUpperCase()}${periodoTituloLower.slice(1)} fechado! 🧡 ${horasEcon}h economizadas. Quer exportar tudo em PDF pra coordenação?`;
    if (pct > 0 && pct < 100) return `${finalizados} prontos, faltam ${restantes}. Sigo gerando ou você quer revisar antes?`;
    return null;
  })();

  const filtered = useMemo(() => {
    return PARECERES.filter((p) => {
      if (tab !== "all" && p.status !== tab) return false;
      if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (filterPcd === "Apenas PCD" && !p.pcd) return false;
      return true;
    });
  }, [tab, search, filterPcd]);

  const goSofia = (p: Parecer) => navigate({ to: "/assistente", search: { aluno: p.id } as never });
  const goEdit = (p: Parecer) => navigate({ to: "/assistente", search: { aluno: p.id, mode: "editar" } as never });
  const goLote = () => navigate({ to: "/assistente", search: { mode: "lote" } as never });

  const handleAction = (p: Parecer, action?: string) => {
    if (action === "sofia") goSofia(p);
    else if (action === "edit") goEdit(p);
    else if (action === "preview") setPreview(p);
  };

  const Dropdown = ({ id, options, value, onChange }: { id: string; options: string[]; value: string; onChange: (v: string) => void }) =>
    openDropdown === id ? (
      <div className="rel-dropdown" role="menu" onClick={(e) => e.stopPropagation()}>
        {options.map((o) => (
          <button
            key={o}
            type="button"
            aria-checked={value === o}
            role="menuitemradio"
            onClick={(e) => { e.stopPropagation(); onChange(o); setOpenDropdown(null); }}
          >{o}</button>
        ))}
      </div>
    ) : null;

  return (
    <div className="pn rel-root">
      <style dangerouslySetInnerHTML={{ __html: painelTokensCss + tempoChipCss + css + emptyStateCss + painelCss }} />
      <PainelNav />

      <main className="rel-main">

        <div className="rel-page">
          <div className="pn-strip rel-strip">
            <TempoChip id="rel-kpi-horas" />
            {totalAlunos > 0 && (
              <span className="pn-chip rel-prog-chip" title={`Pareceres finalizados no ${periodoNomeLower}`}>
                <span className="rel-prog-bar" aria-hidden><i style={{ width: `${pct}%` }} /></span>
                <span><b>{finalizados}/{totalAlunos}</b> finalizados no {periodoNomeLower}</span>
              </span>
            )}
          </div>
          <h1 className="rel-title">{isEi ? "Relatórios de desenvolvimento" : "Pareceres"}</h1>

          <h2 className="rel-block-title">O que você quer fazer?</h2>
          <div className="rel-actions">
            <button
              type="button"
              className="rel-action main"
              onClick={abrirLoteSelecao}
              disabled={lote.ativo}
            >
              <span className="ic"><Sparkles size={22} /></span>
              <span className="tx">
                <b>{lote.ativo ? `Gerando ${lote.feitos}/${lote.total}…` : (isEi ? "Gerar relatórios em lote" : "Gerar pareceres em lote")}</b>
                <small>A Sofia escreve de todos os alunos que ainda faltam.</small>
              </span>
            </button>
            <button type="button" className="rel-action" onClick={abrirNovoAluno}>
              <span className="ic sky"><UserPlus size={22} /></span>
              <span className="tx"><b>Cadastrar aluno</b><small>Adicione um aluno e escolha a turma.</small></span>
            </button>
            <button type="button" className="rel-action" onClick={abrirImpressaoLote}>
              <span className="ic sun"><Download size={22} /></span>
              <span className="tx"><b>Imprimir ou baixar PDF</b><small>Escolha vários alunos e baixe de uma vez.</small></span>
            </button>
            <button type="button" className="rel-action" onClick={() => setEditorOpen(true)}>
              <span className="ic lilac"><FileText size={22} /></span>
              <span className="tx"><b>Editor de relatório</b><small>Monte um relatório livre, do seu jeito.</small></span>
            </button>
            <button type="button" className="rel-action" onClick={() => setConfigPeriodoOpen(true)}>
              <span className="ic coral"><Settings size={22} /></span>
              <span className="tx"><b>Período de avaliação</b><small>Agora: {tipoPeriodo}. Mude geral ou por turma.</small></span>
            </button>
            <button type="button" className="rel-action" onClick={() => setTutorialOpen(true)}>
              <span className="ic ink"><PlayCircle size={22} /></span>
              <span className="tx"><b>Como funciona</b><small>Veja em 60 segundos como gerar um parecer.</small></span>
            </button>
          </div>
          <RelatorioDialog open={editorOpen} onOpenChange={setEditorOpen} />

          <h2 className="rel-block-title">Situação do {periodoNomeLower}</h2>
          {/* KPIs */}
          <div className="rel-kpis">
            <div
              className="rel-kpi"
              role="button"
              tabIndex={0}
              onClick={() => setStatusModal("todo")}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setStatusModal("todo"); } }}
              style={{ cursor: "pointer" }}
              aria-label={`Ver ${aFazer} aluno(s) a fazer`}
            >
              <div className="rel-kpi-top"><span className="rel-kpi-label">A fazer</span><div className="rel-kpi-icon amber"><Clock size={15} strokeWidth={2.2} /></div></div>
              <div className="rel-kpi-num">{aFazer}<small> alunos</small></div>
              <div className="rel-kpi-foot">{aFazer > 0 ? `${aFazer} pendente(s)` : "—"}</div>
            </div>
            <div
              className="rel-kpi"
              role="button"
              tabIndex={0}
              onClick={() => setStatusModal("draft")}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setStatusModal("draft"); } }}
              style={{ cursor: "pointer" }}
              aria-label={`Ver ${rascunhos} aluno(s) em rascunho`}
            >
              <div className="rel-kpi-top"><span className="rel-kpi-label">Em rascunho</span><div className="rel-kpi-icon violet"><Edit3 size={15} strokeWidth={2.2} /></div></div>
              <div className="rel-kpi-num">{rascunhos}<small> pareceres</small></div>
              <div className="rel-kpi-foot">{rascunhos > 0 ? "aguardando revisão" : "—"}</div>
            </div>
            <div
              className="rel-kpi"
              id="rel-kpi-pareceres"
              role="button"
              tabIndex={0}
              onClick={() => setStatusModal("done")}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setStatusModal("done"); } }}
              style={{ cursor: "pointer" }}
              aria-label={`Ver ${finalizados} aluno(s) finalizados`}
            >
              <div className="rel-kpi-top"><span className="rel-kpi-label">Finalizados</span><div className="rel-kpi-icon green"><CheckCircle2 size={15} strokeWidth={2.2} /></div></div>
              <div className="rel-kpi-num">{finalizados}<small>/{alunosCount}</small></div>
              <div className="rel-kpi-foot">{pct}% do {periodoNomeLower}</div>
            </div>
          </div>


          {bubbleMsg && (
            <div className="rel-sofia-bubble" style={{ marginTop: 18, background: "#FFE2A8", border: "1.5px solid #14161F", borderRadius: 14, padding: "16px 18px", color: "#14161F", display: "flex", gap: 14, alignItems: "center" }}>
              <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#0B7A55", display: "grid", placeItems: "center" }}><Sparkles size={16} color="#fff" /></div>
              <div style={{ flex: 1, fontSize: 14, lineHeight: 1.5 }}>{bubbleMsg}</div>
              <button onClick={goLote} style={{ background: "#0B7A55", color: "#fff", padding: "9px 14px", borderRadius: 10, fontWeight: 700, fontSize: 13, border: "2px solid #14161F", cursor: "pointer" }}>Continuar com a Sofia</button>
            </div>
          )}

          {/* Section header */}
          <div className="rel-sec-head">
            <div>
              <h2>{isEi ? "Relatórios" : "Pareceres"} deste {periodoNomeLower}</h2>
              <p>Filtre por status, turma ou aluno. Clique para gerar com a Sofia ou abrir o rascunho.</p>
            </div>
          </div>

          {/* Filters */}
          <div className="rel-filters" id="rel-filters-anchor">
            <div className="rel-tabs" role="tablist">
              {TABS.map((t) => {
                const count = t.key === "all"
                  ? alunosLista.length
                  : alunosLista.filter((a) => a.status === t.key).length;
                return (
                  <button key={t.key} role="tab" aria-selected={tab === t.key}
                    className={"rel-tab" + (tab === t.key ? " active" : "")}
                    onClick={() => setTab(t.key)}>
                    {t.label} <span className="count">{count}</span>
                  </button>
                );
              })}
            </div>
            <div className="rel-divider" />
            <div
              className="rel-pill"
              role="button"
              tabIndex={0}
              aria-haspopup="menu"
              aria-expanded={openDropdown === "periodo"}
              onClick={() => setOpenDropdown(openDropdown === "periodo" ? null : "periodo")}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenDropdown(openDropdown === "periodo" ? null : "periodo"); } }}
              title="Período de avaliação usado nos banners e na geração de pareceres"
              style={{ background: "var(--paper-2)" }}
            >
              <Calendar size={13} /> Período · {tipoPeriodo} <ChevronDown size={11} strokeWidth={2.4} />
              <Dropdown id="periodo" value={tipoPeriodo} onChange={(v) => setTipoPeriodo(v as TipoPeriodo)}
                options={["Bimestral", "Trimestral", "Semestral", "Anual"]} />
            </div>
            <div
              className="rel-pill"
              role="button"
              tabIndex={0}
              aria-haspopup="menu"
              aria-expanded={openDropdown === "turma"}
              onClick={() => setOpenDropdown(openDropdown === "turma" ? null : "turma")}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenDropdown(openDropdown === "turma" ? null : "turma"); } }}
            >
              <Calendar size={13} /> Turma · {filterTurma} <ChevronDown size={11} strokeWidth={2.4} />
              <Dropdown id="turma" value={filterTurma} onChange={setFilterTurma}
                options={["Todas", ...dashClasses.map((c) => c.name)]} />
            </div>
            <div
              className="rel-pill"
              role="button"
              tabIndex={0}
              aria-haspopup="menu"
              aria-expanded={openDropdown === "pcd"}
              onClick={() => setOpenDropdown(openDropdown === "pcd" ? null : "pcd")}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenDropdown(openDropdown === "pcd" ? null : "pcd"); } }}
            >
              <Filter size={13} /> {filterPcd === "Todos" ? "PCD" : `PCD · ${filterPcd}`} <ChevronDown size={11} strokeWidth={2.4} />
              <Dropdown id="pcd" value={filterPcd} onChange={setFilterPcd}
                options={["Todos", "Apenas PCD"]} />
            </div>
            <div className="rel-search-mini">
              <Search size={13} color="#7a8194" />
              <input placeholder="Buscar aluno..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar aluno" />
            </div>
          </div>

          {/* Cards grid */}

          {/* Cards grid */}
          <div className="rel-grid">
            {studentsLoading && combinedStudents.length === 0 ? (
              Array.from({ length: 6 }).map((_, i) => (
                <article key={`sk-${i}`} className="rel-card" style={{ pointerEvents: "none" }}>
                  <div className="rel-card-head">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="rel-stu" style={{ flex: 1 }}>
                      <Skeleton className="h-3 w-32 mb-2" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-4 w-24 mt-2" />
                  <Skeleton className="h-2 w-full mt-3" />
                  <Skeleton className="h-2 w-2/3 mt-2" />
                </article>
              ))
            ) : null}
            {!studentsLoading && filtered.length === 0 && alunosFiltered.length === 0 && (
              <EmptyState
                icon="📝"
                title="Nenhum parecer gerado ainda."
                description="Cadastre seus alunos e gere o primeiro parecer descritivo com a Sofia."
                ctaLabel="Gerar primeiro parecer"
                onCta={goLote}
              />
            )}

            {!studentsLoading && alunosFiltered.map((a) => (
              <article
                key={a.id}
                className={`rel-card${isMobile && !expandedCards.has(a.id) ? " m-collapsed" : ""}`}
                onClick={() => setAlunoModal({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd, status: a.status, statusLabel: a.statusLabel })}
                style={{ cursor: "pointer" }}
              >
                <div className="rel-card-head">
                  <div className="rel-av">{a.nome.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</div>
                  <div className="rel-stu">
                    <b>{nomeExibicao(a.nome)}</b>
                    <small>{a.turma || ctx.entity.turma_atual?.nome || "Sem turma"} · {resolvePeriodoAluno(a.id, a.turma).tituloLower}</small>
                  </div>
                  {a.pcd && <span className="rel-badge pcd">PCD</span>}
                  {isMobile && (
                    <button
                      type="button"
                      className="rel-mcol-btn"
                      aria-label={expandedCards.has(a.id) ? "Recolher" : "Expandir"}
                      onClick={(e) => { e.stopPropagation(); toggleCard(a.id); }}
                    >
                      <ChevronDown size={18} style={{ transform: expandedCards.has(a.id) ? "rotate(180deg)" : "rotate(0deg)", transition: "transform .15s" }} />
                    </button>
                  )}
                </div>
                <span className={"rel-status " + a.status}><span className="dot" />{a.statusLabel}</span>
                {(() => {
                   const { pctPreenchido, resumo, naoObservadas } = computeProgress(a.id, a.turma, a.pcd);
                  return (
                    <div style={{ marginTop: 6 }}>
                      <div className="rel-card-prog">
                        <span>{pctPreenchido === 0 ? "Avaliação ainda não começou" : `Avaliação ${pctPreenchido}% feita`}</span>
                        {pctPreenchido > 0 && <span>{resumo}</span>}
                      </div>
                      <div className="rel-progress"><i style={{ width: `${pctPreenchido}%` }} /></div>
                      {a.status === "done" && pctPreenchido < 50 && (
                        <div style={{ marginTop: 6, fontSize: 11.5, fontWeight: 600, color: "#92400E" }}>
                          Parecer finalizado com só {pctPreenchido}% da avaliação feita. Vale completar e gerar de novo.
                        </div>
                      )}
                      {naoObservadas > 0 && (
                        <div
                          title="Itens marcados como 'Não observada' não entram no cálculo. Avalie-os para refletir no parecer."
                          style={{ marginTop: 6, display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 8px", borderRadius: 999, background: "#E8F6EF", color: "#064E36", border: "1px solid #CDEFE2", fontSize: 11, fontWeight: 600 }}
                        >
                          <span aria-hidden>⚠</span>
                          {naoObservadas} {naoObservadas === 1 ? "item não observado" : "itens não observados"}
                        </div>
                      )}
                    </div>
                  );
                })()}
                <div className="rel-card-foot" style={{ flexWrap: "wrap" }} onClick={(e) => e.stopPropagation()}>
                  {(() => {
                    const per = resolvePeriodoAluno(a.id, a.turma);
                    const override = periodoByAluno[a.id];
                    const setOv = (next: Partial<PeriodoAlunoOverride>) => {
                      setPeriodoByAluno((prev) => ({
                        ...prev,
                        [a.id]: {
                          tipo: next.tipo ?? per.tipo,
                          num: Math.min(qtdPeriodos(next.tipo ?? per.tipo), Math.max(1, next.num ?? per.num)),
                          ano: next.ano ?? per.ano,
                        },
                      }));
                    };
                    const limparOv = () => setPeriodoByAluno((prev) => { const cp = { ...prev }; delete cp[a.id]; return cp; });
                    const labelPeriodo = per.tipo === "Anual" ? "Ano letivo" : `${per.num}º ${per.nome}`;
                    if (!override && !periodoAberto.has(a.id)) {
                      return (
                        <button
                          type="button"
                          className="rel-per-link"
                          onClick={() => setPeriodoAberto((prev) => new Set(prev).add(a.id))}
                          title="Usar outro período só para este aluno"
                        >
                          {labelPeriodo} · <u>mudar</u>
                        </button>
                      );
                    }
                    return (
                      <div style={{ width: "100%", display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", background: "#FBFAF6", border: "1px solid var(--line-soft)", borderRadius: 8, marginBottom: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)" }}>Período</span>
                        <button
                          type="button"
                          onClick={() => setOv({ num: per.num - 1 })}
                          disabled={per.tipo === "Anual" || per.num <= 1}
                          aria-label="Período anterior"
                          style={{ background: "transparent", border: "1px solid var(--line-soft)", borderRadius: 6, padding: 2, cursor: (per.tipo === "Anual" || per.num <= 1) ? "not-allowed" : "pointer", opacity: (per.tipo === "Anual" || per.num <= 1) ? 0.4 : 1 }}
                        ><ChevronLeft size={13} /></button>
                        <b style={{ fontSize: 12, minWidth: 86, textAlign: "center" }}>{labelPeriodo}</b>
                        <button
                          type="button"
                          onClick={() => setOv({ num: per.num + 1 })}
                          disabled={per.tipo === "Anual" || per.num >= per.qtd}
                          aria-label="Próximo período"
                          style={{ background: "transparent", border: "1px solid var(--line-soft)", borderRadius: 6, padding: 2, cursor: (per.tipo === "Anual" || per.num >= per.qtd) ? "not-allowed" : "pointer", opacity: (per.tipo === "Anual" || per.num >= per.qtd) ? 0.4 : 1 }}
                        ><ChevronRight size={13} /></button>
                        {override && (
                          <button
                            type="button"
                            onClick={limparOv}
                            style={{ marginLeft: "auto", background: "transparent", border: 0, color: "var(--muted)", cursor: "pointer", fontSize: 10, textDecoration: "underline" }}
                            title="Voltar ao período padrão da turma"
                          >resetar</button>
                        )}
                      </div>
                    );
                  })()}
                  <button
                    className="rel-btn-card"
                    onClick={() => setBnccOpen({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd })}
                    aria-label={`${isEiAluno(a.turma, a.id) ? "Avaliar por Campos de Experiência" : "Avaliar competências"} de ${a.nome}`}
                  >
                   <ClipboardList size={13} /> {isEiAluno(a.turma, a.id) ? "Avaliar Campos" : labelAvaliacaoParaTurma(a.turma, a.id)}
                  </button>
                  {a.status === "todo" && (
                    <button className="rel-btn-card accent" onClick={() => setAlunoModal({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd, status: a.status, statusLabel: a.statusLabel })}>
                      <Sparkles size={13} /> Gerar com Sofia
                    </button>
                  )}
                  {a.status === "draft" && (
                    <button className="rel-btn-card dark" onClick={() => setAlunoModal({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd, status: a.status, statusLabel: a.statusLabel })}>
                      <Edit3 size={13} /> Abrir rascunho
                    </button>
                  )}
                  {a.status === "review" && (
                    <button className="rel-btn-card accent" onClick={() => setAlunoModal({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd, status: a.status, statusLabel: a.statusLabel })}>
                      <CheckCircle2 size={13} /> Revisar e gerar
                    </button>
                  )}
                  {a.status === "done" && (
                    <button className="rel-btn-card" onClick={() => setAlunoModal({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd, status: a.status, statusLabel: a.statusLabel })}>
                      <CheckCircle2 size={13} /> Ver finalizado
                    </button>
                  )}
                </div>
              </article>
            ))}

            {filtered.map((p) => (
              <article key={p.id} className="rel-card">
                <div className="rel-card-head">
                  <div className={"rel-av " + p.avatar}>{p.initials}</div>
                  <div className="rel-stu">
                    <b>{p.name}</b>
                    <small>{p.meta}</small>
                  </div>
                  {p.pcd && <span className="rel-badge pcd">{p.pcd}</span>}
                  <button className="rel-more" aria-label="Mais opções"><MoreHorizontal size={14} /></button>
                </div>
                <span className={"rel-status " + p.status}><span className="dot" />{p.statusLabel}</span>
                {typeof p.progress === "number" && (
                  <div className="rel-progress"><i style={{ width: `${p.progress}%` }} /></div>
                )}
                <div className="rel-meta">
                  {p.metaInfo.map((m, i) => (
                    <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <MetaIcon name={m.icon} /> {m.text}
                      {i < p.metaInfo.length - 1 && <span className="sep" style={{ marginLeft: 10 }} />}
                    </span>
                  ))}
                </div>
                <div className="rel-card-foot">
                  {p.actions.map((a, i) => (
                    <button key={i}
                      className={"rel-btn-card" + (a.variant === "dark" ? " dark" : a.variant === "accent" ? " accent" : "")}
                      onClick={() => handleAction(p, a.action)}
                      aria-label={a.label}>
                      {a.icon && <ActionIcon name={a.icon} />}
                      {a.label}
                      {a.icon === "arrow" ? null : null}
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>

          {/* Finalizados recentemente */}
          <div className="rel-sec-head" style={{ marginTop: 34 }}>
            <div>
              <h2>Finalizados recentemente</h2>
              <p>Clique em um(a) aluno(a) para abrir o parecer finalizado.</p>
            </div>
            {(() => {
              const finList = alunosLista.filter((a) => a.status === "done");
              return (
                <div className="rel-sec-actions">
                  <button
                    className="rel-pill"
                    aria-label={verTodosHist ? "Recolher lista" : "Ver todos os finalizados"}
                    aria-expanded={verTodosHist}
                    disabled={finList.length <= HIST_LIMIT}
                    onClick={() => setVerTodosHist((v) => !v)}
                  >
                    {verTodosHist ? "Recolher" : `Ver todos (${finList.length}) →`}
                  </button>
                </div>
              );
            })()}
          </div>

          <div className="rel-history">
            {(() => {
              const finList = alunosLista.filter((a) => a.status === "done");
              if (finList.length === 0) {
                return (
                  <EmptyState
                    icon="📂"
                    title="Nenhum parecer finalizado ainda."
                    description="Finalize seus primeiros pareceres pra acompanhar o histórico aqui."
                  />
                );
              }
              const visible = verTodosHist ? finList : finList.slice(0, HIST_LIMIT);
              const palette = ["#F2604B", "#7A5FE0", "#0B7A55", "#3D8BFD", "#D9488B", "#C98A10"];
              return visible.map((a, idx) => {
                const initials = a.nome.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
                return (
                  <button
                    key={a.id}
                    className="rel-h-row"
                    onClick={() => setAlunoModal({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd, status: a.status, statusLabel: a.statusLabel })}
                    style={{ width: "100%", textAlign: "left", cursor: "pointer", background: "transparent", border: 0, borderBottom: "1px solid #F1EFE8" }}
                  >
                    <div className="rel-h-av" style={{ background: palette[idx % palette.length] }}>{initials}</div>
                    <div className="rel-h-name">
                      <b>{nomeExibicao(a.nome)}</b>
                      <small>{a.turma || "Sem turma"} · {resolvePeriodoAluno(a.id, a.turma).tituloLower}{a.pcd ? ` · ${a.pcd}` : ""}</small>
                    </div>
                    <span className="rel-status done"><span className="dot" />FINALIZADO</span>
                    <div className="rel-h-date">Bimestre atual</div>
                    <div className="rel-h-actions">
                      <span className="rel-h-icon" aria-hidden><ArrowRight size={13} /></span>
                    </div>
                  </button>
                );
              });
            })()}
          </div>
        </div>
      </main>

      {preview && (
        <div className="rel-modal-bg" role="dialog" aria-modal="true" onClick={() => setPreview(null)}>
          <div className="rel-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Pré-visualização · {preview.name}</h3>
            <div className="rel-modal-meta">{preview.meta} · {preview.statusLabel}</div>
            <div className="rel-modal-body">
              <p><b>{preview.name}</b> demonstrou avanços significativos nas competências esperadas para o período, alinhadas à BNCC. Participa ativamente das atividades coletivas, colabora com colegas e apresenta autonomia crescente nas produções escritas.</p>
              <p style={{ marginTop: 12 }}>Sugestão de continuidade: aprofundar leituras compartilhadas e propor desafios de escrita autoral para consolidar a fluência.</p>
            </div>
            <div className="rel-modal-foot">
              <button className="rel-btn-card" onClick={() => setPreview(null)}>Fechar</button>
              <button className="rel-btn-card dark" onClick={() => { setPreview(null); goEdit(preview); }}>
                Revisar e finalizar <ArrowRight size={13} strokeWidth={2.4} />
              </button>
            </div>
          </div>
        </div>
      )}

      {bnccOpen && (() => {
        const { id, nome, turma, pcd } = bnccOpen;
        const rub = getAlunoRubric(id);
        const { pctPreenchido, resumo } = computeProgress(id, turma, pcd);
        const year = yearForAluno(id, turma);
        const areas = areasFor(id, turma, pcd);
        const provasAluno = provasDoAluno(provas, nome, turma);
        const somaProvas = somarProvas(provasAluno).porArea;
        // Áreas da rubrica com sugestão pelas provas (só completa o que está em branco).
        const sugestoesProva: Array<{ ai: number; n: number; st: BnccStatus; o: { a: number; n: number } }> = [];
        areas.forEach((area, ai) => {
          const k = areaDaRubrica(area.area);
          const o = k ? somaProvas[k] : undefined;
          const st = statusPelaProva(o);
          if (st && o) sugestoesProva.push({ ai, n: area.comps.length, st, o });
        });
        const preencherPelaProva = () => {
          setBnccByAluno((prev) => {
            const cur = { ...(prev[id] || {}) };
            let n = 0;
            for (const sp of sugestoesProva)
              for (let j = 0; j < sp.n; j++) {
                const k = `${sp.ai}.${j}`;
                if (!cur[k] || cur[k] === "no") {
                  cur[k] = sp.st;
                  n++;
                }
              }
            setTimeout(() => (n ? toast.success(`${n} itens preenchidos pelas provas. Confira e ajuste.`) : toast.message("Os itens dessas áreas já estavam marcados.")), 0);
            return { ...prev, [id]: cur };
          });
        };
        // Usa as marcas desta área para a turma toda, só onde ainda está em branco.
        const colegas = alunosLista.filter((x) => x.turma === turma && x.id !== id);
        const areaParaTurma = (ai: number, count: number) => {
          const minhas = rub;
          setBnccByAluno((prev) => {
            const out = { ...prev };
            let n = 0;
            for (const c of colegas) {
              const cur = { ...(out[c.id] || {}) };
              let mudou = false;
              for (let j = 0; j < count; j++) {
                const k = `${ai}.${j}`;
                if (minhas[k] && (!cur[k] || cur[k] === "no")) {
                  cur[k] = minhas[k];
                  mudou = true;
                }
              }
              if (mudou) {
                out[c.id] = cur;
                n++;
              }
            }
            setTimeout(() => (n ? toast.success(`Marcas copiadas para ${n} ${n === 1 ? "colega" : "colegas"} da turma (só onde estava em branco).`) : toast.message("Os colegas já tinham marcas nesta área.")), 0);
            return out;
          });
        };
        const cls = turmaByName(turma);
        const turmaYear = cls?.grade?.replace(/\D/g, "") || "";
        const isPcd = !!pcd;
        const ei = isEiAluno(turma, id);
        const STATUS = statusListFor(turma, id);
        const curriculoModal = curriculoParaTurma(turma);
        const nomeMunicipioModal = curriculoModal
          ? `${curriculoModal.municipio}${curriculoModal.estado ? ` (${curriculoModal.estado})` : ""}`
          : null;
        const tituloModal = ei
          ? `Avaliação por Campos de Experiência · ${nome}`
          : nomeMunicipioModal
            ? `Avaliação — ${nomeMunicipioModal} · ${nome}`
            : `Avaliação BNCC · ${nome}`;
        return (
          <div className="rel-modal-bg" role="dialog" aria-modal="true" onClick={() => setBnccOpen(null)}>
            <div className="rel-modal" style={{ maxWidth: 760, width: "100%", maxHeight: "90vh", display: "flex", flexDirection: "column" }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "18px 20px", borderBottom: "1px solid var(--line-soft)" }}>
                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: 0, fontSize: 18 }}>{tituloModal}</h3>
                  <div style={{ fontSize: 12, color: "var(--text-soft)", marginTop: 2, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span>{turma || "Sem turma"} · {resolvePeriodoAluno(id, turma).tituloLower}</span>
                    {ei ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "2px 8px", borderRadius: 99, background: "#EDEAFE", color: "#4338CA", fontWeight: 700 }}>
                        Direitos de Aprendizagem: {EI_DIREITOS_APRENDIZAGEM}
                      </span>
                    ) : (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "2px 8px", borderRadius: 99, background: "#F3F4F6", color: "var(--text)", fontWeight: 700 }}>
                      Ano de referência:
                      <select
                        value={year}
                        disabled={!isPcd && !!turmaYear}
                        onChange={(e) => setYearOverride((p) => ({ ...p, [id]: e.target.value }))}
                        title={isPcd ? "Aluno PCD: você pode ajustar o ano de referência" : (turmaYear ? "Definido pela turma" : "Selecione")}
                        style={{ border: 0, background: "transparent", fontWeight: 800, color: "var(--text)", cursor: isPcd ? "pointer" : (turmaYear ? "not-allowed" : "pointer") }}
                      >
                        {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}º ano EF</option>)}
                      </select>
                      {isPcd && yearOverride[id] && (
                        <button
                          type="button"
                          onClick={() => setYearOverride((p) => { const cp = { ...p }; delete cp[id]; return cp; })}
                          style={{ background: "transparent", border: 0, color: "var(--text-soft)", cursor: "pointer", fontSize: 11 }}
                          title="Voltar ao ano da turma"
                        >resetar</button>
                      )}
                    </span>
                    )}
                    {isPcd && <span style={{ background: "#FDECEC", color: "#DC2626", fontWeight: 800, padding: "2px 8px", borderRadius: 99 }}>PCD</span>}
                  </div>
                </div>
                <button onClick={() => setBnccOpen(null)} aria-label="Fechar" style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--text-soft)" }}><X size={18} /></button>
              </div>

              <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--line-soft)", background: "#FAF8F2" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, color: "var(--text)", marginBottom: 6 }}>
                  <span>Progresso da avaliação</span>
                  <span>{pctPreenchido}% avaliado · {resumo}</span>
                </div>
                <div style={{ height: 8, background: "#EEE9DC", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ width: `${pctPreenchido}%`, height: "100%", background: "#0B7A55", transition: "width .3s" }} />
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
                  {STATUS.map((s) => (
                    <span
                      key={s.k}
                      title={s.label}
                      style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, color: s.color, background: s.bg, padding: "3px 8px 3px 3px", borderRadius: 99, border: `1px solid ${s.color}22` }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: 22, height: 18, padding: "0 6px", borderRadius: 99, background: s.color, color: "#fff", fontSize: 10, fontWeight: 800, letterSpacing: ".04em" }}>{s.short}</span>
                      {s.label}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ overflowY: "auto", padding: "8px 20px 16px" }}>
                {!ei && areas.length === 0 && (
                  <div style={{ margin: "16px 0", padding: 14, background: "#FCF1DC", border: "1px solid #E9A23B", borderRadius: 10, fontSize: 13, color: "#7a5a12" }}>
                    Esta turma ainda não tem <b>etapa/ano</b> definidos. Defina em <b>Início → Turmas</b> (Educação Infantil ou o ano do Fundamental) para a avaliação usar a base correta da BNCC.
                  </div>
                )}
                {provasAluno.length > 0 && (
                  <div style={{ marginTop: 12, padding: 12, border: "1px solid var(--line-soft)", borderRadius: 10, background: "#F4FAF7", fontSize: 13 }}>
                    <b>Provas corrigidas em Questões</b>
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                      {provasAluno.slice(0, 4).map((p, k) => (
                        <li key={k}>{p.titulo || "Prova"}: {p.acertos} de {p.total} acertos</li>
                      ))}
                    </ul>
                    {sugestoesProva.length > 0 ? (
                      <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <button type="button" className="pn-btn" onClick={preencherPelaProva}>Preencher pela prova</button>
                        <span style={{ fontSize: 12, color: "var(--text-soft)" }}>
                          {sugestoesProva.map((sp) => `${areas[sp.ai].area}: ${Math.round((100 * sp.o.a) / sp.o.n)}%`).join(" · ")}. Só completa o que está em branco.
                        </span>
                      </div>
                    ) : (
                      <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--text-soft)" }}>Estas provas entram no parecer. Para sugerir as marcas, cada matéria precisa de pelo menos 3 questões com habilidade.</p>
                    )}
                  </div>
                )}
                {areas.map((area, ai) => (
                  <div key={area.area} style={{ marginTop: 14 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
                      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--text-soft)", flex: "1 1 100%", minWidth: 0, overflowWrap: "break-word", wordBreak: "normal" }}>{area.area}</div>
                      <div style={{ display: "inline-flex", gap: 4 }}>
                        <span style={{ fontSize: 10, color: "var(--text-soft)", alignSelf: "center", marginRight: 4 }}>Aplicar a todos:</span>
                        {STATUS.map((s) => (
                          <button
                            key={s.k}
                            type="button"
                            onClick={() => setAreaStatus(id, ai, area.comps.length, s.k)}
                            title={`Marcar todas como ${s.label}`}
                            style={{ cursor: "pointer", border: `1px dashed ${s.color}`, background: "#fff", color: s.color, borderRadius: 8, padding: "3px 7px", fontSize: 10, fontWeight: 800 }}
                          >{s.short}</button>
                        ))}
                        <button
                          type="button"
                          onClick={() => clearAreaStatus(id, ai, area.comps.length)}
                          title="Resetar competências desta área para o estado padrão (não observada)"
                          style={{ cursor: "pointer", border: "1px dashed var(--line)", background: "#fff", color: "var(--text-soft)", borderRadius: 8, padding: "3px 7px", fontSize: 10, fontWeight: 800 }}
                        >Limpar área</button>
                        {colegas.length > 0 && (
                          <button
                            type="button"
                            onClick={() => areaParaTurma(ai, area.comps.length)}
                            title="Usar as marcas desta área para os colegas da turma, só onde ainda está em branco"
                            style={{ cursor: "pointer", border: "1px dashed var(--line)", background: "#fff", color: "var(--text)", borderRadius: 8, padding: "3px 7px", fontSize: 10, fontWeight: 800 }}
                          >Turma toda</button>
                        )}
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {area.comps.map((comp, ci) => {
                        const key = `${ai}.${ci}`;
                        const cur = rub[key];
                        return (
                          <div key={key} className="rel-bncc-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", border: "1px solid var(--line-soft)", borderRadius: 10, background: "#fff" }}>
                            <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: "var(--text)", overflowWrap: "break-word", wordBreak: "normal" }}>{comp}</div>
                            <div className="rel-bncc-btns" style={{ display: "inline-flex", gap: 4 }}>
                              {STATUS.map((s) => {
                                const active = cur === s.k;
                                return (
                                  <button
                                    key={s.k}
                                    type="button"
                                    onClick={() => setAlunoStatus(id, key, s.k)}
                                    title={s.label}
                                    aria-pressed={active}
                                    style={{
                                      cursor: "pointer", border: `1px solid ${active ? s.color : "var(--line-soft)"}`,
                                      background: active ? s.color : "#fff", color: active ? "#fff" : s.color,
                                      borderRadius: 8, padding: "5px 9px", fontSize: 11, fontWeight: 800, minWidth: 38,
                                      transition: "all .15s",
                                    }}
                                  >{s.short}</button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() => setAlunoStatus(id, key, cycleStatus(cur))}
                                title="Alternar status"
                                aria-label="Alternar status"
                                style={{ cursor: "pointer", border: "1px solid var(--line-soft)", background: "#fff", borderRadius: 8, padding: "5px 7px", color: "var(--text-soft)" }}
                              >↻</button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ padding: "12px 20px 16px", borderTop: "1px solid var(--line-soft)", background: "#fff" }}>
                {(() => {
                  const obsOpen = bnccObsExpanded.has(id);
                  const obsVal = bnccObsByAluno[id] || "";
                  const obsCount = obsVal.trim().length;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setBnccObsExpanded((prev) => {
                          const next = new Set(prev);
                          if (next.has(id)) next.delete(id); else next.add(id);
                          return next;
                        })}
                        aria-expanded={obsOpen}
                        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", background: "transparent", border: 0, padding: 0, cursor: "pointer", marginBottom: obsOpen ? 6 : 0 }}
                      >
                        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--text-soft)" }}>
                          {ei ? "Observações sobre a criança" : "Observações sobre o aluno"}
                          {obsCount > 0 && (
                            <span style={{ marginLeft: 8, color: "#0B7A55", textTransform: "none", letterSpacing: 0, fontWeight: 700 }}>· preenchido</span>
                          )}
                        </span>
                        <ChevronDown size={16} style={{ color: "var(--text-soft)", transform: obsOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform .15s" }} />
                      </button>
                      {obsOpen && (
                        <>
                          <textarea
                            value={obsVal}
                            onChange={(e) => setBnccObsByAluno((p) => ({ ...p, [id]: e.target.value }))}
                            rows={4}
                            placeholder={ei
                              ? "Descreva o desenvolvimento da criança: interações com os colegas, autonomia, participação nas brincadeiras, linguagem, movimento, expressões artísticas e avanços observados no período…"
                              : "Descreva avanços, dificuldades, comportamentos e informações relevantes sobre o aluno no período…"}
                            style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "1px solid var(--line-soft)", fontSize: 13, resize: "vertical", fontFamily: "inherit", background: "#FAFAFB" }}
                          />
                          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
                            <div style={{ fontSize: 11, color: "var(--text-soft)", flex: 1 }}>
                              Essas observações ficam salvas com a avaliação e são consideradas pela Sofia ao gerar o {ei ? "parecer descritivo" : "parecer"}.
                            </div>
                            <BotaoDitado onTexto={(t) => setBnccObsByAluno((p) => ({ ...p, [id]: juntarDitado(p[id] || "", t) }))} />
                          </div>
                        </>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="rel-bncc-foot" style={{ display: "flex", gap: 8, justifyContent: "space-between", padding: "14px 20px", borderTop: "1px solid var(--line-soft)", background: "#fff", flexWrap: "wrap" }}>
                <button
                  onClick={() => { setBnccByAluno((p) => { const cp = { ...p }; delete cp[id]; return cp; }); }}
                  style={{ background: "transparent", border: "1px solid var(--line-soft)", borderRadius: 8, padding: "8px 12px", fontSize: 12, color: "var(--text-soft)", cursor: "pointer" }}
                >Limpar avaliação</button>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => setBnccOpen(null)}
                    style={{ background: "transparent", border: "1px solid var(--line-soft)", borderRadius: 8, padding: "8px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                  >Fechar</button>
                  <button
                    onClick={() => {
                      const alunoArg = { id, nome, turma, pcd: pcd || "" };
                      setBnccOpen(null);
                      setAlunoModal({ id, nome, turma, pcd: pcd || "", status: "review", statusLabel: "Parecer para revisar" });
                      void handleGerarParecerSofia(alunoArg);
                    }}
                    style={{ background: "#0B7A55", color: "#fff", border: 0, borderRadius: 8, padding: "8px 14px", fontSize: 12, fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
                  ><Sparkles size={13} /> {ei ? "Gerar parecer descritivo com a Sofia" : "Gerar parecer com a Sofia"}</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {lote.itens.length > 0 && (
        <div className="rel-modal-bg" role="dialog" aria-modal="true">
          <div className="rel-modal" style={{ maxWidth: 520, width: "100%" }}>
            <h3>Gerando pareceres em lote</h3>
            <div className="rel-modal-meta">
              {lote.ativo
                ? `Gerando ${lote.feitos} de ${lote.total}…`
                : `Concluído · ${lote.itens.filter((i) => i.status === "ok").length} de ${lote.total} gerado(s)`}
            </div>
            <div style={{ height: 8, background: "#F1EFE8", borderRadius: 999, overflow: "hidden", margin: "0 0 14px" }}>
              <div style={{ height: "100%", width: `${lote.total ? Math.round((lote.feitos / lote.total) * 100) : 0}%`, background: "#0B7A55", borderRadius: 999, transition: "width .3s" }} />
            </div>
            <div className="rel-modal-body" style={{ maxHeight: 320, overflowY: "auto" }}>
              {lote.itens.map((it) => {
                const c = it.status === "ok" ? ["#E7F6EE", "#16A36B", "pronto ✓"]
                  : it.status === "gerando" ? ["#FCF1DC", "#9a6a12", "gerando…"]
                  : it.status === "erro" ? ["#FDECEC", "#DC2626", "erro"]
                  : ["#EFEDE7", "#7c8597", "na fila"];
                return (
                  <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 2px", borderBottom: "1px solid #F1EFE8" }}>
                    <span style={{ flex: 1, fontSize: 13.5, fontWeight: 600 }}>{it.nome}</span>
                    <span style={{ background: c[0], color: c[1], fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 999, whiteSpace: "nowrap" }}>{c[2]}</span>
                  </div>
                );
              })}
            </div>
            <div className="rel-modal-foot">
              <button className="rel-btn-card" disabled={lote.ativo} onClick={() => setLote({ ativo: false, feitos: 0, total: 0, itens: [] })}>
                {lote.ativo ? "Gerando…" : "Fechar"}
              </button>
            </div>
          </div>
        </div>
      )}
      {novoAlunoOpen && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) fecharModalAluno(); }}
          style={{ position: "fixed", inset: 0, background: "rgba(20,22,31,.55)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
        >
          <div style={{ background: "#fff", borderRadius: 20, width: "100%", maxWidth: 480, border: "2px solid #14161F", boxShadow: "5px 5px 0 #14161F", overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line-soft)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "var(--primary-dark)" }}>{editAluno ? "Editar dados do aluno" : "Cadastrar aluno"}</h3>
                <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--muted)" }}>{editAluno ? "Atualize nome, turma, nascimento, PCD e observações." : "Vincule o(a) aluno(a) a uma turma já cadastrada."}</p>
              </div>
              <button onClick={fecharModalAluno} aria-label="Fechar" style={{ border: 0, background: "transparent", cursor: "pointer", color: "var(--muted)" }}><X size={18} /></button>
            </div>
            <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
              {!editAluno && (
                <div style={{ paddingBottom: 12, borderBottom: "1px solid var(--line-soft)" }}>
                  <p style={{ margin: "0 0 6px", fontSize: 12.5, color: "var(--muted)" }}>Tem a turma inteira? Cole todos os nomes de uma vez.</p>
                  <ColarAlunos turmas={dashClasses.map((c) => c.name)} turmaInicial={novoAluno.classRef} />
                </div>
              )}
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 700, color: "var(--primary-dark)" }}>
                Nome completo
                <input
                  value={novoAluno.name}
                  onChange={(e) => setNovoAluno((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Ex.: Pedro Henrique Silva"
                  style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line-soft)", fontSize: 13 }}
                  autoFocus
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 700, color: "var(--primary-dark)" }}>
                Turma
                {dashClasses.length === 0 ? (
                  <span style={{ fontSize: 12, color: "var(--muted)", fontWeight: 500, padding: "9px 12px", border: "1px dashed var(--line-soft)", borderRadius: 8 }}>
                    Nenhuma turma cadastrada — o(a) aluno(a) ficará como “Sem turma”.
                  </span>
                ) : (
                  <select
                    value={novoAluno.classRef}
                    onChange={(e) => setNovoAluno((s) => ({ ...s, classRef: e.target.value }))}
                    style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line-soft)", fontSize: 13, background: "#fff" }}
                  >
                    <option value="">Sem turma</option>
                    {dashClasses.map((c) => (
                      <option key={c.name} value={c.name}>{c.name}{c.grade ? ` · ${c.grade}` : ""}{c.shift ? ` · ${c.shift}` : ""}</option>
                    ))}
                  </select>
                )}
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 700, color: "var(--primary-dark)" }}>
                  Data de nascimento
                  <input
                    type="date"
                    value={novoAluno.birth}
                    onChange={(e) => setNovoAluno((s) => ({ ...s, birth: e.target.value }))}
                    style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line-soft)", fontSize: 13 }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 700, color: "var(--primary-dark)" }}>
                  PCD
                  <select
                    value={novoAluno.pcd}
                    onChange={(e) => setNovoAluno((s) => ({ ...s, pcd: e.target.value }))}
                    style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line-soft)", fontSize: 13, background: "#fff" }}
                  >
                    <option value="nao">Não</option>
                    <option value="TEA">TEA</option>
                    <option value="TDAH">TDAH</option>
                    <option value="Dislexia">Dislexia</option>
                    <option value="Discalculia">Discalculia</option>
                    <option value="Deficiência intelectual">Deficiência intelectual</option>
                    <option value="Deficiência física">Deficiência física</option>
                    <option value="Deficiência visual">Deficiência visual</option>
                    <option value="Deficiência auditiva">Deficiência auditiva</option>
                    <option value="AH/SD">Altas habilidades / Superdotação</option>
                    <option value="Outro">Outro</option>
                  </select>
                </label>
              </div>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 700, color: "var(--primary-dark)" }}>
                Observações (opcional)
                <textarea
                  value={novoAluno.notes}
                  onChange={(e) => setNovoAluno((s) => ({ ...s, notes: e.target.value }))}
                  rows={3}
                  placeholder="Informações relevantes para o parecer…"
                  style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line-soft)", fontSize: 13, resize: "vertical", fontFamily: "inherit" }}
                />
              </label>
            </div>
            <div style={{ padding: "12px 20px", borderTop: "1px solid var(--line-soft)", display: "flex", gap: 8, justifyContent: "flex-end", background: "#FAFAFB" }}>
              <button onClick={fecharModalAluno} style={{ background: "transparent", border: "1px solid var(--line-soft)", borderRadius: 8, padding: "8px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Cancelar</button>
              <button onClick={salvarNovoAluno} style={{ background: "var(--primary-dark)", color: "#fff", border: 0, borderRadius: 8, padding: "8px 14px", fontSize: 12, fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <UserPlus size={13} /> {editAluno ? "Salvar alterações" : "Cadastrar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {alunoModal && (() => {
        const a = alunoModal;
        const isTodo = a.status === "todo";
        const isDraft = a.status === "draft";
        const isReview = a.status === "review";
        const isDone = a.status === "done";
        const headerColor = isTodo ? "#9C6B1F" : isDraft ? "#4B3CA8" : isReview ? "#096746" : "#0E7A4F";
        const titulo = isTodo ? "Parecer a fazer" : isDraft ? "Rascunho do parecer" : isReview ? "Parecer para revisar" : "Parecer finalizado";
        const descricao = isTodo
          ? "Ainda não há parecer gerado. Use a Sofia para criar um rascunho a partir da anamnese, registros e PEI."
          : isDraft
          ? "Existe um rascunho salvo. Continue editando ou peça para a Sofia complementar."
          : isReview
          ? "Rascunho pronto para revisão final. Confira o texto, ajuste e finalize."
          : "Parecer finalizado. Você pode reabrir, exportar em PDF/Word ou imprimir.";
        const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const parecerAluno = parecerByAluno[a.id] || null;
        const gerando = gerandoParecerId === a.id;
        const ulHtml = (arr?: string[]) => arr && arr.length ? `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
        const textoFallback = parecerAluno?.texto
          || (parecerAluno?.formato === "texto"
                ? [parecerAluno.resumo, parecerAluno.pedagogico, parecerAluno.comportamental, parecerAluno.sensorial, parecerAluno.familia, parecerAluno.comunicacao_familias].filter(Boolean).join("\n\n")
                : "");
        const parecerHtml = parecerAluno
          ? (parecerAluno.formato === "texto" && textoFallback
              ? `<section><h2>Parecer descritivo</h2><div>${esc(textoFallback).split(/\n+/).map((p) => `<p style="text-align:justify;margin:0 0 8pt;">${p}</p>`).join("")}</div></section>`
              : `<section><h2>Parecer descritivo</h2>
                  ${parecerAluno.evolucao ? `<h3>Evolução no período</h3><p>${esc(parecerAluno.evolucao)}</p>` : ""}
                  ${parecerAluno.resumo ? `<p><b>Resumo:</b> ${esc(parecerAluno.resumo)}</p>` : ""}
                  ${parecerAluno.campos?.length ? parecerAluno.campos.map((c) => `<h3>${esc(c.campo)}</h3><p>${esc(c.texto)}</p>`).join("") : ""}
                  ${parecerAluno.pedagogico ? `<h3>Pedagógico</h3><p>${esc(parecerAluno.pedagogico)}</p>` : ""}
                  ${parecerAluno.comportamental ? `<h3>Comportamental</h3><p>${esc(parecerAluno.comportamental)}</p>` : ""}
                  ${parecerAluno.sensorial ? `<h3>Sensorial</h3><p>${esc(parecerAluno.sensorial)}</p>` : ""}
                  ${parecerAluno.familia ? `<h3>Família</h3><p>${esc(parecerAluno.familia)}</p>` : ""}
                  ${parecerAluno.avancos?.length ? `<h3>Avanços</h3>${ulHtml(parecerAluno.avancos)}` : ""}
                  ${parecerAluno.desafios?.length ? `<h3>Desafios</h3>${ulHtml(parecerAluno.desafios)}` : ""}
                  ${parecerAluno.encaminhamentos?.length ? `<h3>Encaminhamentos</h3>${ulHtml(parecerAluno.encaminhamentos)}` : ""}
                  ${parecerAluno.comunicacao_familias ? `<h3>Comunicação à família</h3><p>${esc(parecerAluno.comunicacao_familias)}</p>` : ""}
                  <div style="margin-top:14px;border:1px solid #555;border-radius:6px;padding:7px 10px;font-size:10px;color:#333;line-height:1.4;">Gerado a partir de registros · sem invenção de fatos · estruturado ${(parecerAluno.tipo_relatorio === "parecer_descritivo" || /infantil/i.test(String(parecerAluno.nivel_ensino || ""))) ? "pelos campos de experiência da BNCC" : "pela BNCC"} · revisado pela professora.</div>
                </section>`)
          : "";
        const buildReportHtml = () => {
          const dataStr = new Date().toLocaleDateString("pt-BR");
          const aluno = getStudentById(a.id);
          const cls = turmaByName(a.turma);
          const escola = dashSchools.find((s) => s.name === cls?.school);
          const bodyInner = `
<article class="report">
<h1>Parecer descritivo · ${esc(a.nome)}</h1>
${buildIdentBlock({ aluno: a, escola: escola?.name, professor: user.name, periodo: resolvePeriodoAluno(a.id, a.turma).tituloLower })}
${aluno?.notes ? `<section><h2>Observações</h2><p>${esc(aluno.notes)}</p></section>` : ""}
${parecerHtml}
<div class="sig">
  <div>Professor(a) responsável<br/>${esc(user.name || "")}</div>
  <div>Coordenação pedagógica</div>
  <div>Família / Responsável</div>
</div>
<div class="foot">Documento gerado em ${esc(dataStr)} · Sofia · Pareceres descritivos</div>
</article>`;
          return wrapStandardPrintHtml(`Parecer · ${esc(a.nome)}`, bodyInner, {
            extraCss: PRINT_CSS,
            professorNome: user.name,
            docType: "parecer",
          });
        };
        const exportPdf = () => {
          const html = buildReportHtml();
          const iframe = document.createElement("iframe");
          iframe.style.display = "none";
          document.body.appendChild(iframe);
          iframe.contentDocument!.open();
          iframe.contentDocument!.write(html);
          iframe.contentDocument!.close();
          iframe.onload = () => {
            try { iframe.contentWindow!.focus(); iframe.contentWindow!.print(); } catch { /* ignore */ }
            setTimeout(() => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); }, 1000);
          };
          toast.success("Imprimindo relatório — escolha 'Salvar como PDF'.");
        };
        const exportWord = () => {
          // Layout simplificado e legível para Word (.doc): fontes seguras
          // (Georgia para títulos, Arial para corpo), HEX simples, sem grid
          // moderno nem Google Fonts. Layout em 2 colunas via <table>.
          const dataStr = new Date().toLocaleDateString("pt-BR");
          const aluno = getStudentById(a.id);
          const cls = turmaByName(a.turma);
          const escola = dashSchools.find((s) => s.name === cls?.school);

          const ACCENT = "#1F3A5F";
          const INK = "#111111";
          const GRAY = "#6B6B6B";
          const BORDER = "#DDDDDD";
          const SOFT = "#F5F1EA";
          const GOLD = "#C9B98A";

          const titleFont = "Georgia, 'Times New Roman', serif";
          const bodyFont = "Arial, Helvetica, sans-serif";

          const cellLabel = (label: string) =>
            `<td width="50%" style="padding:6px 10px;background:${SOFT};border:1px solid ${BORDER};border-bottom:none;font-family:${bodyFont};font-size:9pt;font-weight:bold;color:${ACCENT};letter-spacing:1px;text-transform:uppercase;">${esc(label)}</td>`;
          const cellValue = (value: string) =>
            `<td width="50%" style="padding:8px 10px;background:#FFFFFF;border:1px solid ${BORDER};border-top:none;font-family:${bodyFont};font-size:11pt;color:${INK};">${esc(value || "—")}</td>`;

          // Identificação dinâmica: só inclui campos preenchidos.
          const identFields: Array<{ label: string; value: string }> = [];
          if (a.nome) identFields.push({ label: "Estudante", value: a.nome });
          if (a.turma) identFields.push({ label: "Turma", value: a.turma });
          if (escola?.name) identFields.push({ label: "Escola", value: escola.name });
          identFields.push({ label: "Período avaliado", value: resolvePeriodoAluno(a.id, a.turma).tituloLower });
          if (user.name) identFields.push({ label: "Professor(a)", value: user.name });
          if (a.pcd) identFields.push({ label: "PCD", value: a.pcd });

          const identRows: string[] = [];
          for (let i = 0; i < identFields.length; i += 2) {
            const left = identFields[i];
            const right = identFields[i + 1];
            identRows.push(
              `<tr>${cellLabel(left.label)}${right ? cellLabel(right.label) : `<td width="50%" style="border:none;"></td>`}</tr>`,
            );
            identRows.push(
              `<tr>${cellValue(left.value)}${right ? cellValue(right.value) : `<td width="50%" style="border:none;"></td>`}</tr>`,
            );
          }
          const ident = `
<table width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;margin:0 0 14pt;">
  ${identRows.join("\n")}
</table>`;

          const sectionTitle = (t: string) =>
            `<h2 style="font-family:${titleFont};font-size:14pt;color:${ACCENT};margin:18pt 0 8pt;font-weight:bold;border-bottom:1px solid ${GOLD};padding-bottom:4pt;">${esc(t)}</h2>`;
          const para = (txt: string) =>
            `<p style="font-family:${bodyFont};font-size:11pt;color:${INK};line-height:1.5;text-align:justify;margin:0 0 8pt;">${esc(txt)}</p>`;
          const subTitle = (t: string) =>
            `<h3 style="font-family:${titleFont};font-size:11pt;color:${ACCENT};margin:10pt 0 4pt;font-weight:bold;">${esc(t)}</h3>`;
          const ulList = (arr?: string[]) =>
            arr && arr.length
              ? `<ul style="font-family:${bodyFont};font-size:11pt;color:${INK};line-height:1.5;margin:0 0 8pt 18pt;padding:0;">${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
              : "";

          let parecerWord = "";
          if (parecerAluno) {
            parecerWord += sectionTitle("Parecer descritivo");
            if (parecerAluno.formato === "texto" && parecerAluno.texto) {
              parecerWord += parecerAluno.texto.split(/\n+/).map((p) => para(p)).join("");
            } else {
              if (parecerAluno.resumo) parecerWord += para(parecerAluno.resumo);
              if (parecerAluno.campos?.length) parecerAluno.campos.forEach((c) => { parecerWord += subTitle(c.campo) + para(c.texto); });
              if (parecerAluno.pedagogico) parecerWord += subTitle("Pedagógico") + para(parecerAluno.pedagogico);
              if (parecerAluno.comportamental) parecerWord += subTitle("Comportamental") + para(parecerAluno.comportamental);
              if (parecerAluno.sensorial) parecerWord += subTitle("Sensorial") + para(parecerAluno.sensorial);
              if (parecerAluno.familia) parecerWord += subTitle("Família") + para(parecerAluno.familia);
              if (parecerAluno.avancos?.length) parecerWord += subTitle("Avanços") + ulList(parecerAluno.avancos);
              if (parecerAluno.desafios?.length) parecerWord += subTitle("Desafios") + ulList(parecerAluno.desafios);
              if (parecerAluno.encaminhamentos?.length) parecerWord += subTitle("Encaminhamentos") + ulList(parecerAluno.encaminhamentos);
              if (parecerAluno.comunicacao_familias) parecerWord += subTitle("Comunicação à família") + para(parecerAluno.comunicacao_familias);
              parecerWord += `<p style="font-family:Arial,sans-serif;font-size:9pt;color:#555;border:1px solid #999;padding:6pt 8pt;margin:14pt 0 0;">Gerado a partir de registros · sem invenção de fatos · estruturado ${(parecerAluno.tipo_relatorio === "parecer_descritivo" || /infantil/i.test(String(parecerAluno.nivel_ensino || ""))) ? "pelos campos de experiência da BNCC" : "pela BNCC"} · revisado pela professora.</p>`;
            }
          }

          // Habilidades BNCC removidas — somente texto corrido.
          const areasWord = "";

          const obs = aluno?.notes ? sectionTitle("Observações") + para(aluno.notes) : "";

          const sigCell = (role: string) =>
            `<td width="33%" style="padding:24pt 8pt 6pt;border-top:1px solid ${GRAY};font-family:${bodyFont};font-size:10pt;color:${GRAY};text-align:center;">${esc(role)}</td>`;
          const signatures = `
<table width="100%" cellspacing="0" cellpadding="20" border="0" style="border-collapse:collapse;margin:36pt 0 0;">
  <tr><td colspan="3" style="height:30pt;">&nbsp;</td></tr>
  <tr>
    ${sigCell("Professor(a) responsável")}
    ${sigCell("Coordenação pedagógica")}
    ${sigCell("Família / Responsável")}
  </tr>
</table>`;

          const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8"/>
<title>Parecer · ${esc(a.nome)}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page Section1 { size: 21cm 29.7cm; margin: 2cm 2cm 2cm 2.5cm; }
  div.Section1 { page: Section1; }
  body { font-family: ${bodyFont}; color: ${INK}; font-size: 11pt; }
  h1, h2, h3, p, td, div { font-family: ${bodyFont}; }
</style>
</head>
<body>
<div class="Section1">
  <table width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;background:${ACCENT};margin:0 0 18pt;">
    <tr><td style="padding:10pt 14pt;color:#FFFFFF;font-family:${titleFont};font-size:11pt;font-weight:bold;letter-spacing:1px;">AGILIZAPROF · PARECER DESCRITIVO</td></tr>
  </table>
  <div style="text-align:center;margin:0 0 18pt;">
    <h1 style="font-family:${titleFont};font-size:24pt;color:${INK};margin:8pt 0 4pt;font-weight:bold;">Parecer Descritivo</h1>
    <div style="width:80pt;border-top:1.5pt solid ${GOLD};margin:6pt auto;"></div>
    <div style="font-family:${titleFont};font-style:italic;font-size:11pt;color:${GRAY};">${esc(a.nome)}</div>
  </div>
  ${sectionTitle("Identificação")}
  ${ident}
  ${obs}
  ${parecerWord}
  ${areasWord}
  ${signatures}
  <p style="margin-top:24pt;padding-top:6pt;border-top:1px solid ${GOLD};font-family:${bodyFont};font-size:9pt;color:${GRAY};text-align:center;font-style:italic;">
    Documento gerado pela plataforma AgilizaProf em ${esc(dataStr)}<br/>
    Fundamentação legal: LDB – Lei nº 9.394/96 (Art. 24, V) | BNCC – Resolução CNE/CP nº 2/2017
  </p>
</div>
</body>
</html>`;
          const blob = new Blob(['\ufeff', docHtml], { type: "application/msword" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `Parecer_${a.nome.replace(/\s+/g, "_")}_${resolvePeriodoAluno(a.id, a.turma).tituloLower.replace(/[^0-9a-zA-Z]+/g, "")}.doc`;
          document.body.appendChild(link); link.click(); document.body.removeChild(link);
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          toast.success("Documento Word exportado.");
        };
        return (
          <div className="rel-modal-bg" role="dialog" aria-modal="true" onClick={() => setAlunoModal(null)}>
            <div className="rel-modal" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: headerColor, marginBottom: 4 }}>{titulo}</div>
                  <h3 style={{ margin: 0 }}>{a.nome}</h3>
                  <div className="rel-modal-meta" style={{ marginBottom: 0 }}>
                    {a.turma || "Sem turma"} · {resolvePeriodoAluno(a.id, a.turma).tituloLower}{a.pcd ? ` · PCD: ${a.pcd}` : ""}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    onClick={() => { setAlunoModal(null); abrirEditarAluno(a.id); }}
                    title="Editar dados do aluno"
                    style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "transparent", border: "1px solid var(--line-soft)", borderRadius: 8, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer", color: "var(--primary-dark)" }}
                  >
                    <Edit3 size={13} /> Editar dados
                  </button>
                  <button onClick={() => setAlunoModal(null)} aria-label="Fechar" style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--text-soft)" }}><X size={18} /></button>
                </div>
              </div>
              <div style={{ marginTop: 14 }} className="rel-modal-body">
                <p style={{ margin: 0 }}>{descricao}</p>
                {(() => {
                  const { pctPreenchido, resumo } = computeProgress(a.id, a.turma, a.pcd);
                  return (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, color: "var(--text)" }}>
                        <span>{isEiAluno(a.turma, a.id) ? "Avaliação dos campos de experiência" : "Avaliação BNCC"}</span>
                        <span>{pctPreenchido}% avaliado · {resumo}</span>
                      </div>
                      <div className="rel-progress" style={{ marginTop: 6 }}><i style={{ width: `${pctPreenchido}%` }} /></div>
                    </div>
                  );
                })()}

                {/* Geração com a Sofia — mesmo modelo da Inclusão */}
                {!isDone && (
                  <div style={{ marginTop: 16, padding: 12, background: "#FBFAF6", border: "1px solid var(--line-soft)", borderRadius: 10, display: "flex", flexDirection: "column", gap: 10 }}>
                    {(() => {
                      const per = resolvePeriodoAluno(a.id, a.turma);
                      const override = periodoByAluno[a.id];
                      const setOv = (next: Partial<PeriodoAlunoOverride>) => {
                        setPeriodoByAluno((prev) => ({
                          ...prev,
                          [a.id]: {
                            tipo: next.tipo ?? per.tipo,
                            num: Math.min(qtdPeriodos(next.tipo ?? per.tipo), Math.max(1, next.num ?? per.num)),
                            ano: next.ano ?? per.ano,
                          },
                        }));
                      };
                      const limparOv = () => setPeriodoByAluno((prev) => { const cp = { ...prev }; delete cp[a.id]; return cp; });
                      const labelPeriodo = per.tipo === "Anual" ? "Ano letivo" : `${per.num}º ${per.nome}`;
                      return (
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: 8, background: "#fff", border: "1px solid var(--line-soft)", borderRadius: 8 }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em" }}>Período avaliado</span>
                          <select
                            value={per.tipo}
                            onChange={(e) => setOv({ tipo: e.target.value as TipoPeriodo, num: 1 })}
                            style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid var(--line-soft)", fontSize: 12, background: "#fff" }}
                            aria-label="Tipo de período"
                          >
                            <option value="Bimestral">Bimestral</option>
                            <option value="Trimestral">Trimestral</option>
                            <option value="Semestral">Semestral</option>
                            <option value="Anual">Anual</option>
                          </select>
                          {per.tipo !== "Anual" && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <button
                                type="button"
                                onClick={() => setOv({ num: per.num - 1 })}
                                disabled={per.num <= 1}
                                aria-label="Período anterior"
                                style={{ background: "transparent", border: "1px solid var(--line-soft)", borderRadius: 6, padding: 4, cursor: per.num <= 1 ? "not-allowed" : "pointer", opacity: per.num <= 1 ? 0.4 : 1 }}
                              ><ChevronLeft size={14} /></button>
                              <b style={{ fontSize: 13, minWidth: 90, textAlign: "center" }}>{labelPeriodo}</b>
                              <button
                                type="button"
                                onClick={() => setOv({ num: per.num + 1 })}
                                disabled={per.num >= per.qtd}
                                aria-label="Próximo período"
                                style={{ background: "transparent", border: "1px solid var(--line-soft)", borderRadius: 6, padding: 4, cursor: per.num >= per.qtd ? "not-allowed" : "pointer", opacity: per.num >= per.qtd ? 0.4 : 1 }}
                              ><ChevronRight size={14} /></button>
                            </span>
                          )}
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "var(--muted)" }}>
                            Ano
                            <input
                              type="number"
                              value={per.ano}
                              onChange={(e) => setOv({ ano: Number(e.target.value) || per.ano })}
                              style={{ width: 72, padding: "4px 6px", borderRadius: 6, border: "1px solid var(--line-soft)", fontSize: 12 }}
                            />
                          </label>
                          {override && (
                            <button
                              type="button"
                              onClick={limparOv}
                              style={{ background: "transparent", border: 0, color: "var(--muted)", cursor: "pointer", fontSize: 11, textDecoration: "underline" }}
                              title="Voltar ao período padrão"
                            >resetar</button>
                          )}
                          <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--muted)" }}>
                            Salvo como <b>{per.label}</b>
                          </span>
                        </div>
                      );
                    })()}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <label style={{ fontSize: 10, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em" }}>Formato</label>
                        <select value={formatoParecer} onChange={(e) => setFormatoParecer(e.target.value as "" | "topicos" | "texto")} style={{ padding: "6px 10px", borderRadius: 8, border: formatoParecer ? "1px solid var(--line-soft)" : "1px solid #0B7A55", fontSize: 13, background: "#fff" }}>
                          <option value="" disabled>Escolha o formato…</option>
                          <option value="topicos">Tópicos (estruturado)</option>
                          <option value="texto">Texto corrido</option>
                        </select>
                      </div>
                      <button
                        className="rel-btn-card accent"
                        disabled={gerando || !formatoParecer}
                        title={!formatoParecer ? "Escolha o formato antes de gerar" : undefined}
                        onClick={() => handleGerarParecerSofia({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd })}
                      >
                        <Sparkles size={13} /> {gerando ? "Gerando…" : (parecerAluno ? "Regenerar com a Sofia" : "Gerar com a Sofia")}
                      </button>
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--muted)" }}>
                      A Sofia consolida a avaliação BNCC e observações em um parecer descritivo pronto para revisão.
                    </div>
                  </div>
                )}

                {/* Render do parecer + edição */}
                {parecerAluno && (
                  <div style={{ marginTop: 14, padding: 14, background: "#fff", border: "1px solid var(--line-soft)", borderRadius: 10, display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <b style={{ fontFamily: "'Sora',serif", fontSize: 15 }}>{parecerAluno.titulo || "Parecer descritivo"}</b>
                      <span style={{ fontSize: 11, color: "var(--muted)" }}>
                        {parecerAluno.periodoLabel ? `${parecerAluno.periodoLabel} · ` : ""}Gerado em {parecerAluno.geradoEm}
                      </span>
                    </div>
                    {!editandoParecer ? (
                      <>
                        {parecerAluno.formato === "texto" && textoFallback ? (
                          <div style={{ fontSize: 13, lineHeight: 1.6, textAlign: "justify" }}>
                            {textoFallback.split(/\n+/).map((p, i) => <p key={i} style={{ margin: "0 0 8px" }}>{p}</p>)}
                          </div>
                        ) : (
                          <>
                            {parecerAluno.evolucao && (<div><b style={{ fontSize: 12 }}>Evolução no período</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAluno.evolucao}</p></div>)}
                            {parecerAluno.resumo && <p style={{ margin: 0, fontSize: 13 }}>{parecerAluno.resumo}</p>}
                            {parecerAluno.campos?.length ? parecerAluno.campos.map((c, i) => (<div key={i}><b style={{ fontSize: 12 }}>{c.campo}</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{c.texto}</p></div>)) : null}
                            {parecerAluno.pedagogico && (<div><b style={{ fontSize: 12 }}>Pedagógico</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAluno.pedagogico}</p></div>)}
                            {parecerAluno.comportamental && (<div><b style={{ fontSize: 12 }}>Comportamental</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAluno.comportamental}</p></div>)}
                            {parecerAluno.sensorial && (<div><b style={{ fontSize: 12 }}>Sensorial</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAluno.sensorial}</p></div>)}
                            {parecerAluno.familia && (<div><b style={{ fontSize: 12 }}>Família</b><p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAluno.familia}</p></div>)}
                            {parecerAluno.avancos && parecerAluno.avancos.length > 0 && (
                              <div><b style={{ fontSize: 12 }}>Avanços</b>
                                <ul style={{ margin: "4px 0 0 18px", fontSize: 13 }}>{parecerAluno.avancos.map((x, i) => <li key={i}>{x}</li>)}</ul>
                              </div>
                            )}
                            {parecerAluno.desafios && parecerAluno.desafios.length > 0 && (
                              <div><b style={{ fontSize: 12 }}>Desafios</b>
                                <ul style={{ margin: "4px 0 0 18px", fontSize: 13 }}>{parecerAluno.desafios.map((x, i) => <li key={i}>{x}</li>)}</ul>
                              </div>
                            )}
                            {parecerAluno.encaminhamentos && parecerAluno.encaminhamentos.length > 0 && (
                              <div><b style={{ fontSize: 12 }}>Encaminhamentos</b>
                                <ul style={{ margin: "4px 0 0 18px", fontSize: 13 }}>{parecerAluno.encaminhamentos.map((x, i) => <li key={i}>{x}</li>)}</ul>
                              </div>
                            )}
                            {parecerAluno.comunicacao_familias && (
                              <div style={{ background: "#E8F6EF", padding: 10, borderRadius: 8 }}>
                                <b style={{ fontSize: 12 }}>Comunicação à família</b>
                                <p style={{ margin: "4px 0 0", fontSize: 13 }}>{parecerAluno.comunicacao_familias}</p>
                              </div>
                            )}
                          </>
                        )}
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                          <button className="rel-btn-card" onClick={() => { setParecerDraft({ ...parecerAluno }); setEditandoParecer(true); }}>
                            <Edit3 size={13} /> Editar texto
                          </button>
                          <button
                            className="rel-btn-card"
                            disabled={gerando}
                            onClick={() => handleGerarParecerSofia({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd })}
                            title="Gerar novamente com a Sofia substituindo o parecer atual"
                          >
                            <RefreshCw size={13} /> {gerando ? "Refazendo…" : "Refazer com a Sofia"}
                          </button>
                          <button
                            className="rel-btn-card"
                            style={{ color: "#B91C1C", borderColor: "#FECACA" }}
                            onClick={() => {
                              if (!confirm(`Excluir o parecer de ${a.nome}? Esta ação não pode ser desfeita.`)) return;
                              setParecerByAluno((all) => {
                                const next = { ...all };
                                delete next[a.id];
                                return next;
                              });
                              setEditandoParecer(false);
                              setParecerDraft(null);
                              toast.success("Parecer excluído.");
                            }}
                          >
                            <Trash2 size={13} /> Excluir parecer
                          </button>
                          <button className="rel-btn-card" onClick={() => {
                            const p = parecerAluno;
                            const partes: string[] = [];
                            partes.push(`${p.titulo || "Parecer descritivo"}`);
                            partes.push(`${a.nome}${a.turma ? ` · ${a.turma}` : ""}${p.periodoLabel ? ` · ${p.periodoLabel}` : ""}`);
                            partes.push("");
                            if (p.formato === "texto" && p.texto) {
                              partes.push(p.texto);
                            } else {
                              if (p.resumo) partes.push(`Resumo:\n${p.resumo}\n`);
                              if (p.campos?.length) p.campos.forEach((c) => partes.push(`${c.campo}:\n${c.texto}\n`));
                              if (p.pedagogico) partes.push(`Pedagógico:\n${p.pedagogico}\n`);
                              if (p.comportamental) partes.push(`Comportamental:\n${p.comportamental}\n`);
                              if (p.sensorial) partes.push(`Sensorial:\n${p.sensorial}\n`);
                              if (p.familia) partes.push(`Família:\n${p.familia}\n`);
                              if (p.avancos?.length) partes.push(`Avanços:\n${p.avancos.map((x) => `- ${x}`).join("\n")}\n`);
                              if (p.desafios?.length) partes.push(`Desafios:\n${p.desafios.map((x) => `- ${x}`).join("\n")}\n`);
                              if (p.encaminhamentos?.length) partes.push(`Encaminhamentos:\n${p.encaminhamentos.map((x) => `- ${x}`).join("\n")}\n`);
                              if (p.comunicacao_familias) partes.push(`Comunicação à família:\n${p.comunicacao_familias}\n`);
                            }
                            const blob = new Blob([partes.join("\n")], { type: "text/plain;charset=utf-8" });
                            const url = URL.createObjectURL(blob);
                            const link = document.createElement("a");
                            link.href = url;
                            link.download = `Parecer_${a.nome.replace(/\s+/g, "_")}_${resolvePeriodoAluno(a.id, a.turma).tituloLower.replace(/[^0-9a-zA-Z]+/g, "")}.txt`;
                            document.body.appendChild(link); link.click(); document.body.removeChild(link);
                            setTimeout(() => URL.revokeObjectURL(url), 1500);
                            toast.success("Texto do parecer salvo.");
                          }}>
                            <Download size={13} /> Salvar texto
                          </button>
                          <button className="rel-btn-card" onClick={exportWord}>
                            <Download size={13} /> Salvar em Word
                          </button>
                          <button className="rel-btn-card dark" onClick={exportPdf}>
                            <Download size={13} /> Imprimir / PDF
                          </button>
                          <button
                            className="rel-btn-card accent"
                            disabled={gerandoFamiliaId === a.id}
                            onClick={() => handleGerarVersaoFamilia({ id: a.id, nome: a.nome, turma: a.turma }, parecerAluno)}
                            title="Gerar uma versão curta e calorosa do parecer para a família"
                          >
                            <Sparkles size={13} /> {gerandoFamiliaId === a.id ? "Gerando…" : (parecerAluno.versao_familia ? "Refazer versão família" : "Gerar versão p/ família")}
                          </button>
                        </div>
                        {parecerAluno.versao_familia && (
                          <div style={{ marginTop: 4, padding: 12, background: "linear-gradient(180deg,#FFFDF9,#FBF3EA)", border: "1px solid #F1E4D2", borderRadius: 10 }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                              <b style={{ fontFamily: "'Sora',serif", fontSize: 14 }}>Versão para a família</b>
                              <button
                                className="rel-btn-card"
                                onClick={() => {
                                  const vf = parecerAluno.versao_familia!;
                                  const txt = [vf.texto, vf.destaques?.length ? `\nDestaques: ${vf.destaques.join(" · ")}` : ""].filter(Boolean).join("\n");
                                  navigator.clipboard.writeText(txt).then(() => toast.success("Versão da família copiada."));
                                }}
                              >
                                <Copy size={13} /> Copiar
                              </button>
                            </div>
                            {parecerAluno.versao_familia.texto.split(/\n+/).map((linha, i) => (
                              <p key={i} style={{ margin: "0 0 8px", fontSize: 13, lineHeight: 1.6, color: "#3a342c" }}>{linha}</p>
                            ))}
                            {parecerAluno.versao_familia.destaques?.length ? (
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                                {parecerAluno.versao_familia.destaques.map((d, i) => (
                                  <span key={i} style={{ background: "#fff", border: "1px solid #F0E2D0", color: "#6a4a2a", fontSize: 11.5, fontWeight: 600, padding: "4px 10px", borderRadius: 999 }}>{d}</span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {parecerDraft?.formato === "texto" ? (
                          <textarea
                            value={parecerDraft?.texto || ""}
                            onChange={(e) => setParecerDraft((d) => d ? { ...d, texto: e.target.value } : d)}
                            style={{ minHeight: 220, padding: 10, border: "1px solid var(--line-soft)", borderRadius: 8, fontSize: 13, fontFamily: "inherit", resize: "vertical" }}
                          />
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {(["resumo","pedagogico","comportamental","sensorial","familia","comunicacao_familias"] as const).map((k) => (
                              <div key={k}>
                                <label style={{ fontSize: 11, fontWeight: 700, textTransform: "capitalize", color: "var(--muted)" }}>{k.replace("_", " ")}</label>
                                <textarea
                                  value={(parecerDraft?.[k] as string) || ""}
                                  onChange={(e) => setParecerDraft((d) => d ? { ...d, [k]: e.target.value } : d)}
                                  style={{ width: "100%", minHeight: 60, padding: 8, border: "1px solid var(--line-soft)", borderRadius: 8, fontSize: 13, fontFamily: "inherit", resize: "vertical" }}
                                />
                              </div>
                            ))}
                            {(["avancos","desafios","encaminhamentos"] as const).map((k) => (
                              <div key={k}>
                                <label style={{ fontSize: 11, fontWeight: 700, textTransform: "capitalize", color: "var(--muted)" }}>{k} (uma por linha)</label>
                                <textarea
                                  value={(parecerDraft?.[k] as string[] | undefined)?.join("\n") || ""}
                                  onChange={(e) => setParecerDraft((d) => d ? { ...d, [k]: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) } : d)}
                                  style={{ width: "100%", minHeight: 60, padding: 8, border: "1px solid var(--line-soft)", borderRadius: 8, fontSize: 13, fontFamily: "inherit", resize: "vertical" }}
                                />
                              </div>
                            ))}
                          </div>
                        )}
                        <div style={{ display: "flex", gap: 8 }}>
                          <button className="rel-btn-card accent" onClick={() => {
                            if (parecerDraft) setParecerByAluno((all) => ({ ...all, [a.id]: { ...parecerDraft } }));
                            setEditandoParecer(false); setParecerDraft(null);
                            toast.success("Parecer salvo.");
                          }}><CheckCircle2 size={13} /> Salvar alterações</button>
                          <button className="rel-btn-card" onClick={() => { setEditandoParecer(false); setParecerDraft(null); }}>Cancelar</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="rel-modal-foot" style={{ flexWrap: "wrap" }}>
                <button className="rel-btn-card" onClick={() => { setAlunoModal(null); setBnccOpen({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd }); }}>
                  <ClipboardList size={13} /> {labelAvaliacaoParaTurma(a.turma, a.id)}
                </button>
                {isDone && (
                  <>
                    <button className="rel-btn-card" onClick={() => { setAlunoModal(null); sofia.openSofia({ prompt: `Mostre o parecer finalizado de ${a.nome}.`, send: false }); }}>
                      <FileText size={13} /> Ver parecer
                    </button>
                    <button className="rel-btn-card" onClick={exportWord}>
                      <Download size={13} /> Word
                    </button>
                    <button className="rel-btn-card dark" onClick={exportPdf}>
                      <Download size={13} /> PDF
                    </button>
                  </>
                )}
                <button className="rel-btn-card" onClick={() => setAlunoModal(null)}>Fechar</button>
              </div>
            </div>
          </div>
        );
      })()}

      {tutorialOpen && (
        <div className="rel-modal-bg" role="dialog" aria-modal="true" onClick={() => setTutorialOpen(false)}>
          <div className="rel-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 4 }}>Tutorial · 60s</div>
                <h3 style={{ margin: 0 }}>Como funciona esta página</h3>
                <div className="rel-modal-meta">Um passo a passo rápido para gerar pareceres com a Sofia.</div>
              </div>
              <button onClick={() => setTutorialOpen(false)} aria-label="Fechar" style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--text-soft)" }}><X size={18} /></button>
            </div>
            <div className="rel-modal-body">
              <ol style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 10 }}>
                <li><b>Cadastre o(a) aluno(a)</b> no botão <i>Cadastrar aluno</i>, vinculando a uma turma já criada.</li>
                <li><b>Avalie a BNCC</b> clicando em <i>Avaliar BNCC</i> no card do aluno: marque cada competência como NO, NA, ED ou CO.</li>
                <li><b>Gere o parecer com a Sofia</b>: ela usa anamnese, registros, PEI e a rubrica BNCC para escrever um rascunho.</li>
                <li><b>Revise e finalize</b>: edite o texto, salve em PDF/Word ou imprima quando estiver pronto.</li>
                <li><b>Acompanhe o progresso</b> nos KPIs do topo (a fazer, rascunho, finalizados e tempo economizado).</li>
                <li><b>Filtre</b> por status, turma, período ou apenas alunos PCD usando os filtros acima da lista.</li>
              </ol>
              <p style={{ marginTop: 14, fontSize: 12, color: "var(--muted)" }}>Dica: clique em qualquer card de aluno (ou em um(a) aluno(a) finalizado(a) abaixo) para abrir as ações específicas daquele status.</p>
            </div>
            <div className="rel-modal-foot">
              <button className="rel-btn-card" onClick={() => setTutorialOpen(false)}>Fechar</button>
              <button className="rel-btn-card dark" onClick={() => { setTutorialOpen(false); abrirNovoAluno(); }}>
                Começar agora <ArrowRight size={13} strokeWidth={2.4} />
              </button>
            </div>
          </div>
        </div>
      )}

      {statusModal && (() => {
        const labelMap: Record<"todo" | "draft" | "done", { title: string; eyebrow: string; desc: string }> = {
          todo:  { title: "Alunos a fazer",      eyebrow: "A FAZER",      desc: "Estes alunos ainda não tiveram a BNCC avaliada neste período." },
          draft: { title: "Pareceres em rascunho", eyebrow: "EM RASCUNHO", desc: "Avaliações iniciadas que ainda não foram concluídas." },
          done:  { title: "Pareceres finalizados", eyebrow: "FINALIZADOS", desc: "Pareceres já gerados — clique para revisar e exportar." },
        };
        const info = labelMap[statusModal];
        const lista = alunosLista.filter((a) => a.status === statusModal);
        return (
          <div className="rel-modal-bg" role="dialog" aria-modal="true" onClick={() => setStatusModal(null)}>
            <div className="rel-modal" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 4 }}>{info.eyebrow} · {lista.length}</div>
                  <h3 style={{ margin: 0 }}>{info.title}</h3>
                  <div className="rel-modal-meta">{info.desc}</div>
                </div>
                <button onClick={() => setStatusModal(null)} aria-label="Fechar" style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--text-soft)" }}><X size={18} /></button>
              </div>
              <div className="rel-modal-body" style={{ padding: 8 }}>
                {lista.length === 0 ? (
                  <div style={{ padding: 18, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Nenhum aluno nesta categoria.</div>
                ) : (
                  <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                    {lista.map((a) => (
                      <li key={a.id}>
                        <button
                          onClick={() => { setStatusModal(null); setAlunoModal({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd, status: a.status, statusLabel: a.statusLabel }); }}
                          style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 12px", borderRadius: 10, border: "1px solid var(--line-soft)", background: "#fff", cursor: "pointer", textAlign: "left" }}
                        >
                          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            <span style={{ fontWeight: 700, fontSize: 13.5, color: "var(--text)" }}>{a.nome}</span>
                            <span style={{ fontSize: 12, color: "var(--muted)" }}>{a.turma || "Sem turma"}{a.pcd ? ` · PCD: ${a.pcd}` : ""}{a.naoObservadas ? ` · ${a.naoObservadas} não observada(s)` : ""}</span>
                          </div>
                          <ArrowRight size={14} strokeWidth={2.2} color="var(--muted)" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rel-modal-foot">
                <button className="rel-btn-card" onClick={() => setStatusModal(null)}>Fechar</button>
                <button className="rel-btn-card dark" onClick={() => { setTab(statusModal); setStatusModal(null); document.getElementById("rel-filters-anchor")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
                  Ver na lista <ArrowRight size={13} strokeWidth={2.4} />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {printSelectOpen && (() => {
        const total = alunosLista.length;
        const allSelected = total > 0 && printSelected.size === total;
        const semParecer = alunosLista.filter((a) => printSelected.has(a.id) && !parecerByAluno[a.id]).length;
        return (
          <div className="rel-modal-bg" role="dialog" aria-modal="true" onClick={() => setPrintSelectOpen(false)}>
            <div className="rel-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 4 }}>IMPRIMIR EM LOTE · {printSelected.size}/{total}</div>
                  <h3 style={{ margin: 0 }}>Selecione os alunos para imprimir</h3>
                  <div className="rel-modal-meta">Cada aluno gera uma folha. Use <i>Salvar como PDF</i> na janela de impressão para um único arquivo.</div>
                </div>
                <button onClick={() => setPrintSelectOpen(false)} aria-label="Fechar" style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--text-soft)" }}><X size={18} /></button>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0 8px" }}>
                <button className="rel-btn-card" onClick={() => setPrintSelected(new Set(alunosLista.map((a) => a.id)))}>Selecionar todos</button>
                <button className="rel-btn-card" onClick={() => setPrintSelected(new Set(alunosLista.filter((a) => a.status === "done").map((a) => a.id)))}>Apenas finalizados</button>
                <button className="rel-btn-card" onClick={() => setPrintSelected(new Set())}>Limpar</button>
                {allSelected && <span style={{ alignSelf: "center", fontSize: 12, color: "var(--muted)" }}>Todos selecionados</span>}
              </div>

              <div className="rel-modal-body" style={{ padding: 6, maxHeight: "48vh", overflow: "auto" }}>
                {alunosLista.length === 0 ? (
                  <div style={{ padding: 18, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Nenhum aluno cadastrado ainda.</div>
                ) : (
                  <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                    {alunosLista.map((a) => {
                      const checked = printSelected.has(a.id);
                      const tem = Boolean(parecerByAluno[a.id]);
                      return (
                        <li key={a.id}>
                          <label style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10, border: "1px solid var(--line-soft)", background: checked ? "rgba(11,122,85,.06)" : "#fff", cursor: "pointer" }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePrintSelected(a.id)}
                              style={{ width: 16, height: 16, accentColor: "var(--accent)" }}
                            />
                            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                              <span style={{ fontWeight: 700, fontSize: 13.5, color: "var(--text)" }}>{a.nome}</span>
                              <span style={{ fontSize: 12, color: "var(--muted)" }}>{a.turma || "Sem turma"} · {a.statusLabel}{a.pcd ? ` · PCD: ${a.pcd}` : ""}</span>
                            </div>
                            {!tem && (
                              <span style={{ fontSize: 10.5, fontWeight: 700, color: "#9C6B1F", background: "#E8F6EF", padding: "2px 8px", borderRadius: 999 }}>Sem parecer</span>
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {semParecer > 0 && (
                <div style={{ marginTop: 10, fontSize: 12, color: "#9C6B1F", background: "#E8F6EF", border: "1px solid #E3F5EC", padding: "8px 10px", borderRadius: 8 }}>
                  {semParecer} aluno(s) selecionado(s) ainda não têm parecer gerado — só a rubrica BNCC será impressa.
                </div>
              )}

              <div className="rel-modal-foot">
                <button className="rel-btn-card" onClick={() => setPrintSelectOpen(false)}>Cancelar</button>
                <button
                  className="rel-btn-card dark"
                  onClick={() => {
                    const sel = alunosLista.filter((a) => printSelected.has(a.id)).map((a) => ({ id: a.id, nome: a.nome, turma: a.turma, pcd: a.pcd }));
                    if (sel.length === 0) { toast.error("Selecione ao menos um aluno."); return; }
                    setPrintSelectOpen(false);
                    printBatchReports(sel);
                  }}
                >
                  <Download size={13} strokeWidth={2.4} /> Imprimir {printSelected.size > 0 ? `(${printSelected.size})` : ""}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {loteSelectOpen && (() => {
        const total = alunosLista.length;
        const allSelected = total > 0 && loteSelected.size === total;
        const jaTem = alunosLista.filter((a) => loteSelected.has(a.id) && parecerByAluno[a.id]).length;
        return (
          <div className="rel-modal-bg" role="dialog" aria-modal="true" onClick={() => setLoteSelectOpen(false)}>
            <div className="rel-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 4 }}>GERAR EM LOTE · {loteSelected.size}/{total}</div>
                  <h3 style={{ margin: 0 }}>Selecione os alunos e o formato</h3>
                  <div className="rel-modal-meta">A Sofia gera um parecer para cada aluno selecionado, consumindo créditos.</div>
                </div>
                <button onClick={() => setLoteSelectOpen(false)} aria-label="Fechar" style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--text-soft)" }}><X size={18} /></button>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0 8px" }}>
                <button className="rel-btn-card" onClick={() => setLoteSelected(new Set(alunosLista.map((a) => a.id)))}>Selecionar todos</button>
                <button className="rel-btn-card" onClick={() => setLoteSelected(new Set(alunosLista.filter((a) => !parecerByAluno[a.id]).map((a) => a.id)))}>Apenas sem parecer</button>
                <button className="rel-btn-card" onClick={() => setLoteSelected(new Set())}>Limpar</button>
                {allSelected && <span style={{ alignSelf: "center", fontSize: 12, color: "var(--muted)" }}>Todos selecionados</span>}
              </div>

              <div className="rel-modal-body" style={{ padding: 6, maxHeight: "42vh", overflow: "auto" }}>
                {alunosLista.length === 0 ? (
                  <div style={{ padding: 18, textAlign: "center", color: "var(--muted)", fontSize: 13 }}>Nenhum aluno cadastrado ainda.</div>
                ) : (
                  <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                    {alunosLista.map((a) => {
                      const checked = loteSelected.has(a.id);
                      const tem = Boolean(parecerByAluno[a.id]);
                      return (
                        <li key={a.id}>
                          <label style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10, border: "1px solid var(--line-soft)", background: checked ? "rgba(11,122,85,.06)" : "#fff", cursor: "pointer" }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleLoteSelected(a.id)}
                              style={{ width: 16, height: 16, accentColor: "var(--accent)" }}
                            />
                            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                              <span style={{ fontWeight: 700, fontSize: 13.5, color: "var(--text)" }}>{a.nome}</span>
                              <span style={{ fontSize: 12, color: "var(--muted)" }}>{a.turma || "Sem turma"} · {a.statusLabel}{a.pcd ? ` · PCD: ${a.pcd}` : ""}</span>
                            </div>
                            {tem && (
                              <span style={{ fontSize: 10.5, fontWeight: 700, color: "#1F6B3A", background: "#ECFDF3", padding: "2px 8px", borderRadius: 999 }}>Já tem parecer</span>
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div style={{ marginTop: 12, padding: 12, border: "1px solid var(--line-soft)", borderRadius: 12, background: "var(--paper-2)" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", letterSpacing: ".06em", textTransform: "uppercase", marginBottom: 8 }}>
                  Formato do parecer
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 10, border: loteFormato === "topicos" ? "1.5px solid var(--accent)" : "1px solid var(--line-soft)", background: "#fff", cursor: "pointer", fontSize: 13 }}>
                    <input type="radio" name="lote-formato" checked={loteFormato === "topicos"} onChange={() => setLoteFormato("topicos")} />
                    <span><strong>Estruturado</strong> · por tópicos</span>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 10, border: loteFormato === "texto" ? "1.5px solid var(--accent)" : "1px solid var(--line-soft)", background: "#fff", cursor: "pointer", fontSize: 13 }}>
                    <input type="radio" name="lote-formato" checked={loteFormato === "texto"} onChange={() => setLoteFormato("texto")} />
                    <span><strong>Texto corrido</strong> · narrativo</span>
                  </label>
                </div>
              </div>

              {jaTem > 0 && (
                <div style={{ marginTop: 10, fontSize: 12, color: "#9C6B1F", background: "#E8F6EF", border: "1px solid #E3F5EC", padding: "8px 10px", borderRadius: 8 }}>
                  {jaTem} aluno(s) selecionado(s) já têm parecer — serão regenerados e substituirão o atual.
                </div>
              )}

              <div className="rel-modal-foot">
                <button className="rel-btn-card" onClick={() => setLoteSelectOpen(false)}>Cancelar</button>
                <button
                  className="rel-btn-card dark"
                  disabled={loteSelected.size === 0 || (loteFormato !== "topicos" && loteFormato !== "texto") || lote.ativo}
                  onClick={() => {
                    if (loteFormato !== "topicos" && loteFormato !== "texto") {
                      toast.error("Escolha o formato (estruturado ou texto corrido).");
                      return;
                    }
                    if (loteSelected.size === 0) {
                      toast.error("Selecione ao menos um(a) aluno(a).");
                      return;
                    }
                    const ids = Array.from(loteSelected);
                    setFormatoParecer(loteFormato);
                    setLoteSelectOpen(false);
                    void handleGerarLote(ids, loteFormato);
                  }}
                >
                  <Sparkles size={13} strokeWidth={2.4} /> Gerar {loteSelected.size > 0 ? `(${loteSelected.size})` : ""}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {configPeriodoOpen && (
        <div className="rel-modal-bg" onClick={() => setConfigPeriodoOpen(false)}>
          <div className="rel-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Período de avaliação</h3>
            <div className="rel-modal-meta">
              Defina o padrão usado nos banners e na geração dos {isEi ? "relatórios" : "pareceres"}.
              Você pode personalizar por turma — turmas sem configuração usam o padrão geral.
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ background: "var(--paper-2)", border: "1px solid var(--line-soft)", borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", letterSpacing: ".06em", textTransform: "uppercase", marginBottom: 8 }}>
                  Padrão geral
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 13.5, color: "var(--text)" }}>Avaliação:</span>
                  <select
                    value={tipoPeriodo}
                    onChange={(e) => setTipoPeriodo(e.target.value as TipoPeriodo)}
                    style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid var(--line-soft)", background: "#fff", fontSize: 13.5, color: "var(--text)" }}
                  >
                    <option value="Bimestral">Bimestral (4 períodos)</option>
                    <option value="Trimestral">Trimestral (3 períodos)</option>
                    <option value="Semestral">Semestral (2 períodos)</option>
                    <option value="Anual">Anual (1 período)</option>
                  </select>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", letterSpacing: ".06em", textTransform: "uppercase", marginBottom: 8 }}>
                  Por turma
                </div>
                {dashClasses.length === 0 ? (
                  <div style={{ fontSize: 13, color: "var(--muted)", padding: 12, background: "var(--paper-2)", border: "1px dashed var(--line-soft)", borderRadius: 10 }}>
                    Você ainda não cadastrou turmas. O padrão geral será usado para todos os alunos.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 320, overflowY: "auto" }}>
                    {dashClasses.map((c) => {
                      const atual = tipoPeriodoByTurma[c.name] ?? "";
                      const tipoEfetivo = (atual || tipoPeriodo) as TipoPeriodo;
                      const qtdAlunosTurma = alunosLista.filter((a) => a.turma === c.name).length;
                      const aplicarATodosDaTurma = () => {
                        setPeriodoByAluno((prev) => {
                          const next = { ...prev };
                          alunosLista.forEach((a) => { if (a.turma === c.name) delete next[a.id]; });
                          return next;
                        });
                        toast.success(`Período aplicado a todos os alunos de ${c.name}.`);
                      };
                      return (
                        <div key={c.name} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10, padding: "10px 12px", borderRadius: 10, border: "1px solid var(--line-soft)", background: "#fff" }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 13.5, color: "var(--text)" }}>{c.name}</div>
                            <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{c.grade || "—"}{c.school ? ` · ${c.school}` : ""}</div>
                          </div>
                          <select
                            value={atual}
                            onChange={(e) => {
                              const v = e.target.value;
                              setTipoPeriodoByTurma((prev) => {
                                const next = { ...prev };
                                if (!v) delete next[c.name];
                                else next[c.name] = v as TipoPeriodo;
                                return next;
                              });
                            }}
                            style={{ padding: "7px 9px", borderRadius: 9, border: "1px solid var(--line-soft)", background: "#fff", fontSize: 12.5, color: "var(--text)" }}
                          >
                            <option value="">Usar padrão ({tipoPeriodo})</option>
                            <option value="Bimestral">Bimestral</option>
                            <option value="Trimestral">Trimestral</option>
                            <option value="Semestral">Semestral</option>
                            <option value="Anual">Anual</option>
                          </select>
                          <button
                            type="button"
                            className="rel-btn-card"
                            onClick={aplicarATodosDaTurma}
                            disabled={qtdAlunosTurma === 0}
                            title={qtdAlunosTurma === 0 ? "Nenhum aluno cadastrado nesta turma" : `Remove overrides individuais e aplica ${tipoEfetivo} a todos os alunos de ${c.name}`}
                            style={{ fontSize: 12 }}
                          >
                            Aplicar a todos da turma
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="rel-modal-foot">
              <button
                className="rel-btn-card"
                onClick={() => {
                  setTipoPeriodoByTurma({});
                  toast.success("Configurações por turma restauradas para o padrão.");
                }}
              >
                Restaurar padrão em todas
              </button>
              <button className="rel-btn-card dark" onClick={() => { setConfigPeriodoOpen(false); toast.success("Configurações salvas."); }}>
                Concluído
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
