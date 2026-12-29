// Página do link curto de vídeo que a Sofia manda pelo WhatsApp
// (agilizaprof.app.br/v/<codigo>). Abre sem login: a função abrir-video
// confere se o código ainda vale e devolve o vídeo. Depois do prazo, mostra
// que o link expirou.
import { useEffect, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { lerChave } from "@/lib/videos/catalogo";
import { PencilLogo } from "@/components/painel/PainelNav";

const rota = getRouteApi("/v/$codigo");

type Estado =
  | { fase: "carregando" }
  | { fase: "pronto"; url: string; titulo: string; detalhe: string }
  | { fase: "erro"; mensagem: string };

const EXPIROU = "Esse link expirou. Peça de novo à Sofia no WhatsApp ou assista no app, em Vídeos.";

async function abrir(codigo: string): Promise<Estado> {
  const { data, error } = await supabase.functions.invoke("abrir-video", {
    body: { acao: "curto", codigo },
  });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const corpo =
      ctx && typeof ctx.json === "function"
        ? ((await ctx.json().catch(() => null)) as { error?: string } | null)
        : null;
    return { fase: "erro", mensagem: corpo?.error || EXPIROU };
  }
  const r = (data ?? {}) as { url?: string; chave?: string };
  if (!r.url || !r.chave) return { fase: "erro", mensagem: EXPIROU };
  const v = lerChave(r.chave);
  return { fase: "pronto", url: r.url, titulo: v.titulo, detalhe: `${v.disciplina} · ${v.ano}` };
}

export function VideoDoLink() {
  const { codigo } = rota.useParams();
  const [estado, setEstado] = useState<Estado>({ fase: "carregando" });

  useEffect(() => {
    let vivo = true;
    setEstado({ fase: "carregando" });
    void abrir(codigo)
      .catch(() => ({ fase: "erro", mensagem: "Não consegui abrir o vídeo agora." }) as Estado)
      .then((e) => vivo && setEstado(e));
    return () => {
      vivo = false;
    };
  }, [codigo]);

  return (
    <main className="vl-pag">
      <header className="vl-topo">
        <PencilLogo size={30} />
        <span>
          Agiliza<b>Prof</b>
        </span>
      </header>

      {estado.fase === "carregando" && <p className="vl-msg">Abrindo o vídeo…</p>}

      {estado.fase === "pronto" && (
        <section className="vl-caixa">
          <video
            src={estado.url}
            controls
            autoPlay
            playsInline
            controlsList="nodownload"
            preload="metadata"
          />
          <h1>{estado.titulo}</h1>
          <p>{estado.detalhe}</p>
        </section>
      )}

      {estado.fase === "erro" && (
        <section className="vl-caixa vl-erro">
          <h1>Link expirado</h1>
          <p>{estado.mensagem}</p>
          <a href="/videos">Abrir Vídeos no app</a>
        </section>
      )}

      <style>{`
        .vl-pag{min-height:100vh;background:#EDF0F5;color:#14161F;font-family:'DM Sans',-apple-system,sans-serif;display:flex;flex-direction:column;align-items:center;padding:18px 14px 40px;gap:16px}
        .vl-topo{display:flex;align-items:center;gap:8px;font-family:'Sora',sans-serif;font-weight:800;font-size:22px;letter-spacing:-.03em}
        .vl-topo b{color:#0B7A55}
        .vl-msg{color:#596074;font-weight:600;margin-top:40px}
        .vl-caixa{width:100%;max-width:760px;background:#fff;border-radius:16px;padding:12px;box-shadow:0 2px 10px rgba(20,22,31,.08)}
        .vl-caixa video{width:100%;border-radius:10px;background:#000;display:block;max-height:70vh}
        .vl-caixa h1{font-family:'Sora',sans-serif;font-size:19px;margin:12px 4px 2px}
        .vl-caixa p{margin:0 4px 6px;color:#596074;font-size:14px}
        .vl-erro{text-align:center;padding:28px 18px}
        .vl-erro h1{margin-top:0}
        .vl-erro a{display:inline-block;margin-top:12px;background:#0B7A55;color:#fff;font-weight:700;padding:10px 18px;border-radius:10px;text-decoration:none}
      `}</style>
    </main>
  );
}
