import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { PainelNav, painelTokensCss, ICONS } from "@/components/painel/PainelNav";
import { ConvitePro } from "@/components/plano/ConvitePro";
import { useAcessoPro } from "@/lib/plano/useAcessoPro";
import { useSearch } from "@tanstack/react-router";
import {
  buscarVideos,
  linkDoVideo,
  listarVideos,
  NOME_TIPO_VIDEO,
  type TipoVideo,
  type Video,
} from "@/lib/videos/catalogo";

// Vídeos: documentários e aulas no quadro, por ano e disciplina. Conteúdo do
// plano PRO. Quem não tem o PRO pago (inclusive no período grátis) vê a lista
// com cadeado e os botões para assinar. Os arquivos ficam no Cloudflare R2 e
// abrem por um link de 1 hora (função abrir-video).

const css = `
.vd{min-height:100dvh;padding-bottom:40px;}
.vd-wrap{max-width:1100px;margin:0 auto;padding:22px 24px 0;}
.vd-eyebrow{font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--pn-green);}
.vd-title{margin:6px 0 4px;font-family:var(--pn-display);font-weight:800;font-size:32px;letter-spacing:-.045em;line-height:1.05;}
.vd-sub{margin:0;color:var(--pn-muted);font-size:15px;line-height:1.5;max-width:62ch;}
.vd-filtros{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 12px;align-items:center;}
.vd-filtros select{height:40px;border-radius:10px;border:1.5px solid var(--pn-line);background:#fff;padding:0 10px;font-family:inherit;font-size:14.5px;font-weight:600;color:var(--pn-ink);}
.vd-busca{height:40px;min-width:220px;flex:1 1 220px;border-radius:10px;border:1.5px solid var(--pn-line);background:#fff;padding:0 12px;font-family:inherit;font-size:14.5px;}
.vd-chip{height:36px;padding:0 12px;border-radius:100px;border:1.5px solid var(--pn-line);background:#fff;font-family:inherit;font-size:13.5px;font-weight:700;color:var(--pn-muted);cursor:pointer;}
.vd-chip[aria-pressed=true]{background:var(--pn-ink);border-color:var(--pn-ink);color:#fff;}
.vd-conta{font-size:13.5px;color:var(--pn-muted);margin:0 0 10px;}
.vd-grupo{margin:18px 0 8px;font-family:var(--pn-display);font-size:18px;letter-spacing:-.02em;}
.vd-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}
.vd-card{display:grid;gap:6px;text-align:left;background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:14px;padding:12px;cursor:pointer;font-family:inherit;color:var(--pn-ink);}
.vd-card:hover{border-color:var(--pn-ink);}
.vd-tag{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:var(--pn-green);}
.vd-tag svg{width:13px;height:13px;}
.vd-tag.lock{color:var(--pn-muted);}
.vd-card b{font-size:15px;line-height:1.35;}
.vd-card span.d{font-size:13px;color:var(--pn-muted);}
.vd-vazio{margin-top:18px;background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:18px;padding:18px;font-size:15px;line-height:1.5;}
.vd-bg{position:fixed;inset:0;z-index:80;background:rgba(20,22,31,.6);display:flex;align-items:center;justify-content:center;padding:16px;}
.vd-modal{width:100%;max-width:860px;max-height:92vh;overflow:auto;background:var(--pn-surface);border:2px solid var(--pn-ink);border-radius:20px;box-shadow:6px 6px 0 var(--pn-ink);padding:18px;display:grid;gap:12px;}
.vd-modal h2{margin:0;font-family:var(--pn-display);font-size:20px;letter-spacing:-.03em;}
.vd-modal video{width:100%;max-height:62vh;border-radius:12px;background:#000;}
@media (max-width:860px){
  .vd{padding-bottom:110px;}
  .vd-wrap{padding:16px max(16px,env(safe-area-inset-right,0px)) 0 max(16px,env(safe-area-inset-left,0px));}
  .vd-title{font-size:27px;}
  .vd-grid{grid-template-columns:minmax(0,1fr);}
}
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

const PLAY = <polygon points="7 4 20 12 7 20 7 4" />;
const TODOS = "";

export function Videos() {
  const acesso = useAcessoPro();
  const { q } = useSearch({ from: "/videos" });
  const [busca, setBusca] = useState(q ?? "");
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [falhou, setFalhou] = useState<string | null>(null);
  const [ano, setAno] = useState(TODOS);
  const [disciplina, setDisciplina] = useState(TODOS);
  const [tipo, setTipo] = useState<TipoVideo | typeof TODOS>(TODOS);
  const [aberto, setAberto] = useState<{ video: Video; url: string | null } | null>(null);

  useEffect(() => {
    let vivo = true;
    listarVideos()
      .then((v) => vivo && setVideos(v))
      .catch(
        (e: Error) => vivo && setFalhou(e.message || "Não consegui carregar os vídeos agora."),
      );
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    if (!aberto) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAberto(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aberto]);

  const anos = useMemo(() => [...new Set((videos ?? []).map((v) => v.ano))], [videos]);
  const disciplinas = useMemo(
    () =>
      [
        ...new Set((videos ?? []).filter((v) => !ano || v.ano === ano).map((v) => v.disciplina)),
      ].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [videos, ano],
  );
  const tipos = useMemo(() => [...new Set((videos ?? []).map((v) => v.tipo))], [videos]);
  const lista = useMemo(
    () =>
      (busca.trim() ? buscarVideos(videos ?? [], busca, 500) : (videos ?? [])).filter(
        (v) =>
          (!ano || v.ano === ano) &&
          (!disciplina || v.disciplina === disciplina) &&
          (!tipo || v.tipo === tipo),
      ),
    [videos, ano, disciplina, tipo, busca],
  );
  const grupos = useMemo(() => {
    const m = new Map<string, Video[]>();
    for (const v of lista) {
      const k = `${v.ano} · ${v.disciplina}`;
      m.set(k, [...(m.get(k) ?? []), v]);
    }
    return [...m.entries()];
  }, [lista]);

  const assistir = async (video: Video) => {
    if (!acesso.aberto) {
      setAberto({ video, url: null });
      return;
    }
    setAberto({ video, url: null });
    try {
      const url = await linkDoVideo(video.chave);
      setAberto((cur) => (cur?.video.chave === video.chave ? { video, url } : cur));
    } catch (e) {
      setAberto(null);
      toast.error((e as Error).message || "Não foi possível abrir o vídeo.");
    }
  };

  const trancado = acesso.ready && !acesso.aberto;

  return (
    <div className="pn vd">
      <style dangerouslySetInnerHTML={{ __html: painelTokensCss + css }} />
      <PainelNav />
      <main className="vd-wrap">
        <span className="vd-eyebrow">Vídeos</span>
        <h1 className="vd-title">Documentários e aulas no quadro</h1>
        <p className="vd-sub">
          Vídeos curtos por ano e disciplina, para passar na sala ou indicar para a turma rever em
          casa.
        </p>

        {trancado && <ConvitePro oQue="Os vídeos" local="videos" />}

        {falhou ? (
          <div className="vd-vazio">{falhou}</div>
        ) : !videos ? (
          <p className="vd-conta" style={{ marginTop: 16 }}>
            Carregando os vídeos…
          </p>
        ) : videos.length === 0 ? (
          <div className="vd-vazio">Os vídeos estão sendo enviados. Volte em breve.</div>
        ) : (
          <>
            <div className="vd-filtros" role="group" aria-label="Filtrar vídeos">
              <input
                type="search"
                className="vd-busca"
                aria-label="Buscar vídeo pelo assunto"
                placeholder="Buscar pelo assunto"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
              <select
                aria-label="Ano"
                value={ano}
                onChange={(e) => {
                  setAno(e.target.value);
                  setDisciplina(TODOS);
                }}
              >
                <option value={TODOS}>Todos os anos</option>
                {anos.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <select
                aria-label="Disciplina"
                value={disciplina}
                onChange={(e) => setDisciplina(e.target.value)}
              >
                <option value={TODOS}>Todas as disciplinas</option>
                {disciplinas.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              {tipos.length > 1 && (
                <>
                  <button
                    type="button"
                    className="vd-chip"
                    aria-pressed={tipo === TODOS}
                    onClick={() => setTipo(TODOS)}
                  >
                    Todos
                  </button>
                  {tipos.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className="vd-chip"
                      aria-pressed={tipo === t}
                      onClick={() => setTipo(t)}
                    >
                      {NOME_TIPO_VIDEO[t]}
                    </button>
                  ))}
                </>
              )}
            </div>
            <p className="vd-conta">
              {lista.length} {lista.length === 1 ? "vídeo" : "vídeos"}
            </p>
            {grupos.map(([grupo, vs]) => (
              <section key={grupo}>
                <h2 className="vd-grupo">{grupo}</h2>
                <div className="vd-grid">
                  {vs.map((v) => (
                    <button
                      key={v.chave}
                      type="button"
                      className="vd-card"
                      onClick={() => assistir(v)}
                    >
                      <span className={"vd-tag" + (trancado ? " lock" : "")}>
                        <Svg>{trancado ? ICONS.lock : PLAY}</Svg>
                        {trancado ? "Plano PRO" : NOME_TIPO_VIDEO[v.tipo]}
                      </span>
                      <b>{v.titulo}</b>
                      <span className="d">
                        {trancado ? NOME_TIPO_VIDEO[v.tipo] : `${v.ano} · ${v.disciplina}`}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </main>

      {aberto && (
        <div className="vd-bg" onClick={() => setAberto(null)}>
          <div
            className="vd-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vd-modal-h"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="vd-modal-h">{aberto.video.titulo}</h2>
            {trancado ? (
              <ConvitePro oQue="Os vídeos" local="videos_previa" />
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
              <p className="vd-conta">Abrindo o vídeo…</p>
            )}
            <div>
              <button type="button" className="pn-btn" autoFocus onClick={() => setAberto(null)}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
