import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  abrirPdf,
  carregarCatalogo,
  fichasDasAtividades,
  imprimirVariasFichas,
  NOME_TIPO,
  sugestoesDaConversa,
  type Atividade,
} from "@/lib/cadernos/catalogo";

// Atividades prontas dentro da conversa com a Sofia: as fichas dos Cadernos
// que combinam com o pedido da professora. Ela marca as que quer (ou todas) e
// manda imprimir tudo junto: conceito, atividade, fixação, adaptado, caderno
// do professor e, quando houver, aprofundamento. As parecidas aparecem
// separadas e sinalizadas.

const css = `
.apc{margin:-4px 0 0 40px;padding:14px;background:#fff;border:2px solid #14161F;border-radius:16px;box-shadow:3px 3px 0 #14161F;color:#14161F;font-family:'DM Sans',-apple-system,sans-serif;}
.apc-p{margin:0;font-size:15px;line-height:1.45;font-weight:700;}
.apc-barra{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px;}
.apc-btn{min-height:42px;padding:8px 14px;border-radius:999px;border:2px solid #14161F;background:#fff;font:inherit;font-size:14px;font-weight:700;color:#14161F;cursor:pointer;}
.apc-btn.sim{background:#0B7A55;color:#fff;}
.apc-btn:disabled{opacity:.55;cursor:default;}
.apc-btn:not(:disabled):hover{transform:translate(-1px,-1px);box-shadow:2px 2px 0 #14161F;}
.apc-sec{margin:14px 0 0;font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#596074;}
.apc-lista{display:grid;gap:8px;margin-top:8px;}
.apc-item{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;padding:10px 12px;border:1.5px solid #D6DBE5;border-radius:12px;}
.apc-item.on{border-color:#0B7A55;background:#F2FBF7;}
.apc-item input{width:22px;height:22px;margin:2px 0 0;accent-color:#0B7A55;cursor:pointer;}
.apc-corpo{display:grid;gap:4px;min-width:0;}
.apc-meta{font-size:12.5px;font-weight:700;color:#0B7A55;}
.apc-selo{display:inline-block;margin-right:6px;padding:1px 8px;border-radius:999px;background:#FFE2A8;border:1.5px solid #14161F;color:#14161F;font-size:11.5px;font-weight:700;}
.apc-tit{font-size:15px;line-height:1.3;cursor:pointer;}
.apc-pdfs{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;}
.apc-pdfs button{min-height:36px;padding:0 12px;border-radius:9px;border:1.5px solid #14161F;background:#fff;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;color:#14161F;}
.apc-pdfs button:hover{background:#CDEFE2;}
.apc-pdfs button.tudo{background:#14161F;color:#fff;}
.apc-pdfs button:disabled{opacity:.55;cursor:default;}
.apc-dica{margin:10px 0 0;font-size:13.5px;line-height:1.45;color:#596074;}
.apc-todas{display:inline-block;margin-top:8px;font-weight:700;color:#0B7A55;font-size:14.5px;}
@media (max-width:640px){.apc{margin-left:0;}}
`;

type Props = {
  /** O que a professora escreveu para a Sofia. */
  pedido: string;
  /** Quando existe, mostra o botão para voltar e a Sofia criar a atividade do zero. */
  onCriarDoZero?: () => void;
  onFechar?: () => void;
};

export function AtividadesProntasChat({ pedido, onCriarDoZero, onFechar }: Props) {
  const [prontas, setProntas] = useState<Atividade[]>([]);
  const [parecidas, setParecidas] = useState<Atividade[]>([]);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [progresso, setProgresso] = useState("");

  useEffect(() => {
    let vivo = true;
    carregarCatalogo()
      .then((cat) => {
        if (!vivo) return;
        const r = sugestoesDaConversa(cat, pedido);
        setProntas(r.prontas);
        setParecidas(r.parecidas);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [pedido]);

  const todas = [...prontas, ...parecidas];
  if (todas.length === 0) return null;
  const ocupado = abrindo !== null;
  const todasMarcadas = marcadas.length === todas.length;

  const alternar = (chave: string) =>
    setMarcadas((xs) => (xs.includes(chave) ? xs.filter((x) => x !== chave) : [...xs, chave]));

  const abrirUma = async (arquivo: string, pagina: number | null, chave: string) => {
    setAbrindo(chave);
    try {
      await abrirPdf(arquivo, pagina);
    } catch {
      toast.error("Não consegui abrir essa ficha agora. Tente de novo em instantes.");
    } finally {
      setAbrindo(null);
    }
  };

  const imprimir = async (lista: Atividade[], chave: string) => {
    const fichas = fichasDasAtividades(lista);
    if (!fichas.length) return;
    setAbrindo(chave);
    setProgresso(`Preparando 0 de ${fichas.length}…`);
    try {
      await imprimirVariasFichas(fichas, (n, total) => setProgresso(`Preparando ${n} de ${total}…`));
    } catch {
      toast.error("Não consegui juntar as fichas agora. Tente de novo em instantes.");
    } finally {
      setAbrindo(null);
      setProgresso("");
    }
  };

  const linha = (a: Atividade, parecida: boolean) => {
    const on = marcadas.includes(a.chave);
    const chaveTudo = `tudo:${a.chave}`;
    return (
      <div className={"apc-item" + (on ? " on" : "")} key={a.chave}>
        <input
          type="checkbox"
          id={`apc-${a.chave}`}
          checked={on}
          onChange={() => alternar(a.chave)}
          aria-label={`Marcar ${a.titulo}`}
        />
        <div className="apc-corpo">
          <span className="apc-meta">
            {parecida && <span className="apc-selo">Parecida</span>}
            {a.etapa === "infantil" ? (a.tema ?? "Educação Infantil") : `${a.componente} · ${a.ano}`}
            {a.habilidades.length ? ` · ${a.habilidades.join(", ")}` : ""}
          </span>
          <label className="apc-tit" htmlFor={`apc-${a.chave}`}>
            <b>{a.titulo}</b>
          </label>
          <span className="apc-pdfs">
            <button
              type="button"
              className="tudo"
              disabled={ocupado}
              onClick={() => imprimir([a], chaveTudo)}
              title="Junta todos os cadernos desta atividade em um PDF só"
            >
              {abrindo === chaveTudo ? progresso || "Preparando…" : "Imprimir tudo"}
            </button>
            {a.pdfs.map((p) => {
              const chave = `${p.arquivo}#${p.pagina}`;
              return (
                <button
                  type="button"
                  key={chave}
                  disabled={ocupado}
                  onClick={() => abrirUma(p.arquivo, p.pagina, chave)}
                  aria-label={`Abrir só: ${NOME_TIPO[p.tipo]}, ${a.titulo}`}
                >
                  {abrindo === chave ? "Abrindo…" : NOME_TIPO[p.tipo]}
                </button>
              );
            })}
          </span>
        </div>
      </div>
    );
  };

  const escolhidas = todas.filter((a) => marcadas.includes(a.chave));

  return (
    <div className="apc" role="group" aria-label="Atividades prontas para imprimir">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <p className="apc-p">
        {prontas.length === 1
          ? "Achei 1 atividade pronta nos Cadernos."
          : `Achei ${prontas.length} atividades prontas nos Cadernos.`}{" "}
        Marque as que quiser e imprima tudo de uma vez.
      </p>
      <div className="apc-barra">
        <button
          type="button"
          className="apc-btn"
          disabled={ocupado}
          onClick={() => setMarcadas(todasMarcadas ? [] : todas.map((a) => a.chave))}
        >
          {todasMarcadas ? "Desmarcar todas" : "Selecionar todas"}
        </button>
        <button
          type="button"
          className="apc-btn sim"
          disabled={ocupado || escolhidas.length === 0}
          onClick={() => imprimir(escolhidas, "selecionadas")}
        >
          {abrindo === "selecionadas"
            ? progresso || "Preparando…"
            : escolhidas.length
              ? `Imprimir as ${escolhidas.length} marcadas`
              : "Imprimir as marcadas"}
        </button>
      </div>

      <div className="apc-lista">{prontas.map((a) => linha(a, false))}</div>

      {parecidas.length > 0 && (
        <>
          <p className="apc-sec">Atividades parecidas</p>
          <div className="apc-lista">{parecidas.map((a) => linha(a, true))}</div>
        </>
      )}

      <p className="apc-dica">
        "Imprimir tudo" junta em um PDF só os cadernos da atividade: atividades, conceitos, fixação,
        adaptado (PCD), caderno do professor e, quando houver, aprofundamento. Os outros botões abrem
        um caderno por vez.
      </p>
      <div className="apc-barra">
        {onCriarDoZero && (
          <button type="button" className="apc-btn" disabled={ocupado} onClick={onCriarDoZero}>
            Voltar e pedir para a Sofia criar do zero
          </button>
        )}
        {onFechar && (
          <button type="button" className="apc-btn" disabled={ocupado} onClick={onFechar}>
            Fechar
          </button>
        )}
        <Link to="/cadernos" className="apc-todas" style={{ marginTop: 0 }}>
          Ver todas as atividades prontas
        </Link>
      </div>
    </div>
  );
}
