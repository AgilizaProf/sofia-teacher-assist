import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  abrirPdf,
  carregarCatalogo,
  NOME_TIPO,
  pedeAtividade,
  sugerirParaConversa,
  type Atividade,
} from "@/lib/cadernos/catalogo";

// Dentro da conversa com a Sofia: quando a professora pede uma atividade e os
// Cadernos têm fichas prontas sobre o assunto, a conversa pergunta se ela quer
// a atividade pronta. Se ela disser que sim, aparecem as fichas com os botões
// que abrem o PDF de cada uma, pronto para imprimir.

const css = `
.apc{margin:-4px 0 0 40px;padding:12px 14px;background:#fff;border:2px solid #14161F;border-radius:16px;box-shadow:3px 3px 0 #14161F;color:#14161F;font-family:'DM Sans',-apple-system,sans-serif;}
.apc-p{margin:0;font-size:15px;line-height:1.45;font-weight:600;}
.apc-ac{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;}
.apc-ac button{min-height:42px;padding:8px 14px;border-radius:999px;border:2px solid #14161F;background:#fff;font:inherit;font-size:14px;font-weight:700;color:#14161F;cursor:pointer;}
.apc-ac button.sim{background:#0B7A55;color:#fff;}
.apc-ac button:hover{transform:translate(-1px,-1px);box-shadow:2px 2px 0 #14161F;}
.apc-lista{display:grid;gap:8px;margin-top:10px;}
.apc-item{display:grid;gap:4px;padding:10px 12px;border:1.5px solid #D6DBE5;border-radius:12px;}
.apc-meta{font-size:12.5px;font-weight:700;color:#0B7A55;}
.apc-tit{font-size:15px;line-height:1.3;}
.apc-pdfs{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;}
.apc-pdfs button{min-height:36px;padding:0 12px;border-radius:9px;border:1.5px solid #14161F;background:#fff;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;color:#14161F;}
.apc-pdfs button:hover{background:#CDEFE2;}
.apc-dica{margin:10px 0 0;font-size:13.5px;line-height:1.45;color:#596074;}
.apc-todas{display:inline-block;margin-top:8px;font-weight:700;color:#0B7A55;font-size:14.5px;}
@media (max-width:640px){.apc{margin-left:0;}}
`;

export function AtividadesProntasChat({ pedido }: { pedido: string }) {
  const [lista, setLista] = useState<Atividade[]>([]);
  const [resposta, setResposta] = useState<"" | "sim" | "nao">("");
  const [abrindo, setAbrindo] = useState<string | null>(null);

  useEffect(() => {
    if (!pedeAtividade(pedido)) return;
    let vivo = true;
    carregarCatalogo()
      .then((cat) => {
        if (vivo) setLista(sugerirParaConversa(cat, pedido));
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [pedido]);

  if (lista.length === 0 || resposta === "nao") return null;

  const abrir = async (arquivo: string, pagina: number | null, chave: string) => {
    setAbrindo(chave);
    try {
      await abrirPdf(arquivo, pagina);
    } catch {
      toast.error("Não consegui abrir essa ficha agora. Tente de novo em instantes.");
    } finally {
      setAbrindo(null);
    }
  };

  return (
    <div className="apc" role="group" aria-label="Atividades prontas para imprimir">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <p className="apc-p">
        {lista.length === 1
          ? "Tenho uma atividade pronta sobre isso nos Cadernos. Quer ver para imprimir?"
          : `Tenho ${lista.length} atividades prontas sobre isso nos Cadernos. Quer ver para imprimir?`}
      </p>
      {resposta === "" ? (
        <div className="apc-ac">
          <button type="button" className="sim" onClick={() => setResposta("sim")}>
            Sim, quero a atividade pronta
          </button>
          <button type="button" onClick={() => setResposta("nao")}>
            Agora não
          </button>
        </div>
      ) : (
        <>
          <div className="apc-lista">
            {lista.map((a) => (
              <div className="apc-item" key={a.chave}>
                <span className="apc-meta">
                  {a.etapa === "infantil"
                    ? (a.tema ?? "Educação Infantil")
                    : `${a.componente} · ${a.ano}`}
                  {a.habilidades.length ? ` · ${a.habilidades.join(", ")}` : ""}
                </span>
                <b className="apc-tit">{a.titulo}</b>
                <span className="apc-pdfs">
                  {a.pdfs.map((p) => {
                    const chave = `${p.arquivo}#${p.pagina}`;
                    return (
                      <button
                        type="button"
                        key={chave}
                        disabled={abrindo === chave}
                        onClick={() => abrir(p.arquivo, p.pagina, chave)}
                        aria-label={`Abrir para imprimir: ${NOME_TIPO[p.tipo]}, ${a.titulo}`}
                      >
                        {abrindo === chave ? "Abrindo…" : NOME_TIPO[p.tipo]}
                      </button>
                    );
                  })}
                </span>
              </div>
            ))}
          </div>
          <p className="apc-dica">
            Cada botão abre a ficha em uma aba nova. Lá, use o botão de imprimir do navegador.
          </p>
          <Link to="/cadernos" className="apc-todas">
            Ver todas as atividades prontas
          </Link>
        </>
      )}
    </div>
  );
}
