import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Botão oficial "Continuar com o Google" (Google Identity Services).
 *
 * Por que existe: no login por redirecionamento, a tela do Google mostra
 * "Prosseguir para <código>.supabase.co", porque é para lá que o Google
 * devolve a pessoa. Com este botão, o Google entrega a identidade direto para
 * a página do AgilizaProf e a sessão é criada com signInWithIdToken. A tela
 * do Google passa a mostrar o nome do app, sem o endereço do Supabase.
 *
 * Se o script do Google não carregar (bloqueador, rede), o componente não
 * mostra nada e avisa por onFalha, para a tela usar o botão antigo.
 */

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const SCRIPT = "https://accounts.google.com/gsi/client";

type RespostaGoogle = { credential?: string };
type GoogleId = {
  initialize: (o: Record<string, unknown>) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
  cancel: () => void;
};
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

export function temBotaoGoogleOficial(): boolean {
  return !!CLIENT_ID;
}

let carregando: Promise<void> | null = null;
function carregarScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!carregando) {
    carregando = new Promise<void>((ok, erro) => {
      const s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => ok();
      s.onerror = () => {
        carregando = null;
        s.remove();
        erro(new Error("script do Google não carregou"));
      };
      document.head.appendChild(s);
    });
  }
  return carregando;
}

/** Nonce: o Google recebe o hash, o Supabase confere com o original. */
async function novoNonce(): Promise<{ original: string; hash: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const original = btoa(String.fromCharCode(...bytes));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(original));
  const hash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { original, hash };
}

export function BotaoGoogleOficial({
  onEntrou,
  onErro,
  onPronto,
  onFalha,
}: {
  onEntrou: () => void;
  onErro: (erro: unknown) => void;
  onPronto: () => void;
  onFalha: () => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(false);
  // As funções mudam a cada render da tela; o botão só é montado uma vez.
  const acoes = useRef({ onEntrou, onErro, onPronto, onFalha });
  acoes.current = { onEntrou, onErro, onPronto, onFalha };

  useEffect(() => {
    if (!CLIENT_ID) return;
    let vivo = true;
    (async () => {
      try {
        const [nonce] = await Promise.all([novoNonce(), carregarScript()]);
        const id = window.google?.accounts?.id;
        const el = caixa.current;
        if (!vivo || !id || !el) return;
        id.initialize({
          client_id: CLIENT_ID,
          nonce: nonce.hash,
          ux_mode: "popup",
          auto_select: false,
          callback: async (resposta: RespostaGoogle) => {
            if (!resposta.credential) {
              acoes.current.onErro(new Error("o Google não devolveu a identidade"));
              return;
            }
            const { error } = await supabase.auth.signInWithIdToken({
              provider: "google",
              token: resposta.credential,
              nonce: nonce.original,
            });
            if (error) acoes.current.onErro(error);
            else acoes.current.onEntrou();
          },
        });
        const largura = Math.max(200, Math.min(400, Math.floor(el.clientWidth || 320)));
        id.renderButton(el, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "center",
          locale: "pt-BR",
          width: largura,
        });
        setVisivel(true);
        acoes.current.onPronto();
      } catch (e) {
        console.error("Botão do Google:", e);
        if (vivo) acoes.current.onFalha();
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  if (!CLIENT_ID) return null;
  return (
    <div
      ref={caixa}
      style={{
        width: "100%",
        display: "flex",
        justifyContent: "center",
        minHeight: visivel ? 44 : 0,
      }}
    />
  );
}
