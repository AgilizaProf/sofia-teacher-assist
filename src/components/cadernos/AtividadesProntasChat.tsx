import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { anotarSaida } from "@/lib/admin/registroDeUso";
import {
  carregarCatalogo,
  fichasDasAtividades,
  imprimirVariasFichas,
  NOME_TIPO,
  sugestoesDaConversa,
  type Atividade,
} from "@/lib/cadernos/catalogo";

// Atividades prontas dentro da conversa com a Sofia: as fichas dos Cadernos
// que combinam com o pedido da professora. Ela marca as que quer (ou todas) e
// manda imprimir tudo junto, nesta ordem: conceito, aprofundamento (quando
// houver), atividade, adaptado, fixação e caderno do professor. As parecidas aparecem
// separadas e sinalizadas.

const css = `
.apc{margin:-4px 0 0 40px;padding:0;background:transparent;color:#14161F;font-family:'DM Sans',-apple-system,sans-serif;}
.apc-p{margin:0;font-size:15px;line-height:1.45;font-weight:700;}
.apc-barra{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px;}
.apc-btn{min-height:42px;padding:8px 14px;border-radius:999px;border:2px solid #14161F;background:#fff;font:inherit;font-size:14px;font-weight:700;color:#14161F;cursor:pointer;}
.apc-btn.sim{background:#0B7A55;color:#fff;}
.apc-btn:disabled{opacity:.55;cursor:default;}
.apc-btn:not(:disabled):hover{transform:translate(-1px,-1px);box-shadow:2px 2px 0 #14161F;}
.apc-sec{margin:14px 0 0;font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#596074;}
.apc-lista{display:grid;gap:8px;margin-top:8px;}
.apc-lista{gap:0;}
.apc-item{display:grid;gap:4px;padding:12px 0;border-bottom:1px solid #D6DBE5;}
.apc-item:last-child{border-bottom:0;}
.apc-ops{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;}
.apc-op{display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:0 12px;border-radius:9px;border:1.5px solid #14161F;background:#fff;font-size:13.5px;font-weight:700;cursor:pointer;}
.apc-op.on{background:#CDEFE2;}
.apc-op input{width:19px;height:19px;margin:0;accent-color:#0B7A55;cursor:pointer;}
.apc-link{border:0;background:none;padding:0 4px;min-height:38px;font:inherit;font-size:13.5px;font-weight:700;color:#0B7A55;text-decoration:underline;cursor:pointer;}
.apc-corpo{display:grid;gap:4px;min-width:0;}
.apc-meta{font-size:12.5px;font-weight:700;color:#0B7A55;}
.apc-selo{display:inline-block;margin-right:6px;padding:1px 8px;border-radius:999px;background:#FFE2A8;border:1.5px solid #14161F;color:#14161F;font-size:11.5px;font-weight:700;}
.apc-tit{font-size:15px;line-height:1.3;}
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
  // A seleção vale para um tópico por vez: marcar em outro tópico troca a escolha.
  const [topico, setTopico] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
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

  const chaveDoPdf = (p: Atividade["pdfs"][number]) => `${p.arquivo}#${p.pagina}`;

  const alternar = (a: Atividade, chave: string) => {
    if (topico !== a.chave) {
      setTopico(a.chave);
      setMarcados([chave]);
      return;
    }
    setMarcados((xs) => (xs.includes(chave) ? xs.filter((x) => x !== chave) : [...xs, chave]));
  };

  const imprimir = async (lista: Atividade[], chave: string) => {
    const fichas = fichasDasAtividades(lista);
    if (!fichas.length) return;
    setAbrindo(chave);
    setProgresso(`Preparando 0 de ${fichas.length}…`);
    try {
      await imprimirVariasFichas(fichas, (n, total) =>
        setProgresso(`Preparando ${n} de ${total}…`),
      );
      anotarSaida("pdf", "ficha_de_caderno");
      toast.success("As fichas abriram juntas numa aba nova. Use o botão de imprimir do PDF.");
    } catch {
      toast.error("Não consegui juntar as fichas agora. Tente de novo em instantes.");
    } finally {
      setAbrindo(null);
      setProgresso("");
    }
  };

  const linha = (a: Atividade, parecida: boolean) => {
    const doTopico = topico === a.chave ? marcados : [];
    const comPagina = a.pdfs.filter((p) => p.pagina);
    const todosMarcados = comPagina.length > 0 && doTopico.length === comPagina.length;
    const chaveTudo = `tudo:${a.chave}`;
    const chaveMarcados = `marcados:${a.chave}`;
    return (
      <div className={"apc-item" + (doTopico.length ? " on" : "")} key={a.chave}>
        <span className="apc-meta">
          {parecida && <span className="apc-selo">Parecida</span>}
          {a.etapa === "infantil"
            ? (a.tema ?? "Educação Infantil")
            : a.jogo && a.caderno
              ? `${a.caderno} · ${a.ano}`
              : `${a.componente} · ${a.ano}`}
          {a.habilidades.length ? ` · ${a.habilidades.join(", ")}` : ""}
        </span>
        <b className="apc-tit">{a.titulo}</b>
        <span className="apc-ops" role="group" aria-label={`Cadernos de ${a.titulo}`}>
          {comPagina.map((p) => {
            const chave = chaveDoPdf(p);
            const on = doTopico.includes(chave);
            return (
              <label className={"apc-op" + (on ? " on" : "")} key={chave}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={ocupado}
                  onChange={() => alternar(a, chave)}
                />
                {NOME_TIPO[p.tipo]}
              </label>
            );
          })}
          {comPagina.length > 1 && (
            <button
              type="button"
              className="apc-link"
              disabled={ocupado}
              onClick={() => {
                setTopico(a.chave);
                setMarcados(todosMarcados ? [] : comPagina.map(chaveDoPdf));
              }}
            >
              {todosMarcados ? "Desmarcar todas" : "Selecionar todas"}
            </button>
          )}
        </span>
        <span className="apc-pdfs">
          <button
            type="button"
            className="tudo"
            disabled={ocupado}
            onClick={() => imprimir([a], chaveTudo)}
            title="Junta todos os cadernos deste tópico em um PDF só"
          >
            {abrindo === chaveTudo ? progresso || "Preparando…" : "Imprimir tudo"}
          </button>
          {doTopico.length > 0 && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() =>
                imprimir(
                  [{ ...a, pdfs: a.pdfs.filter((p) => doTopico.includes(chaveDoPdf(p))) }],
                  chaveMarcados,
                )
              }
            >
              {abrindo === chaveMarcados
                ? progresso || "Preparando…"
                : doTopico.length === 1
                  ? "Imprimir a marcada"
                  : `Imprimir as ${doTopico.length} marcadas juntas`}
            </button>
          )}
        </span>
      </div>
    );
  };

  return (
    <div className="apc" role="group" aria-label="Atividades prontas para imprimir">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <p className="apc-p">
        {prontas.length === 1
          ? "Achei 1 atividade pronta nos Cadernos."
          : `Achei ${prontas.length} atividades prontas nos Cadernos.`}{" "}
        Escolha um tópico e imprima os cadernos dele juntos.
      </p>

      <div className="apc-lista">{prontas.map((a) => linha(a, false))}</div>

      {parecidas.length > 0 && (
        <>
          <p className="apc-sec">Atividades parecidas</p>
          <div className="apc-lista">{parecidas.map((a) => linha(a, true))}</div>
        </>
      )}

      <p className="apc-dica">
        "Imprimir tudo" junta em um PDF só os cadernos do tópico, nesta ordem: conceitos,
        aprofundamento (quando houver), atividades, adaptado (PCD), fixação e caderno do professor.
        Se quiser só alguns, marque os cadernos do tópico e use "Imprimir as marcadas".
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
