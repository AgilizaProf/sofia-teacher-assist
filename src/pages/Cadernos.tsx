import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { PainelNav, painelTokensCss, ICONS } from "@/components/painel/PainelNav";

// Cadernos prontos: conteúdo do plano PRO. Quem não tem o PRO pago (inclusive
// quem está no período grátis) navega pelos anos, disciplinas e temas e vê os
// títulos das fichas com cadeado; ao tocar numa ficha, aparece o aviso do
// plano PRO. Embaixo, a prévia desfocada (3 miniaturas reais das fichas, em
// public/cadernos/previa-N.jpg) e os botões para assinar. Com o PRO,
// e sempre para o admin, a página mostra os cartões por ano e disciplina (como
// na tela de Vídeos) e a busca por assunto ou código da BNCC, com cada
// atividade e todos os PDFs onde ela aparece (ver CadernosBusca).

import { TIPOS_FOLHA } from "@/lib/cadernos/folhas";
import { CadernosBusca } from "@/components/cadernos/CadernosBusca";
import { useAcessoPro } from "@/lib/plano/useAcessoPro";
import { ConvitePro } from "@/components/plano/ConvitePro";

const PREVIAS = ["/cadernos/previa-1.jpg", "/cadernos/previa-2.jpg", "/cadernos/previa-3.jpg"];

const css = `
.cd{min-height:100dvh;padding-bottom:40px;}
.cd-wrap{max-width:1100px;margin:0 auto;padding:22px 24px 0;}
.cd-eyebrow{font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--pn-green);}
.cd-title{margin:6px 0 4px;font-family:var(--pn-display);font-weight:800;font-size:32px;letter-spacing:-.045em;line-height:1.05;}
.cd-sub{margin:0;color:var(--pn-muted);font-size:15px;line-height:1.5;max-width:62ch;}
.cd-lock{display:flex;gap:10px;align-items:flex-start;margin:16px 0;padding:12px 16px;border-radius:14px;background:var(--pn-cream);border:2px solid var(--pn-ink);font-size:15px;line-height:1.45;}
.cd-lock svg{width:20px;height:20px;flex:none;margin-top:1px;}
.cd-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;}
.cd-card{background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:16px;padding:10px;display:grid;gap:10px;}
.cd-th{position:relative;display:block;width:100%;padding:0;border:1px solid var(--pn-line);border-radius:10px;overflow:hidden;background:#fff;cursor:pointer;aspect-ratio:210/240;}
.cd-th img{display:block;width:100%;height:100%;object-fit:cover;object-position:top;filter:blur(7px);-webkit-filter:blur(7px);transform:scale(1.06);}
.cd-selo{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:6px;white-space:nowrap;
  padding:6px 10px;border-radius:10px;background:var(--pn-ink);color:#fff;font-size:13px;font-weight:700;box-shadow:3px 3px 0 var(--pn-sun);}
.cd-selo svg{width:14px;height:14px;}
.cd-acts{display:flex;gap:6px;flex-wrap:wrap;}
.cd-acts button{height:34px;padding:0 12px;border-radius:9px;border:1.5px solid var(--pn-line);background:#fff;font-family:inherit;font-size:13.5px;font-weight:700;color:var(--pn-muted);cursor:pointer;display:inline-flex;align-items:center;gap:5px;}
.cd-acts button svg{width:13px;height:13px;}
.cd-acts button:hover{border-color:var(--pn-ink);color:var(--pn-ink);}
.cd-como{margin:26px 0 10px;font-family:var(--pn-display);font-size:18px;letter-spacing:-.02em;}
.cd-what{margin-top:22px;background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:18px;padding:18px;}
.cd-what h2{margin:0 0 10px;font-family:var(--pn-display);font-size:18px;}
.cd-what ul{margin:0;padding-left:20px;display:grid;gap:6px;font-size:15px;line-height:1.45;}
.cd-what p{margin:12px 0 0;font-size:14px;color:var(--pn-muted);}
.cd-what a{color:var(--pn-green);font-weight:700;}
.cd-bg{position:fixed;inset:0;z-index:80;background:rgba(20,22,31,.5);display:flex;align-items:center;justify-content:center;padding:16px;}
.cd-modal{width:100%;max-width:520px;max-height:90vh;overflow:auto;background:var(--pn-surface);border:2px solid var(--pn-ink);border-radius:20px;box-shadow:6px 6px 0 var(--pn-ink);padding:20px;}
.cd-modal h2{margin:0 0 12px;font-family:var(--pn-display);font-size:22px;letter-spacing:-.03em;}
.cd-prev{position:relative;border:1.5px solid var(--pn-line);border-radius:12px;overflow:hidden;max-height:52vh;background:#fff;}
.cd-prev img{display:block;width:100%;filter:blur(12px);-webkit-filter:blur(12px);transform:scale(1.04);}
.cd-tag{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:var(--pn-ink);color:#fff;border-radius:16px;padding:18px 22px;display:grid;gap:4px;justify-items:center;text-align:center;box-shadow:4px 4px 0 var(--pn-sun);width:min(340px,86%);}
.cd-tag b{font-family:var(--pn-display);font-size:20px;}
.cd-tag span{font-size:13.5px;opacity:.9;}
@media (max-width:860px){
  .cd{padding-bottom:110px;}
  .cd-wrap{padding:16px max(16px,env(safe-area-inset-right,0px)) 0 max(16px,env(safe-area-inset-left,0px));}
  .cd-title{font-size:27px;}
  .cd-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}
  .cd-grid .cd-card:nth-child(3){display:none;}
}
@media (max-width:380px){.cd-acts button{padding:0 9px;}}
`;

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function Cadernos() {
  const acesso = useAcessoPro();
  if (!acesso.ready) return <CadernosCarregando />;
  if (acesso.aberto) return <CadernosAbertos admin={acesso.isAdmin && !acesso.pro} />;
  return <CadernosTrancados />;
}

function CadernosCarregando() {
  return (
    <div className="pn cd">
      <style dangerouslySetInnerHTML={{ __html: painelTokensCss + css }} />
      <PainelNav />
      <main className="cd-wrap">
        <span className="cd-eyebrow">Cadernos prontos</span>
        <p className="cd-sub">Carregando…</p>
      </main>
    </div>
  );
}

function CadernosAbertos({ admin }: { admin: boolean }) {
  return (
    <div className="pn cd">
      <style dangerouslySetInnerHTML={{ __html: painelTokensCss + css }} />
      <PainelNav />
      <main className="cd-wrap">
        <span className="cd-eyebrow">Cadernos prontos</span>
        <h1 className="cd-title">Atividades prontas para imprimir</h1>
        <p className="cd-sub">
          Escolha o ano e a disciplina, ou busque pelo assunto. Cada ficha mostra todos os cadernos
          onde ela está e abre só a página certa, pronta para imprimir.
        </p>
        {admin && (
          <div className="cd-lock" role="note">
            <Svg>{ICONS.lock}</Svg>
            <span>
              <b>Acesso de administrador.</b> Quem não tem o plano PRO vê o cadeado. Os PDFs são
              enviados em <Link to="/admin/cadernos">Admin › Cadernos</Link>.
            </span>
          </div>
        )}
        <CadernosBusca />
        <p className="cd-sub" style={{ marginTop: 22 }}>
          Quer uma atividade nova sobre outro tema?{" "}
          <Link to="/assistente" style={{ color: "var(--pn-green)", fontWeight: 700 }}>
            Criar com a Sofia
          </Link>
          .
        </p>
      </main>
    </div>
  );
}

function CadernosTrancados() {
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAviso(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aviso]);

  return (
    <div className="pn cd">
      <style dangerouslySetInnerHTML={{ __html: painelTokensCss + css }} />
      <PainelNav />
      <main className="cd-wrap">
        <span className="cd-eyebrow">Cadernos prontos</span>
        <h1 className="cd-title">Fichas prontas para imprimir</h1>
        <p className="cd-sub">
          Escolha o ano e a disciplina para ver as fichas que vêm no plano PRO, prontas para
          imprimir e com versão PCD.
        </p>

        <ConvitePro oQue="Os cadernos prontos" local="cadernos" />

        <CadernosBusca trancado onTrancado={() => setAviso(PREVIAS[0])} />

        <h2 className="cd-como">Veja como são as fichas</h2>
        <div className="cd-grid">
          {PREVIAS.map((src, i) => (
            <div className="cd-card" key={src}>
              <button
                type="button"
                className="cd-th"
                aria-label={`Prévia ${i + 1}: só no plano PRO`}
                onClick={() => setAviso(src)}
              >
                <img src={src} alt="" loading="lazy" width={513} height={725} />
                <span className="cd-selo">
                  <Svg>{ICONS.lock}</Svg>Plano PRO
                </span>
              </button>
              <div className="cd-acts">
                <button type="button" onClick={() => setAviso(src)}>
                  <Svg>{ICONS.lock}</Svg>Ver
                </button>
                <button type="button" onClick={() => setAviso(src)}>
                  <Svg>{ICONS.lock}</Svg>PDF
                </button>
                <button type="button" onClick={() => setAviso(src)}>
                  <Svg>{ICONS.lock}</Svg>PCD
                </button>
              </div>
            </div>
          ))}
        </div>

        <section className="cd-what" aria-labelledby="cd-what-h">
          <h2 id="cd-what-h">O que vem no PRO</h2>
          <ul>
            <li>Fichas separadas por ano de escolaridade e disciplina.</li>
            <li>Prontas para imprimir, em PDF.</li>
            <li>
              Para Educação Infantil e Fundamental 1, seis tipos de folha:{" "}
              {TIPOS_FOLHA.map((t) => t.nome).join(", ")}.
            </li>
            <li>
              Ao buscar uma atividade da BNCC no Planejamento, o app sugere junto as folhas que
              estão de acordo com a busca.
            </li>
            <li>Um toque para guardar na Minha Biblioteca e usar de novo no próximo ano.</li>
          </ul>
          <p>
            Enquanto isso, guarde o que você já usa na{" "}
            <Link to="/biblioteca">Minha Biblioteca</Link>.
          </p>
        </section>
      </main>

      {aviso && (
        <div className="cd-bg" onClick={() => setAviso(null)}>
          <div
            className="cd-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cd-modal-h"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="cd-modal-h">Cadernos prontos</h2>
            <div className="cd-prev">
              <img src={aviso} alt="" />
              <div className="cd-tag">
                <b>Só no plano PRO</b>
                <span>A visualização, o PDF e a versão adaptada abrem com o plano PRO.</span>
              </div>
            </div>
            <ConvitePro oQue="Os cadernos prontos" local="cadernos_previa" />
            <div>
              <button type="button" className="pn-btn" autoFocus onClick={() => setAviso(null)}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
