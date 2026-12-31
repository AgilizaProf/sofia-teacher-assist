import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { anotarSaida } from "@/lib/admin/registroDeUso";
import { useAcessoPro } from "@/lib/plano/useAcessoPro";
import { ConvitePro } from "@/components/plano/ConvitePro";
import {
  abrirPdf,
  atividadesParaPlano,
  carregarCatalogo,
  NOME_TIPO,
  type Atividade,
} from "@/lib/cadernos/catalogo";
import {
  CATALOGO_FOLHAS,
  TIPOS_FOLHA,
  tiposDeAcordo,
  type EtapaFolha,
} from "@/lib/cadernos/folhas";

// Bloco "Atividades em folha (PDF)": complemento à atividade da BNCC que a
// professora está buscando. Aparece só para Educação Infantil e Fundamental 1.
// Para quem não tem o plano PRO pago (inclusive no período grátis), mostra os
// tipos de folha com a prévia desfocada e os botões para assinar, igual à
// página Cadernos. Com o PRO (e sempre para o admin), mostra as fichas reais
// do catálogo que batem com a habilidade, o ano e a disciplina.

const PREVIAS = ["/cadernos/previa-1.jpg", "/cadernos/previa-2.jpg", "/cadernos/previa-3.jpg"];

const css = `
.fs{background:#fff;border:2px solid #14161F;border-radius:20px;box-shadow:4px 4px 0 #14161F;padding:18px;color:#14161F;font-family:'DM Sans',-apple-system,sans-serif;text-align:left;}
.fs-eyebrow{font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#0B7A55;}
.fs h2{margin:4px 0 4px;font-family:'Sora',sans-serif;font-weight:700;font-size:19px;letter-spacing:-.02em;line-height:1.2;}
.fs-sub{margin:0;font-size:14.5px;line-height:1.5;color:#596074;}
.fs-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0;padding:0;list-style:none;}
.fs-chips li{font-size:13px;font-weight:700;padding:4px 10px;border-radius:999px;background:#CDEFE2;border:1.5px solid #14161F;}
.fs-lock{display:flex;gap:8px;align-items:flex-start;margin:12px 0;padding:10px 12px;border-radius:12px;background:#FFE2A8;border:2px solid #14161F;font-size:14px;line-height:1.45;}
.fs-lock svg{width:18px;height:18px;flex:none;margin-top:1px;}
.fs-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;}
.fs-card{display:grid;gap:6px;padding:0;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;min-width:0;}
.fs-th{position:relative;display:block;border:1.5px solid #D6DBE5;border-radius:10px;overflow:hidden;background:#fff;aspect-ratio:210/170;}
.fs-card:hover .fs-th,.fs-card:focus-visible .fs-th{border-color:#14161F;}
.fs-th img{display:block;width:100%;height:100%;object-fit:cover;object-position:top;filter:blur(7px);-webkit-filter:blur(7px);transform:scale(1.08);}
.fs-selo{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:5px 8px;border-radius:9px;background:#14161F;color:#fff;font-size:12px;font-weight:700;box-shadow:2px 2px 0 #FFB224;}
.fs-selo svg{width:12px;height:12px;}
.fs-nome{font-size:14px;font-weight:700;line-height:1.2;}
.fs-res{font-size:12.5px;color:#596074;line-height:1.3;}
.fs-bg{position:fixed;inset:0;z-index:90;background:rgba(20,22,31,.5);display:flex;align-items:center;justify-content:center;padding:16px;}
.fs-modal{width:100%;max-width:440px;background:#fff;border:2px solid #14161F;border-radius:20px;box-shadow:6px 6px 0 #14161F;padding:20px;color:#14161F;font-family:'DM Sans',-apple-system,sans-serif;}
.fs-modal h3{margin:0 0 8px;font-family:'Sora',sans-serif;font-size:20px;letter-spacing:-.03em;}
.fs-modal p{margin:0 0 14px;font-size:15px;line-height:1.5;}
.fs-ok{height:44px;padding:0 18px;border-radius:12px;border:2px solid #14161F;background:#0B7A55;color:#fff;font:inherit;font-weight:700;box-shadow:3px 3px 0 #14161F;cursor:pointer;}
.fs-lista{display:grid;gap:8px;margin:12px 0 0;}
.fs-item{display:grid;gap:4px;padding:10px 12px;border:1.5px solid #D6DBE5;border-radius:12px;}
.fs-item-meta{font-size:12.5px;font-weight:700;color:#0B7A55;}
.fs-item-tit{font-size:15px;line-height:1.3;}
.fs-item-pdfs{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;}
.fs-item-pdfs button{height:32px;padding:0 10px;border-radius:9px;border:1.5px solid #14161F;background:#fff;font:inherit;font-size:13px;font-weight:700;cursor:pointer;color:#14161F;}
.fs-item-pdfs button:hover{background:#CDEFE2;}
.fs-todas{display:inline-block;margin-top:12px;font-weight:700;color:#0B7A55;font-size:14.5px;}
@media (max-width:1100px){.fs-grid{grid-template-columns:repeat(3,minmax(0,1fr));}}
@media (max-width:520px){.fs{padding:14px;border-radius:18px;box-shadow:3px 3px 0 #14161F;}
  .fs-grid{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:10px;padding-bottom:4px;}
  .fs-card{flex:0 0 42%;scroll-snap-align:start;}}
`;

function Cadeado() {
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
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

type PropsFolhas = {
  etapa: EtapaFolha | null;
  ano?: string;
  componentes?: string[];
  habilidades?: string[];
  className?: string;
};

export function FolhasSugeridas(props: PropsFolhas) {
  const acesso = useAcessoPro();
  if (!props.etapa || !acesso.ready) return null;
  if (acesso.aberto) return <FolhasDoCatalogo {...props} />;
  return <FolhasTrancadas {...props} />;
}

const MOSTRAR = 4;

function FolhasDoCatalogo(props: PropsFolhas) {
  const { etapa, ano, className } = props;
  const componentes = (props.componentes ?? []).filter(Boolean);
  const habilidades = (props.habilidades ?? []).filter(Boolean);
  const [lista, setLista] = useState<Atividade[] | null>(null);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const chaveBusca = JSON.stringify([etapa, ano, componentes, habilidades]);

  useEffect(() => {
    let vivo = true;
    carregarCatalogo()
      .then((cat) => {
        if (vivo) setLista(atividadesParaPlano(cat, { etapa, ano, componentes, habilidades }));
      })
      .catch(() => vivo && setLista([]));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveBusca]);

  if (!lista || lista.length === 0) return null;

  const abrir = async (arquivo: string, pagina: number | null, chave: string) => {
    setAbrindo(chave);
    try {
      await abrirPdf(arquivo, pagina);
      anotarSaida("pdf", pagina ? "ficha_de_caderno" : "caderno");
    } catch {
      toast.error("Não consegui abrir esse PDF agora. Tente de novo em instantes.");
    } finally {
      setAbrindo(null);
    }
  };

  const q = habilidades[0] ?? [componentes[0], ano].filter(Boolean).join(" ");
  return (
    <section className={"fs" + (className ? " " + className : "")} aria-labelledby="fs-h">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <span className="fs-eyebrow">Complemento</span>
      <h2 id="fs-h">Atividades em folha (PDF)</h2>
      <p className="fs-sub">
        Fichas prontas dos Cadernos AgilizaProf de acordo com a sua busca. Cada botão abre só a
        ficha, pronta para imprimir.
      </p>
      <div className="fs-lista">
        {lista.slice(0, MOSTRAR).map((a) => (
          <div className="fs-item" key={a.chave}>
            <span className="fs-item-meta">
              {a.etapa === "infantil"
                ? (a.tema ?? "Educação Infantil")
                : `${a.componente} · ${a.ano}`}
              {a.habilidades.length ? ` · ${a.habilidades.join(", ")}` : ""}
            </span>
            <b className="fs-item-tit">{a.titulo}</b>
            <span className="fs-item-pdfs">
              {a.pdfs.map((p) => {
                const chave = `${p.arquivo}#${p.pagina}`;
                return (
                  <button
                    type="button"
                    key={chave}
                    disabled={abrindo === chave}
                    onClick={() => abrir(p.arquivo, p.pagina, chave)}
                  >
                    {abrindo === chave ? "Abrindo…" : NOME_TIPO[p.tipo]}
                  </button>
                );
              })}
            </span>
          </div>
        ))}
      </div>
      <Link className="fs-todas" to="/cadernos" search={{ q }}>
        {lista.length > MOSTRAR
          ? `Ver as ${lista.length} fichas nos Cadernos`
          : "Abrir os Cadernos"}
      </Link>
    </section>
  );
}

function FolhasTrancadas(props: PropsFolhas) {
  const { etapa, ano, className } = props;
  const componentes = (props.componentes ?? []).filter(Boolean);
  const habilidades = (props.habilidades ?? []).filter(Boolean);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAviso(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aviso]);

  // Só Educação Infantil e Fundamental 1 têm atividades em folha.
  if (!etapa) return null;

  // Com catálogo: só os tipos que têm folha de acordo com a busca.
  // Sem catálogo (cadernos trancados): os seis tipos, todos desfocados.
  const tipos = CATALOGO_FOLHAS.length
    ? TIPOS_FOLHA.filter((t) =>
        tiposDeAcordo({ etapa, ano, componentes, habilidades }).includes(t.id),
      )
    : TIPOS_FOLHA;
  if (tipos.length === 0) return null;

  const chips = [
    etapa === "infantil" ? "Educação Infantil" : "Fundamental 1",
    ano,
    ...componentes.slice(0, 3),
    ...habilidades.slice(0, 3),
  ].filter((c, i, a): c is string => !!c && a.indexOf(c) === i);

  return (
    <section className={"fs" + (className ? " " + className : "")} aria-labelledby="fs-h">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <span className="fs-eyebrow">Complemento</span>
      <h2 id="fs-h">Atividades em folha (PDF)</h2>
      <p className="fs-sub">
        Folhas prontas para imprimir, de acordo com a sua busca.
      </p>
      <ul className="fs-chips" aria-label="Sua busca">
        {chips.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>

      <ConvitePro oQue="As folhas prontas" local="folhas_sugeridas" />

      <div className="fs-grid">
        {tipos.map((t, i) => (
          <button
            type="button"
            className="fs-card"
            key={t.id}
            aria-label={`${t.nome}: só no plano PRO`}
            onClick={() => setAviso(t.nome)}
          >
            <span className="fs-th">
              <img src={PREVIAS[i % PREVIAS.length]} alt="" loading="lazy" />
              <span className="fs-selo">
                <Cadeado />Plano PRO
              </span>
            </span>
            <span className="fs-nome">{t.nome}</span>
            <span className="fs-res">{t.resumo}</span>
          </button>
        ))}
      </div>

      {aviso && (
        <div className="fs-bg" onClick={() => setAviso(null)}>
          <div
            className="fs-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fs-modal-h"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="fs-modal-h">{aviso}</h3>
            <p>A folha em PDF, pronta para ver e imprimir, abre com o plano PRO.</p>
            <ConvitePro oQue="As folhas prontas" local="folhas_sugeridas_previa" />
            <button type="button" className="fs-ok" autoFocus onClick={() => setAviso(null)}>
              Entendi
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
