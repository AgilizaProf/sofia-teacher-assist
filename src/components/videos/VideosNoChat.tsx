import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ConvitePro } from "@/components/plano/ConvitePro";
import { useAcessoPro } from "@/lib/plano/useAcessoPro";
import {
  linkDoVideo,
  NOME_TIPO_VIDEO,
  videosDaConversa,
  videosDoConteudo,
  type Video,
} from "@/lib/videos/catalogo";

// Vídeos dentro da conversa com a Sofia: os documentários e aulas no quadro
// que combinam com o pedido da professora. Quem tem o PRO assiste ali mesmo;
// quem não tem vê os títulos e os botões para assinar.

const css = `
.vnc{margin:-4px 0 0 40px;color:#14161F;font-family:'DM Sans',-apple-system,sans-serif;}
.vnc-p{display:block;margin:0;font-size:15px;line-height:1.45;font-weight:700;}
.vnc-lista{display:grid;margin-top:6px;}
.vnc-item{display:flex;gap:10px;align-items:center;width:100%;padding:10px 0;border:0;border-bottom:1px solid #D6DBE5;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;}
.vnc-item:last-child{border-bottom:0;}
.vnc-play{width:34px;height:34px;flex:none;border-radius:10px;border:2px solid #14161F;background:#CDEFE2;display:flex;align-items:center;justify-content:center;}
.vnc-play svg{width:14px;height:14px;}
.vnc-tit{display:grid;gap:2px;min-width:0;}
.vnc-tit b{font-size:15px;line-height:1.3;}
.vnc-tit span{font-size:12.5px;font-weight:700;color:#0B7A55;}
.vnc-barra{display:flex;flex-wrap:wrap;gap:12px;margin-top:8px;font-size:14px;font-weight:700;}
.vnc-barra a,.vnc-barra button{color:#0B7A55;background:none;border:0;padding:0;font:inherit;text-decoration:underline;cursor:pointer;}
.vnc-bg{position:fixed;inset:0;z-index:90;background:rgba(20,22,31,.6);display:flex;align-items:center;justify-content:center;padding:16px;}
.vnc-modal{width:100%;max-width:860px;max-height:92vh;overflow:auto;background:#fff;border:2px solid #14161F;border-radius:20px;box-shadow:6px 6px 0 #14161F;padding:18px;display:grid;gap:12px;}
.vnc-modal h2{margin:0;font-family:'Sora',serif;font-size:20px;}
.vnc-modal video{width:100%;max-height:62vh;border-radius:12px;background:#000;}
.vnc-fechar{justify-self:start;height:40px;padding:0 16px;border-radius:11px;border:2px solid #14161F;background:#fff;font:inherit;font-weight:700;cursor:pointer;}
.vnc.pagina{margin:0 0 18px;background:var(--pn-surface,#fff);border:1.5px solid #D6DBE5;border-radius:16px;padding:14px 16px;}
.vnc-abrir{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:0;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;}
.vnc-abrir .vnc-p{flex:1;min-width:0;}
.vnc-abrir-btn{flex:none;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:11px;border:2px solid #14161F;background:#CDEFE2;font-size:14px;font-weight:700;}
.vnc-abrir-btn svg{width:14px;height:14px;transition:transform .15s;}
.vnc-abrir[aria-expanded="true"] .vnc-abrir-btn svg{transform:rotate(180deg);}
@media (max-width:860px){.vnc{margin-left:0;}}
`;

export function VideosNoChat({
  pedido,
  videos,
  onFechar,
  ano,
  disciplina,
  naPagina = false,
}: {
  pedido: string;
  videos: Video[];
  onFechar?: () => void;
  /** Só vídeos deste ano / desta disciplina (Atividades prontas). */
  ano?: string;
  disciplina?: string;
  /** Em Atividades prontas: caixa própria, sem o recuo da conversa. */
  naPagina?: boolean;
}) {
  const acesso = useAcessoPro();
  // Na conversa: pelo assunto; se ela pediu vídeo e nenhum título combina,
  // os do ano e da disciplina do pedido.
  const naConversa = naPagina ? null : videosDaConversa(videos, pedido, 6);
  const achados = naConversa
    ? naConversa.videos
    : videosDoConteudo(videos, { texto: pedido, ano, disciplina, estrito: false }, 6);
  const [aberto, setAberto] = useState<{ video: Video; url: string | null } | null>(null);
  // Em Atividades prontas a caixa começa sempre recolhida: só o título e o
  // botão para mostrar os vídeos, para não empurrar as fichas para baixo.
  const [expandido, setExpandido] = useState(!naPagina);
  const trancado = acesso.ready && !acesso.aberto;

  useEffect(() => {
    if (!aberto) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAberto(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aberto]);

  const assistir = async (video: Video) => {
    setAberto({ video, url: null });
    if (!acesso.aberto) return;
    try {
      const url = await linkDoVideo(video.chave);
      setAberto((cur) => (cur?.video.chave === video.chave ? { video, url } : cur));
    } catch (e) {
      setAberto(null);
      toast.error((e as Error).message || "Não foi possível abrir o vídeo.");
    }
  };

  if (!achados.length) return null;

  const titulo = (
    <span className="vnc-p">
      {naConversa && !naConversa.peloAssunto
        ? achados.length === 1
          ? "Não achei um vídeo exatamente sobre isso. Este é do mesmo ano e disciplina"
          : "Não achei um vídeo exatamente sobre isso. Estes são do mesmo ano e disciplina"
        : achados.length === 1
          ? "1 vídeo do AgilizaProf sobre isso"
          : `${achados.length} vídeos do AgilizaProf sobre isso`}
      {trancado ? " (plano PRO)" : ""}:
    </span>
  );

  return (
    <section className={"vnc" + (naPagina ? " pagina" : "")} aria-label="Vídeos sobre o assunto">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {naPagina ? (
        <button
          type="button"
          className="vnc-abrir"
          aria-expanded={expandido}
          aria-controls="vnc-conteudo"
          onClick={() => setExpandido((v) => !v)}
        >
          {titulo}
          <span className="vnc-abrir-btn">
            {expandido ? "Esconder vídeos" : "Ver vídeos"}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </span>
        </button>
      ) : (
        titulo
      )}
      {expandido && (
        <div id="vnc-conteudo">
          <div className="vnc-lista">
            {achados.map((v) => (
              <button key={v.chave} type="button" className="vnc-item" onClick={() => assistir(v)}>
                <span className="vnc-play" aria-hidden>
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    {trancado ? (
                      <path d="M7 11V8a5 5 0 0 1 10 0v3h1v10H6V11zm2 0h6V8a3 3 0 0 0-6 0z" />
                    ) : (
                      <polygon points="7 4 20 12 7 20 7 4" />
                    )}
                  </svg>
                </span>
                <span className="vnc-tit">
                  <b>{v.titulo}</b>
                  <span>
                    {NOME_TIPO_VIDEO[v.tipo]} · {v.ano} · {v.disciplina}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="vnc-barra">
            <Link
              to="/videos"
              search={
                pedido.trim()
                  ? { q: pedido.slice(0, 80) }
                  : { ano: ano || undefined, disciplina: disciplina || undefined }
              }
            >
              Ver todos os vídeos
            </Link>
            {onFechar && (
              <button type="button" onClick={onFechar}>
                Fechar
              </button>
            )}
          </div>
        </div>
      )}
      {aberto && (
        <div className="vnc-bg" onClick={() => setAberto(null)}>
          <div
            className="vnc-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vnc-h"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="vnc-h">{aberto.video.titulo}</h2>
            {trancado ? (
              <ConvitePro oQue="Os vídeos" local="videos_chat" />
            ) : aberto.url ? (
              <video
                src={aberto.url}
                controls
                autoPlay
                playsInline
                controlsList="nodownload"
                preload="metadata"
              />
            ) : (
              <p>Abrindo o vídeo…</p>
            )}
            <button type="button" className="vnc-fechar" autoFocus onClick={() => setAberto(null)}>
              Fechar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
