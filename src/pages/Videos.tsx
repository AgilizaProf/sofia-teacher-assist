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
.vd-passo{margin:18px 0 10px;font-family:var(--pn-display);font-size:19px;letter-spacing:-.02em;}
.vd-opcoes{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;}
.vd-opcao{display:grid;gap:4px;text-align:left;background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:14px;padding:14px;cursor:pointer;font-family:inherit;color:var(--pn-ink);}
.vd-opcao:hover{border-color:var(--pn-ink);box-shadow:3px 3px 0 var(--pn-ink);}
.vd-opcao b{font-family:var(--pn-display);font-size:18px;letter-spacing:-.02em;}
.vd-opcao span{font-size:13px;color:var(--pn-muted);}
.vd-trilha{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:16px 0 4px;font-size:14px;}
.vd-trilha button{border:0;background:none;padding:0;font:inherit;font-weight:700;color:var(--pn-green);cursor:pointer;text-decoration:underline;}
.vd-trilha b{font-weight:700;}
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

// A ordem das seções dentro de uma disciplina: aulas no quadro primeiro.
const ORDEM_TIPOS: TipoVideo[] = ["aula", "documentario", "video"];
const NOME_SECAO: Record<TipoVideo, string> = {
  aula: "Aulas no quadro",
  documentario: "Documentários",
  video: "Vídeos",
};

function contar(n: number): string {
  return `${n} ${n === 1 ? "vídeo" : "vídeos"}`;
}

export function Videos() {
  const acesso = useAcessoPro();
  const busca0 = useSearch({ from: "/videos" });
  const [busca, setBusca] = useState(busca0.q ?? "");
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [falhou, setFalhou] = useState<string | null>(null);
  // Passo a passo: primeiro o ano, depois a disciplina, depois os vídeos.
  const [ano, setAno] = useState(busca0.ano ?? TODOS);
  const [disciplina, setDisciplina] = useState(busca0.disciplina ?? TODOS);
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

  // O vídeo de apresentação do app não é de um ano: fica fora do passo a passo
  // (a busca ainda acha).
  const deAula = useMemo(() => (videos ?? []).filter((v) => v.tipo !== "video"), [videos]);
  const anos = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of deAula) m.set(v.ano, (m.get(v.ano) ?? 0) + 1);
    return [...m.entries()];
  }, [deAula]);
  const disciplinas = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of deAula) if (v.ano === ano) m.set(v.disciplina, (m.get(v.disciplina) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  }, [deAula, ano]);

  const buscando = busca.trim().length > 0;
  const lista = useMemo(() => {
    if (buscando) return buscarVideos(videos ?? [], busca, 500);
    if (!ano || !disciplina) return [];
    return deAula.filter((v) => v.ano === ano && v.disciplina === disciplina);
  }, [videos, deAula, busca, buscando, ano, disciplina]);

  // Na disciplina escolhida: uma seção por tipo. Na busca: por ano e disciplina.
  const grupos = useMemo(() => {
    if (!buscando) {
      return ORDEM_TIPOS.map(
        (t) => [NOME_SECAO[t], lista.filter((v) => v.tipo === t)] as const,
      ).filter(([, vs]) => vs.length > 0);
    }
    const m = new Map<string, Video[]>();
    for (const v of lista) {
      const k = v.tipo === "video" ? "Apresentação" : `${v.ano} · ${v.disciplina}`;
      m.set(k, [...(m.get(k) ?? []), v]);
    }
    return [...m.entries()];
  }, [lista, buscando]);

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

  const cards = (vs: readonly Video[]) => (
    <div className="vd-grid">
      {vs.map((v) => (
        <button key={v.chave} type="button" className="vd-card" onClick={() => assistir(v)}>
          <span className={"vd-tag" + (trancado ? " lock" : "")}>
            <Svg>{trancado ? ICONS.lock : PLAY}</Svg>
            {trancado ? "Plano PRO" : NOME_TIPO_VIDEO[v.tipo]}
          </span>
          <b>{v.titulo}</b>
          <span className="d">
            {buscando ? `${v.ano} · ${v.disciplina}` : NOME_TIPO_VIDEO[v.tipo]}
          </span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="pn vd">
      <style dangerouslySetInnerHTML={{ __html: painelTokensCss + css }} />
      <PainelNav />
      <main className="vd-wrap">
        <span className="vd-eyebrow">Vídeos</span>
        <h1 className="vd-title">Documentários e aulas no quadro</h1>
        <p className="vd-sub">
          Escolha o ano e a disciplina. Os vídeos são curtos, para passar na sala ou indicar para a
          turma rever em casa.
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
            <div className="vd-filtros">
              <input
                type="search"
                className="vd-busca"
                aria-label="Buscar vídeo pelo assunto"
                placeholder="Ou busque pelo assunto (ex.: frações)"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>

            {buscando ? (
              <p className="vd-conta">
                {contar(lista.length)} para “{busca.trim()}”.{" "}
                <button type="button" className="vd-chip" onClick={() => setBusca("")}>
                  Limpar busca
                </button>
              </p>
            ) : (
              <nav className="vd-trilha" aria-label="Onde você está">
                {ano ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAno(TODOS);
                      setDisciplina(TODOS);
                    }}
                  >
                    Anos
                  </button>
                ) : (
                  <b>Escolha o ano</b>
                )}
                {ano && (
                  <>
                    <span aria-hidden>›</span>
                    {disciplina ? (
                      <button type="button" onClick={() => setDisciplina(TODOS)}>
                        {ano}
                      </button>
                    ) : (
                      <b>{ano}</b>
                    )}
                  </>
                )}
                {disciplina && (
                  <>
                    <span aria-hidden>›</span>
                    <b>{disciplina}</b>
                  </>
                )}
              </nav>
            )}

            {!buscando && !ano && (
              <>
                <h2 className="vd-passo">1. Qual ano?</h2>
                <div className="vd-opcoes">
                  {anos.map(([a, n]) => (
                    <button key={a} type="button" className="vd-opcao" onClick={() => setAno(a)}>
                      <b>{a}</b>
                      <span>{contar(n)}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {!buscando && ano && !disciplina && (
              <>
                <h2 className="vd-passo">2. Qual disciplina?</h2>
                <div className="vd-opcoes">
                  {disciplinas.map(([d, n]) => (
                    <button
                      key={d}
                      type="button"
                      className="vd-opcao"
                      onClick={() => setDisciplina(d)}
                    >
                      <b>{d}</b>
                      <span>{contar(n)}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {(buscando || (ano && disciplina)) &&
              (lista.length === 0 ? (
                <div className="vd-vazio">
                  {buscando
                    ? "Nenhum vídeo com esse assunto. Tente outra palavra."
                    : "Ainda não há vídeos para essa disciplina neste ano."}
                </div>
              ) : (
                grupos.map(([grupo, vs]) => (
                  <section key={grupo}>
                    <h2 className="vd-grupo">
                      {grupo} <span className="vd-conta">({contar(vs.length)})</span>
                    </h2>
                    {cards(vs)}
                  </section>
                ))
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
