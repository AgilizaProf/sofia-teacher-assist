import { createPortal } from "react-dom";
// Os 1000 cartões de leitura, por nível, para ver e imprimir.
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { anotarSaida } from "@/lib/admin/registroDeUso";
import { QTD_POR_NIVEL, cartaoPorId, cartoesDoNivel } from "@/lib/alfabetizacao/cartoes";
import { htmlCartoes, imprimirHtml } from "@/lib/alfabetizacao/imprimir";
import { normalizar } from "@/lib/alfabetizacao/analise";
import { NIVEIS_CARTAO, type Cartao } from "@/lib/alfabetizacao/tipos";
import { CartaoVisual } from "./comum";

const POR_PAGINA = 12;

export function CartoesLeitura() {
  const [nivel, setNivel] = useState<Cartao["nivel"]>(1);
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(0);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);

  const doNivel = useMemo(() => cartoesDoNivel(nivel), [nivel]);
  const filtrados = useMemo(() => {
    const q = normalizar(busca);
    if (!q) return doNivel;
    return doNivel.filter((c) =>
      normalizar(
        `${c.id} ${c.titulo} ${c.foco || ""} ${c.itens.join(" ")} ${c.texto || ""}`,
      ).includes(q),
    );
  }, [doNivel, busca]);
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const pg = Math.min(pagina, paginas - 1);
  const visiveis = filtrados.slice(pg * POR_PAGINA, (pg + 1) * POR_PAGINA);
  const info = NIVEIS_CARTAO.find((n) => n.n === nivel)!;

  // Cartão aberto em tela cheia, para a criança ler sem distrações.
  const [lendo, setLendo] = useState<string | null>(null);
  const posLendo = lendo ? filtrados.findIndex((c) => c.id === lendo) : -1;
  const cartaoLendo = lendo ? (filtrados[posLendo] ?? cartaoPorId(lendo) ?? null) : null;

  const alternar = (id: string) =>
    setEscolhidos((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));

  function imprimir(ids: string[]) {
    const cs = ids.map((i) => cartaoPorId(i)).filter((c): c is Cartao => !!c);
    if (!cs.length) return;
    if (imprimirHtml(htmlCartoes(cs))) anotarSaida("impressao", "cartoes_de_leitura");
    else toast.error("O navegador bloqueou a janela de impressão. Libere os pop-ups e tente de novo.");
  }

  return (
    <div>
      <style dangerouslySetInnerHTML={{ __html: cssCheia }} />
      <div className="af-card">
        <h2>1000 cartões de leitura, do mais fácil ao mais difícil</h2>
        <p className="dica">
          Escolha o nível, marque quantos cartões quiser, até de níveis diferentes, e imprima de uma
          vez. Para a criança ler direto na tela, toque no cartão: ele abre em tela cheia. Para imprimir, use "Marcar para imprimir". Dois cartões marcados saem na mesma folha. Os mesmos cartões são usados na avaliação
          da leitura.
        </p>
        <div className="af-chips" style={{ marginTop: 0 }}>
          {NIVEIS_CARTAO.map((n) => (
            <button
              key={n.n}
              type="button"
              aria-pressed={nivel === n.n}
              onClick={() => {
                setNivel(n.n);
                setPagina(0);
              }}
            >
              {n.n}. {n.nome} ({QTD_POR_NIVEL[n.n]})
            </button>
          ))}
        </div>
        <div className="af-linha" style={{ marginTop: 12 }}>
          <label className="af-campo">
            Procurar neste nível
            <input
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setPagina(0);
              }}
              placeholder="Ex.: lh, gato, chuva"
            />
          </label>
          <button
            type="button"
            className="af-mini"
            style={{ height: 44 }}
            onClick={() =>
              setEscolhidos((xs) => Array.from(new Set([...xs, ...visiveis.map((c) => c.id)])))
            }
          >
            Marcar os desta página
          </button>
        </div>
        <p className="dica" style={{ margin: "10px 0 0" }}>
          {info.para} {filtrados.length} cartões {busca ? "encontrados" : "neste nível"}.
        </p>
      </div>

      {visiveis.length === 0 ? (
        <div className="af-vazio">Nenhum cartão com esse termo neste nível.</div>
      ) : (
        <div className="af-grid">
          {visiveis.map((c) => {
            const on = escolhidos.includes(c.id);
            return (
              <div key={c.id} className="af-cel">
                <button
                  type="button"
                  className="af-item"
                  onClick={() => setLendo(c.id)}
                  aria-label={`Abrir o cartão ${c.id} em tela cheia`}
                  title="Toque para abrir em tela cheia"
                >
                  <span className="cab">
                    <span>
                      {c.id}
                      {c.foco ? ` · ${c.foco}` : ""}
                    </span>
                    <em>tela cheia</em>
                  </span>
                  <CartaoVisual c={c} pequeno />
                </button>
                <button
                  type="button"
                  className={"af-mini af-cheia-btn" + (on ? " on" : "")}
                  aria-pressed={on}
                  onClick={() => alternar(c.id)}
                >
                  {on ? "✓ Marcado para imprimir" : "Marcar para imprimir"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {paginas > 1 && (
        <div className="af-pag">
          <button
            type="button"
            className="af-mini"
            disabled={pg === 0}
            onClick={() => setPagina(pg - 1)}
          >
            Anterior
          </button>
          Página {pg + 1} de {paginas}
          <button
            type="button"
            className="af-mini"
            disabled={pg >= paginas - 1}
            onClick={() => setPagina(pg + 1)}
          >
            Próxima
          </button>
        </div>
      )}

      {cartaoLendo && (
        <LeituraTelaCheia
          c={cartaoLendo}
          anterior={posLendo > 0 ? () => setLendo(filtrados[posLendo - 1].id) : undefined}
          proximo={
            posLendo >= 0 && posLendo < filtrados.length - 1
              ? () => setLendo(filtrados[posLendo + 1].id)
              : undefined
          }
          fechar={() => setLendo(null)}
        />
      )}

      {escolhidos.length > 0 && (
        <div className="af-barra-fixa">
          {escolhidos.length} {escolhidos.length === 1 ? "cartão marcado" : "cartões marcados"}
          <span className="sp" />
          <button type="button" className="af-mini" onClick={() => setEscolhidos([])}>
            Limpar
          </button>
          <button type="button" className="af-mini" onClick={() => imprimir(escolhidos)}>
            {escolhidos.length === 1 ? "Imprimir" : `Imprimir os ${escolhidos.length}`}
          </button>
        </div>
      )}
    </div>
  );
}

const cssCheia = `
.af-cel{display:grid;gap:6px;align-content:start;}
.af-cheia-btn{justify-self:start;}
.af-cheia-btn.on{background:#0B7A55;color:#fff;border-color:#0B7A55;}
.af-cheia{position:fixed;inset:0;z-index:2147483000;background:#fff;color:#111;display:grid;grid-template-rows:auto 1fr auto;font-family:'DM Sans',-apple-system,sans-serif;}
.af-cheia-topo{display:flex;justify-content:flex-end;padding:10px 12px;}
.af-cheia-x{height:44px;padding:0 16px;border-radius:12px;border:2px solid #14161F;background:#fff;font:inherit;font-weight:700;font-size:15px;color:#14161F;cursor:pointer;}
.af-cheia-meio{display:flex;align-items:center;justify-content:center;padding:8px clamp(16px,5vw,72px);overflow:auto;}
.af-cheia-meio .af-cartao{border:0;width:100%;max-width:1100px;padding:0;background:transparent;}
.af-cheia-meio .af-cartao.sil{font-size:clamp(44px,9vw,120px);gap:clamp(20px,5vh,60px) 12px;}
.af-cheia-meio .af-cartao.pal{font-size:clamp(36px,7vw,92px);gap:clamp(20px,5vh,56px) 16px;}
.af-cheia-meio .af-cartao.fra p{font-size:clamp(28px,4.6vw,60px);line-height:1.4;margin-bottom:clamp(18px,4vh,40px);}
.af-cheia-meio .af-cartao.txt b{font-size:clamp(26px,3.6vw,46px);margin-bottom:18px;}
.af-cheia-meio .af-cartao.txt p{font-size:clamp(24px,3.2vw,42px);line-height:1.6;}
.af-cheia-pe{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px 14px;}
.af-cheia-pe button{height:48px;min-width:120px;padding:0 18px;border-radius:12px;border:2px solid #14161F;background:#fff;font:inherit;font-weight:700;font-size:16px;color:#14161F;cursor:pointer;}
.af-cheia-pe button:disabled{opacity:.35;cursor:default;}
`;

/** Um cartão ocupando a tela inteira: só o que a criança vai ler. */
function LeituraTelaCheia(props: {
  c: Cartao;
  anterior?: () => void;
  proximo?: () => void;
  fechar: () => void;
}) {
  const { c, anterior, proximo, fechar } = props;
  const caixa = useRef<HTMLDivElement | null>(null);

  // Pede a tela cheia do navegador (esconde abas e barra de endereço). Se o
  // aparelho não deixar, o cartão continua cobrindo a página inteira.
  useEffect(() => {
    const el = caixa.current;
    el?.requestFullscreen?.().catch(() => {});
    el?.focus();
    const aoSair = () => {
      if (!document.fullscreenElement) fecharRef.current();
    };
    document.addEventListener("fullscreenchange", aoSair);
    return () => {
      document.removeEventListener("fullscreenchange", aoSair);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);
  const fecharRef = useRef(fechar);
  fecharRef.current = fechar;

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="af-cheia"
      ref={caixa}
      role="dialog"
      aria-modal="true"
      aria-label={`Cartão de leitura ${c.id}`}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") fechar();
        if (e.key === "ArrowRight") proximo?.();
        if (e.key === "ArrowLeft") anterior?.();
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: cssCheia }} />
      <div className="af-cheia-topo">
        <button type="button" className="af-cheia-x" onClick={fechar}>
          Fechar
        </button>
      </div>
      <div className="af-cheia-meio">
        <CartaoVisual c={c} />
      </div>
      <div className="af-cheia-pe">
        <button type="button" onClick={anterior} disabled={!anterior}>
          Anterior
        </button>
        <button type="button" onClick={proximo} disabled={!proximo}>
          Próximo
        </button>
      </div>
    </div>,
    document.body,
  );
}
