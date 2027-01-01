import { useEffect, useMemo, useState } from "react";
import { ICONS } from "@/components/painel/PainelNav";
import { VideosNoChat } from "@/components/videos/VideosNoChat";
import { listarVideos, type Video } from "@/lib/videos/catalogo";
import { toast } from "sonner";
import { anotarSaida } from "@/lib/admin/registroDeUso";
import {
  abrirPdf,
  atividadesDoCatalogo,
  fichasDasAtividades,
  imprimirVariasFichas,
  buscarNoCatalogo,
  carregarCatalogo,
  NOME_TIPO,
  type Atividade,
  type Catalogo,
} from "@/lib/cadernos/catalogo";
import { anosDoCatalogo, opcoesDoAno, secaoDe, JOGOS } from "@/lib/cadernos/passos";

// Cadernos prontos, no mesmo jeito da tela de Vídeos: a professora escolhe o
// ano, depois a disciplina (ou o tema, na Educação Infantil), e vê os cartões
// das fichas, cada um com todos os PDFs onde ela aparece, já abrindo na página
// certa. Os jogos e passatempos (1º ao 5º ano) aparecem como uma opção a mais
// em cada ano. A busca pelo assunto ou pelo código da BNCC continua por cima.

const EXEMPLOS = ["Frações", "EF02LP06", "Ciclo da água", "Carnaval", "Sílabas"];
const PASSO = 30;

const css = `
.cb-form{display:flex;gap:10px;margin:16px 0 8px;}
.cb-form input{flex:1 1 auto;height:46px;border-radius:12px;border:2px solid var(--pn-ink);background:#fff;padding:0 14px;font:inherit;font-size:16px;color:var(--pn-ink);min-width:0;}
.cb-form input:focus{outline:3px solid var(--pn-sun);outline-offset:1px;}
.cb-ex{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0;}
.cb-ex button{height:32px;padding:0 12px;border-radius:999px;border:1.5px solid var(--pn-line);background:var(--pn-surface);font:inherit;font-size:13.5px;font-weight:700;color:var(--pn-muted);cursor:pointer;}
.cb-ex button:hover{border-color:var(--pn-ink);color:var(--pn-ink);}
.cb-trilha{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:16px 0 4px;font-size:14px;}
.cb-trilha button{border:0;background:none;padding:0;font:inherit;font-weight:700;color:var(--pn-green);cursor:pointer;text-decoration:underline;}
.cb-trilha b{font-weight:700;}
.cb-passo{margin:18px 0 10px;font-family:var(--pn-display);font-size:19px;letter-spacing:-.02em;}
.cb-opcoes{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;}
.cb-opcao{display:grid;gap:4px;align-content:start;text-align:left;background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:14px;padding:14px;cursor:pointer;font-family:inherit;color:var(--pn-ink);}
.cb-opcao:hover{border-color:var(--pn-ink);box-shadow:3px 3px 0 var(--pn-ink);}
.cb-opcao b{font-family:var(--pn-display);font-size:18px;letter-spacing:-.02em;line-height:1.15;}
.cb-opcao span{font-size:13px;color:var(--pn-muted);}
.cb-limpar{height:32px;padding:0 12px;border-radius:100px;border:1.5px solid var(--pn-line);background:#fff;font:inherit;font-size:13px;font-weight:700;color:var(--pn-muted);cursor:pointer;}
.cb-res{margin:18px 0 8px;font-size:14.5px;color:var(--pn-muted);}
.cb-res b{color:var(--pn-ink);}
.cb-h2{margin:22px 0 10px;font-family:var(--pn-display);font-size:18px;letter-spacing:-.02em;}
.cb-h2 small{font-family:inherit;font-size:13.5px;font-weight:600;color:var(--pn-muted);letter-spacing:0;}
.cb-lista{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start;}
.cb-at{background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:16px;padding:14px 16px;display:grid;gap:8px;}
.cb-meta{font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--pn-green);}
.cb-tit{margin:0;font-family:var(--pn-display);font-size:17px;line-height:1.25;letter-spacing:-.015em;}
.cb-habs{display:flex;flex-wrap:wrap;gap:6px;}
.cb-hab{font-size:12.5px;font-weight:700;padding:3px 9px;border-radius:999px;background:var(--pn-cream);border:1.5px solid var(--pn-ink);cursor:help;}
.cb-desc{margin:0;font-size:14px;line-height:1.45;color:var(--pn-muted);}
.cb-pdfs{display:flex;flex-wrap:wrap;gap:6px;}
.cb-pdf{height:36px;padding:0 12px;border-radius:10px;border:1.5px solid var(--pn-ink);background:#fff;font:inherit;font-size:13.5px;font-weight:700;color:var(--pn-ink);cursor:pointer;display:inline-flex;align-items:center;gap:6px;}
.cb-pdf small{font-weight:600;color:var(--pn-muted);font-size:12px;}
.cb-pdf:hover{background:var(--pn-mint,#CDEFE2);}
.cb-pdf.prim{background:var(--pn-green);color:#fff;}
.cb-pdf.prim small{color:#e6fff4;}
.cb-pdf.tudo{background:var(--pn-ink);color:#fff;}
.cb-pdf.lock{border-color:var(--pn-line);color:var(--pn-muted);}
.cb-pdf.lock svg{width:13px;height:13px;}
.cb-pdf.lock:hover{border-color:var(--pn-ink);color:var(--pn-ink);background:#fff;}
.cb-pdf[disabled]{opacity:.6;cursor:wait;}
.cb-mais{margin-top:12px;height:42px;padding:0 18px;border-radius:12px;border:2px solid var(--pn-ink);background:#fff;font:inherit;font-weight:700;cursor:pointer;}
.cb-vazio{margin-top:18px;padding:18px;border-radius:16px;border:1.5px dashed var(--pn-line);color:var(--pn-muted);font-size:15px;line-height:1.5;}
@media (max-width:860px){
  .cb-lista{grid-template-columns:minmax(0,1fr);}
}
`;

function qInicial(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("q") ?? "";
}

function contar(n: number): string {
  return `${n} ${n === 1 ? "atividade" : "atividades"}`;
}

/**
 * trancado: quem não tem o PRO vê os anos, as disciplinas, os temas e os
 * títulos das fichas, mas cada ficha vem com cadeado e, ao tocar, chama
 * onTrancado (a tela mostra o aviso do plano PRO). Nenhum PDF é aberto.
 */
export function CadernosBusca({
  trancado = false,
  onTrancado,
}: { trancado?: boolean; onTrancado?: () => void } = {}) {
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [erro, setErro] = useState(false);
  const [q, setQ] = useState(qInicial);
  // Passo a passo: primeiro o ano, depois a disciplina, depois as fichas.
  const [ano, setAno] = useState("");
  const [opcao, setOpcao] = useState("");
  const [limite, setLimite] = useState(PASSO);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  // Vídeos do mesmo conteúdo, mostrados acima das fichas.
  const [videos, setVideos] = useState<Video[]>([]);
  useEffect(() => {
    if (trancado) return;
    let vivo = true;
    listarVideos()
      .then((v) => vivo && setVideos(v))
      .catch(() => {
        /* sem vídeos: a caixa não aparece */
      });
    return () => {
      vivo = false;
    };
  }, [trancado]);

  useEffect(() => {
    let vivo = true;
    carregarCatalogo()
      .then((c) => vivo && setCat(c))
      .catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => setLimite(PASSO), [q, ano, opcao]);

  const todas = useMemo(() => (cat ? atividadesDoCatalogo(cat) : []), [cat]);
  const anos = useMemo(() => anosDoCatalogo(todas), [todas]);
  const opcoes = useMemo(() => (ano ? opcoesDoAno(todas, ano) : []), [todas, ano]);
  const escolhida = opcoes.find((o) => o.nome === opcao) ?? null;

  const buscando = q.trim().length > 0;
  const lista = useMemo<Atividade[] | null>(() => {
    if (!cat) return null;
    if (buscando) return buscarNoCatalogo(cat, q, {}).atividades;
    if (!escolhida) return null;
    return todas
      .filter(escolhida.filtro)
      .sort((x, y) => secaoDe(x).localeCompare(secaoDe(y), "pt-BR") || x.n - y.n);
  }, [cat, q, buscando, escolhida, todas]);

  // Cartões já mostrados, separados por seção (tema ou caderno de jogos).
  const grupos = useMemo(() => {
    if (!lista) return [];
    const chave = (a: Atividade) => (buscando ? "" : secaoDe(a));
    const total = new Map<string, number>();
    for (const a of lista) total.set(chave(a), (total.get(chave(a)) ?? 0) + 1);
    const out: { secao: string; total: number; itens: Atividade[] }[] = [];
    for (const a of lista.slice(0, limite)) {
      const k = chave(a);
      const ult = out[out.length - 1];
      if (ult && ult.secao === k) ult.itens.push(a);
      else out.push({ secao: k, total: total.get(k) ?? 0, itens: [a] });
    }
    return out;
  }, [lista, limite, buscando]);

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

  // Vídeos: do assunto buscado, ou do mesmo ano e disciplina escolhidos.
  const fund1 = ano && ano !== "Educação Infantil" && opcao !== JOGOS;
  const videosAno = fund1 ? ano : undefined;
  const videosDisc = fund1 && opcao !== "Temas do ano" ? opcao : undefined;

  return (
    <section aria-label="Cadernos por ano e disciplina">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <form className="cb-form" role="search" onSubmit={(e) => e.preventDefault()}>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ou busque pelo assunto (ex.: frações)"
          aria-label="Buscar pelo assunto ou código da BNCC"
          enterKeyHint="search"
        />
      </form>

      {!buscando && !ano && (
        <div className="cb-ex" aria-label="Exemplos de busca">
          {EXEMPLOS.map((e) => (
            <button type="button" key={e} onClick={() => setQ(e)}>
              {e}
            </button>
          ))}
        </div>
      )}

      {erro && (
        <div className="cb-vazio">Não consegui carregar os cadernos. Atualize a página.</div>
      )}
      {!cat && !erro && <p className="cb-res">Carregando os cadernos…</p>}

      {cat && buscando && (
        <p className="cb-res" aria-live="polite">
          <b>{lista?.length ?? 0}</b> {lista?.length === 1 ? "atividade" : "atividades"} para “
          {q.trim()}”.{" "}
          <button type="button" className="cb-limpar" onClick={() => setQ("")}>
            Limpar busca
          </button>
        </p>
      )}

      {cat && !buscando && (
        <nav className="cb-trilha" aria-label="Onde você está">
          {ano ? (
            <button
              type="button"
              onClick={() => {
                setAno("");
                setOpcao("");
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
              {opcao ? (
                <button type="button" onClick={() => setOpcao("")}>
                  {ano}
                </button>
              ) : (
                <b>{ano}</b>
              )}
            </>
          )}
          {opcao && (
            <>
              <span aria-hidden>›</span>
              <b>{opcao}</b>
            </>
          )}
        </nav>
      )}

      {cat && !buscando && !ano && (
        <>
          <h2 className="cb-passo">1. Qual ano?</h2>
          <div className="cb-opcoes">
            {anos.map(([a, n]) => (
              <button key={a} type="button" className="cb-opcao" onClick={() => setAno(a)}>
                <b>{a}</b>
                <span>{contar(n)}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {cat && !buscando && ano && !opcao && (
        <>
          <h2 className="cb-passo">
            2. {ano === "Educação Infantil" ? "Qual tema?" : "Qual disciplina?"}
          </h2>
          <div className="cb-opcoes">
            {opcoes.map((o) => (
              <button
                key={o.nome}
                type="button"
                className="cb-opcao"
                onClick={() => setOpcao(o.nome)}
              >
                <b>{o.nome}</b>
                <span>
                  {contar(o.n)}
                  {o.desc ? ` · ${o.desc}` : ""}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {(buscando || (videosAno && videosDisc)) && videos.length > 0 && (
        <VideosNoChat
          key={`${q}|${ano}|${opcao}`}
          pedido={buscando ? q : (videosDisc ?? "")}
          videos={videos}
          ano={buscando ? undefined : videosAno}
          disciplina={buscando ? undefined : videosDisc}
          naPagina
        />
      )}

      {lista && lista.length === 0 && (
        <div className="cb-vazio">
          {buscando ? (
            <>
              Nada encontrado para <b>{q.trim()}</b>. Tente outra palavra ou só o código da BNCC
              (ex.: EF03MA09).
            </>
          ) : (
            "Ainda não há fichas para essa escolha."
          )}
        </div>
      )}

      {lista && lista.length > 0 && cat && (
        <>
          {grupos.map((g, i) => (
            <section key={`${g.secao}#${i}`}>
              <h2 className="cb-h2">
                {g.secao || (buscando ? "Atividades" : "Fichas")} <small>({contar(g.total)})</small>
              </h2>
              <div className="cb-lista">
                {g.itens.map((a) => (
                  <CartaoAtividade
                    trancado={trancado}
                    onTrancado={onTrancado}
                    key={a.chave}
                    a={a}
                    cat={cat}
                    abrindo={abrindo}
                    onAbrir={abrir}
                  />
                ))}
              </div>
            </section>
          ))}
          {lista.length > limite && (
            <button type="button" className="cb-mais" onClick={() => setLimite((l) => l + PASSO)}>
              Mostrar mais {Math.min(PASSO, lista.length - limite)}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function CartaoAtividade(props: {
  trancado?: boolean;
  onTrancado?: () => void;
  a: Atividade;
  cat: Catalogo;
  abrindo: string | null;
  onAbrir: (arquivo: string, pagina: number | null, chave: string) => void;
}) {
  const { a, cat, abrindo, onAbrir } = props;
  const local =
    a.jogo && a.codigo
      ? `${a.caderno} · Atividades ${a.codigo}${a.tema ? ` · ${a.tema}` : ""}`
      : a.jogo
        ? `${a.caderno ?? "Caderno de Jogos"} · Jogo ${String(a.n).padStart(2, "0")}`
        : a.etapa === "infantil"
          ? `Educação Infantil${a.tema ? ` · ${a.tema}` : ""}`
          : `${a.componente} · ${a.ano} · Ficha ${String(a.n).padStart(2, "0")}${a.tema ? ` · ${a.tema}` : ""}`;
  const desc = a.habilidades[0] ? cat.bncc[a.habilidades[0]] : "";
  const juntaveis = fichasDasAtividades([a]);
  const [juntando, setJuntando] = useState(false);
  const [progresso, setProgresso] = useState("");
  const imprimirTudo = async () => {
    setJuntando(true);
    setProgresso(`Preparando 0 de ${juntaveis.length}…`);
    try {
      await imprimirVariasFichas(juntaveis, (n, total) =>
        setProgresso(`Preparando ${n} de ${total}…`),
      );
      anotarSaida("pdf", "ficha_de_caderno");
      toast.success("As fichas abriram juntas numa aba nova. Use o botão de imprimir do PDF.");
    } catch {
      toast.error("Não consegui juntar as fichas agora. Tente de novo em instantes.");
    } finally {
      setJuntando(false);
      setProgresso("");
    }
  };
  return (
    <article className="cb-at">
      <span className="cb-meta">{local}</span>
      <h3 className="cb-tit">{a.titulo}</h3>
      {a.habilidades.length > 0 && (
        <div className="cb-habs">
          {a.habilidades.map((h) => (
            <span className="cb-hab" key={h} title={cat.bncc[h] ?? ""}>
              {h}
            </span>
          ))}
        </div>
      )}
      {desc && <p className="cb-desc">{desc}</p>}
      {props.trancado ? (
        <div className="cb-pdfs">
          {a.pdfs.map((p) => (
            <button
              type="button"
              key={`${p.arquivo}#${p.pagina}`}
              className="cb-pdf lock"
              onClick={props.onTrancado}
              aria-label={`${NOME_TIPO[p.tipo]}: só no plano PRO`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                {ICONS.lock}
              </svg>
              {NOME_TIPO[p.tipo]}
            </button>
          ))}
        </div>
      ) : (
        <div className="cb-pdfs">
          {juntaveis.length > 1 && (
            <button
              type="button"
              className="cb-pdf tudo"
              disabled={juntando || abrindo !== null}
              onClick={imprimirTudo}
              title="Junta todos os cadernos deste tópico em um PDF só"
            >
              {juntando ? progresso || "Preparando…" : "Imprimir tudo junto"}
            </button>
          )}
          {a.pdfs.map((p, i) => {
            const chave = `${p.arquivo}#${p.pagina}`;
            return (
              <button
                type="button"
                key={chave}
                className={"cb-pdf" + (i === 0 ? " prim" : "")}
                disabled={abrindo === chave || juntando}
                onClick={() => onAbrir(p.arquivo, p.pagina, chave)}
                aria-label={`Abrir a ficha: ${NOME_TIPO[p.tipo]}`}
              >
                {abrindo === chave ? "Abrindo…" : NOME_TIPO[p.tipo]}
                {p.paginas > 1 && abrindo !== chave ? <small>{p.paginas} páginas</small> : null}
              </button>
            );
          })}
        </div>
      )}
    </article>
  );
}
