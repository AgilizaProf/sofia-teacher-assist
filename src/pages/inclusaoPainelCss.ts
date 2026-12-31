// Visual "Painel" da página de Inclusão (/inclusao).
// Vem depois do CSS original da página e só troca a aparência:
// contador pequeno no topo e ações em cartões com nome e explicação. Na ficha
// do aluno: os dados numa linha, as partes em abas e um "próximo passo" só.

export const incPainelCss = `
.pn.inc-root{
  --primary:#14161F;--primary-dark:#14161F;--accent:#0B7A55;--accent-warm:#0B7A55;--accent-soft:#CDEFE2;
  --success:#0B7A55;--warn:#C98A10;--danger:#F2604B;
  --bg:#EDF0F5;--card:#FFFFFF;--text:#14161F;--muted:#596074;--border:#D6DBE5;
  font-family:var(--pn-body);background:var(--pn-bg);
}
.pn.inc-root h1,.pn.inc-root h2,.pn.inc-root h3,.pn.inc-root h4{font-family:var(--pn-display);letter-spacing:-.03em;}
.pn.inc-root .inc-app{display:block;min-height:0;max-width:1240px;margin:0 auto;}
.pn.inc-root .inc-main{padding-top:0;}
.pn.inc-root .inc-content{padding:22px 24px 64px;}

/* Topo e blocos */
.inc-title{margin:14px 0 0!important;font-weight:800;font-size:34px;letter-spacing:-.045em!important;line-height:1.1;}
.pn.inc-root .inc-block-title{margin:24px 0 10px;font-weight:700;font-size:17px;letter-spacing:-.02em;}
.inc-block-sub{margin:-4px 0 0!important;color:var(--pn-muted);font-size:14px;}

/* Cartões de ação */
.inc-actions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;}
.pn.inc-root .inc-action{display:flex;align-items:center;gap:12px;text-align:left;padding:12px;min-height:80px;
  background:var(--pn-surface);border:2px solid var(--pn-ink);border-radius:16px;box-shadow:3px 3px 0 var(--pn-ink);color:var(--pn-ink);
  cursor:pointer;text-decoration:none;transition:transform .12s,box-shadow .12s;}
.pn.inc-root .inc-action:hover{transform:translate(-1px,-1px);box-shadow:5px 5px 0 var(--pn-ink);}
.pn.inc-root .inc-action:active{transform:translate(2px,2px);box-shadow:1px 1px 0 var(--pn-ink);}
.pn.inc-root .inc-action.main{background:var(--pn-green);color:#fff;}
.inc-action .ic{flex:none;width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;
  border:1.5px solid var(--pn-ink);background:var(--pn-green-soft);color:var(--pn-green);}
.inc-action .ic.sky{background:var(--pn-blue-soft);color:#1F5FC8;}
.inc-action .ic.sun{background:var(--pn-cream);color:#7A4F00;}
.inc-action .ic.ink{background:var(--pn-ink);color:#fff;}
.pn.inc-root .inc-action.main .ic{background:var(--pn-sun);color:var(--pn-ink);}
.inc-action .tx{min-width:0;display:flex;flex-direction:column;gap:3px;}
.inc-action b{font-family:var(--pn-display);font-weight:700;font-size:15px;letter-spacing:-.02em;line-height:1.2;}
.inc-action small{font-size:12.5px;line-height:1.35;color:var(--pn-muted);}
.inc-action.main small{color:#D4F3E6;}

/* Situação de todos os alunos */
.inc-resumo{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;}
.inc-res{display:grid;grid-template-columns:30px minmax(0,1fr) auto;grid-template-areas:"ic lb nm" "ic sm nm";column-gap:10px;row-gap:1px;align-items:center;
  background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:14px;padding:10px 12px;}
.inc-res .ic{grid-area:ic;width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:var(--pn-green-soft);color:var(--pn-green);}
.inc-res .ic.sky{background:var(--pn-blue-soft);color:#1F5FC8;}
.inc-res .ic.sun{background:var(--pn-cream);color:#7A4F00;}
.inc-res .ic.coral{background:var(--pn-pink);color:#A3301F;}
.inc-res .lb{grid-area:lb;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--pn-muted);}
.inc-res small{grid-area:sm;font-size:11.5px;color:var(--pn-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.inc-res b{grid-area:nm;font-family:var(--pn-display);font-weight:800;font-size:24px;letter-spacing:-.03em;text-align:right;}
.inc-res b span{font-family:var(--pn-body);font-size:12px;font-weight:600;color:var(--pn-muted);letter-spacing:0;}

/* Lista de alunos */
.pn.inc-root .list-actions{display:none;}
.pn.inc-root .list-toolbar{margin-top:12px;}
.pn.inc-root .list-search input{border:1.5px solid var(--pn-line);border-radius:12px;font-size:14px;}
.pn.inc-root .list-search input:focus{border-color:var(--pn-ink);}
.pn.inc-root .list-filter{border:1.5px solid var(--pn-line);border-radius:10px;background:var(--pn-surface);padding:9px 34px 9px 12px;font-weight:600;position:relative;min-height:42px;}
.pn.inc-root .list-filter::after{content:"";position:absolute;right:14px;top:50%;width:7px;height:7px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:translateY(-70%) rotate(45deg);}
.pn.inc-root .list-filter[aria-expanded="true"]::after{transform:translateY(-30%) rotate(-135deg);}
.pn.inc-root .student-card{background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:18px;}
.pn.inc-root .student-card:hover{border-color:var(--pn-ink);box-shadow:4px 4px 0 var(--pn-ink);transform:translate(-2px,-2px);background:var(--pn-surface);}
.pn.inc-root .student-card h3,.pn.inc-root .student-card b{font-family:var(--pn-display);}

/* Botões */
.pn.inc-root .btn{border-radius:12px;font-weight:700;font-size:13.5px;border:2px solid var(--pn-ink)!important;box-shadow:3px 3px 0 var(--pn-ink);}
.pn.inc-root .btn:hover{transform:translate(-1px,-1px);box-shadow:4px 4px 0 var(--pn-ink);}
.pn.inc-root .btn-secondary,.pn.inc-root .btn-secondary:hover{background:var(--pn-surface);color:var(--pn-ink);}
.pn.inc-root .btn-primary,.pn.inc-root .btn-primary:hover{background:var(--pn-green)!important;color:#fff!important;}
.pn.inc-root .kpi{border:1.5px solid var(--pn-line);border-radius:14px;}
.pn.inc-root .kpi-value{font-family:var(--pn-display);font-weight:800;letter-spacing:-.03em;}
.pn.inc-root .kpi-accent{background:var(--pn-green-soft);border:1.5px solid var(--pn-green);color:var(--pn-ink);}
.pn.inc-root .kpi-accent .kpi-label,.pn.inc-root .kpi-accent .kpi-sub{color:#064E36;}
.pn.inc-root .kpi-accent .kpi-value{color:var(--pn-ink);}

/* Ficha do aluno: os dados numa linha e um botão só */
.pn.inc-root .ficha-abrindo{margin-top:24px;color:var(--pn-muted);font-size:15px;}
.pn.inc-root .ficha-topo{margin-top:4px;}
.pn.inc-root .ficha-topo .back{font-size:14px;font-weight:600;min-height:32px;margin-bottom:6px;}
.ficha-cab{display:flex;align-items:flex-end;justify-content:space-between;gap:16px 24px;flex-wrap:wrap;margin-bottom:18px;}
.ficha-quem{flex:1 1 320px;min-width:0;}
.pn.inc-root .ficha-topo h1{font-weight:800;font-size:36px;letter-spacing:-.045em;line-height:1.1;overflow-wrap:anywhere;}
.pn.inc-root .ficha-info{margin-top:8px;color:var(--pn-muted);font-size:15.5px;line-height:1.7;}
.ficha-diag{display:inline-block;margin-right:8px;padding:0 10px;background:var(--pn-pink);border:1.5px solid var(--pn-ink);border-radius:999px;
  color:var(--pn-ink);font-weight:700;font-size:14px;line-height:1.6;}
.pn.inc-root .ficha-editar{margin-left:10px;padding:4px 2px;color:var(--pn-green);font-weight:700;font-size:14.5px;text-decoration:underline;text-underline-offset:3px;}
.pn.inc-root .ficha-editar:hover{color:var(--pn-ink);}
.pn.inc-root .ficha-avisos{margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;}
.ficha-aviso{display:inline-block;padding:3px 10px;border:1.5px solid var(--pn-line);border-radius:999px;background:var(--pn-surface);
  color:var(--pn-muted);font-size:13.5px;line-height:1.5;}
.ficha-aviso b{color:var(--pn-ink);font-weight:700;}
.ficha-aviso.ok{background:var(--pn-green-soft);border-color:var(--pn-green);color:#064E36;}
.ficha-aviso.andamento{background:var(--pn-cream);border-color:#C98A10;color:#5A4A1F;}
.pn.inc-root .ficha-acao{padding:12px 18px;border-radius:14px;font-size:15px;}

/* Partes da ficha em abas */
.inc-abas{display:flex;flex-wrap:wrap;gap:6px;padding:6px;background:var(--pn-surface);border:2px solid var(--pn-ink);border-radius:16px;}
.pn.inc-root .inc-abas [role="tab"]{flex:1 1 auto;min-height:44px;padding:10px 14px;border-radius:11px;
  font-weight:700;font-size:15px;color:var(--pn-muted);text-align:center;white-space:nowrap;transition:background .12s,color .12s;}
.pn.inc-root .inc-abas [role="tab"]:hover{background:var(--pn-bg);color:var(--pn-ink);}
.pn.inc-root .inc-abas [role="tab"][aria-selected="true"]{background:var(--pn-ink);color:#fff;}
.pn.inc-root .inc-abas [role="tab"]:focus-visible,.pn.inc-root .ficha-passo:focus-visible,
.pn.inc-root .ficha-editar:focus-visible,.pn.inc-root .ficha-link:focus-visible{outline:3px solid var(--pn-green);outline-offset:2px;}
.pn.inc-root .panel{margin-top:18px;}
.pn.inc-root .panel.ficha-resumo{gap:18px;}

/* Cartões do Resumo e da aba PEI */
.ficha-card{background:var(--pn-surface);border:2px solid var(--pn-ink);border-radius:20px;box-shadow:4px 4px 0 var(--pn-ink);padding:22px;}
.pn.inc-root .ficha-card h2{font-weight:700;font-size:20px;letter-spacing:-.02em;line-height:1.25;}
.pn.inc-root .ficha-mu{margin-top:4px;color:var(--pn-muted);font-size:15px;}
.pn.inc-root .ficha-texto{margin-top:12px;font-size:15px;line-height:1.55;max-width:70ch;}
.pn.inc-root .ficha-vazio{margin-top:10px;color:var(--pn-muted);font-size:15px;}
.ficha-card-topo{display:flex;align-items:center;justify-content:space-between;gap:8px 16px;flex-wrap:wrap;}
.ficha-card-linha{display:flex;align-items:center;justify-content:space-between;gap:12px 16px;flex-wrap:wrap;}
.pn.inc-root .ficha-link{padding:4px 2px;color:var(--pn-green);font-weight:700;font-size:14.5px;text-decoration:underline;text-underline-offset:3px;}
.pn.inc-root .ficha-link:hover{color:var(--pn-ink);}
.ficha-acoes{display:flex;flex-wrap:wrap;gap:12px;margin-top:16px;}
.pn.inc-root .ficha-acoes .btn{padding:12px 18px;border-radius:14px;font-size:15px;text-decoration:none;}

/* Próximo passo: três etapas, a de agora em destaque */
.ficha-passos{list-style:none;margin:18px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}
.pn.inc-root .ficha-passo{width:100%;height:100%;display:flex;align-items:center;gap:12px;padding:14px;text-align:left;
  background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:14px;color:var(--pn-ink);transition:border-color .12s;}
.pn.inc-root .ficha-passo:hover{border-color:var(--pn-ink);}
.pn.inc-root .ficha-passo.agora{padding:13.5px;border:2px solid var(--pn-ink);background:var(--pn-cream);}
.ficha-passo .n{flex:none;width:32px;height:32px;display:grid;place-items:center;border:2px solid var(--pn-ink);border-radius:50%;
  background:var(--pn-surface);font-family:var(--pn-display);font-weight:800;font-size:15px;}
.ficha-passo.agora .n{background:var(--pn-sun);}
.ficha-passo.feito .n{background:var(--pn-green);border-color:var(--pn-green);color:#fff;}
.ficha-passo .tx{min-width:0;display:flex;flex-direction:column;gap:2px;}
.ficha-passo b{font-weight:700;font-size:16px;line-height:1.25;}
.ficha-passo small{font-size:13.5px;line-height:1.35;color:var(--pn-muted);}
.ficha-passo.agora small{color:#5A4A1F;}

/* Últimos registros, anamnese e evolução */
.ficha-registros{display:flex;flex-direction:column;gap:8px;margin-top:12px;}
.pn.inc-root .ficha-registros .reg-item{padding:12px 14px;border:1.5px solid var(--pn-line);border-radius:14px;}
.pn.inc-root .ficha-registros .reg-item-head{margin-bottom:4px;}
.pn.inc-root .ficha-registros .reg-when{font-family:var(--pn-body);font-size:13px;font-weight:600;}
.pn.inc-root .ficha-registros .reg-author{font-size:13px;}
.pn.inc-root .ficha-registros .reg-body{font-size:14.5px;}
.ficha-niveis{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:0 28px;margin-top:10px;}
.ficha-nivel{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px dashed var(--pn-line);font-size:14.5px;}
.ficha-nivel b{flex:none;padding:1px 10px;border-radius:999px;background:var(--pn-bg);font-weight:700;font-size:13.5px;}
.ficha-nivel b.ok{background:var(--pn-green-soft);color:#064E36;}
.ficha-nivel b.warn{background:var(--pn-cream);color:#5A4A1F;}
.ficha-listas{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px 28px;margin-top:16px;font-size:14.5px;}
.ficha-listas b{display:block;font-weight:700;font-size:13.5px;}
.ficha-listas ul{margin:4px 0 0;padding-left:20px;list-style:disc;line-height:1.5;}
.ficha-skills{margin-top:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px 28px;}
.pn.inc-root .ficha-skills .skill{margin-bottom:0;}
.pn.inc-root .ficha-skills .skill-head{font-size:14px;}
.pn.inc-root .ficha-skills .skill-head span{font-family:var(--pn-body);font-size:13px;}
.pn.inc-root .ficha-lei{color:var(--pn-muted);font-size:13px;text-align:center;}

@media(max-width:1024px){
  .inc-resumo{grid-template-columns:repeat(2,minmax(0,1fr));}
  .inc-actions{grid-template-columns:repeat(2,minmax(0,1fr));}
}
@media(max-width:860px){
  .pn.inc-root .inc-content{padding:16px 16px 120px;}
  .inc-title{font-size:28px;}
  .inc-actions{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}
  .inc-resumo{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
  .inc-res{grid-template-columns:minmax(0,1fr);grid-template-areas:"ic" "lb" "nm" "sm";row-gap:4px;padding:10px;}
  .inc-res b{text-align:left;font-size:22px;}
  .inc-res .lb{font-size:12px;letter-spacing:.02em;}
  .pn.inc-root .inc-action{flex-direction:column;align-items:flex-start;gap:8px;min-height:0;}
  .inc-action .ic{width:38px;height:38px;}
  .inc-action b{font-size:14.5px;}
  .inc-action small{font-size:12px;}
}
/* Ficha do aluno no celular: as seis abas em duas linhas de três, sem rolar para o lado */
@media(max-width:760px){
  .pn.inc-root .ficha-topo h1{font-size:28px;}
  .pn.inc-root .ficha-info{font-size:15px;}
  .ficha-cab{display:block;margin-bottom:14px;}
  .pn.inc-root .ficha-acao{width:100%;justify-content:center;margin-top:14px;}
  .inc-abas{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:5px;border-radius:14px;}
  .pn.inc-root .inc-abas [role="tab"]{padding:10px 2px;font-size:14px;}
  .ficha-card{padding:16px;border-radius:18px;}
  .pn.inc-root .ficha-card h2{font-size:18px;}
  .ficha-passos{grid-template-columns:minmax(0,1fr);gap:8px;margin-top:14px;}
  .pn.inc-root .ficha-passo:not(.agora){padding:10px 14px;}
  .ficha-passo:not(.agora) small{display:none;}
  .pn.inc-root .ficha-acoes .btn{width:100%;justify-content:center;}
}
`;
