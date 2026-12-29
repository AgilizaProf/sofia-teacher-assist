import { useEffect, useRef, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { aoPedirPreferencias, avisoNaRota, guardarEscolha, lerEscolha } from "@/lib/cookies";
import { ehRobo } from "@/lib/origemLanding";
import { trackPageView } from "@/lib/tracking";

/**
 * Aviso de cookies do app: o mesmo da página de vendas (medicao.js), com o
 * mesmo texto e a mesma aparência.
 *
 * Pergunta nas telas de entrada a quem ainda não escolheu. Enquanto a pessoa
 * não aceitar, o Pixel do Meta não é carregado (a trava fica em tracking.ts).
 * As respostas "Prefiro não" e "Tudo bem" ficam lado a lado, do mesmo tamanho,
 * com a mesma borda e a mesma letra. "Tudo bem" é verde (o verde da marca) e
 * "Prefiro não" é branco.
 */

const CAMPO_DE_TEXTO =
  "input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable=true]";

const ESTILO = `
.agp-ck{position:fixed;z-index:58;left:0;right:0;bottom:0;box-sizing:border-box;margin:0;
  padding:12px max(20px,env(safe-area-inset-right,0px)) calc(12px + env(safe-area-inset-bottom,0px)) max(20px,env(safe-area-inset-left,0px));
  background:#fff;color:#14161F;border-top:2px solid #14161F;
  font-family:'DM Sans',-apple-system,sans-serif;font-size:14.5px;line-height:1.45;font-weight:500;text-align:left}
.agp-ck[hidden]{display:none}
.agp-ck:focus{outline:none}
.agp-ck-c{display:flex;align-items:center;gap:10px 24px;max-width:1160px;margin:0 auto}
.agp-ck-t{flex:1 1 auto;min-width:0}
.agp-ck p{margin:0;max-width:none;font-size:inherit;line-height:inherit;color:inherit}
.agp-ck .agp-ck-e{margin-top:2px;font-weight:700}
.agp-ck a{display:inline-block;margin-right:6px;padding:10px 0;color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}
.agp-ck-b{display:flex;flex:none;align-items:center;gap:10px}
.agp-ck-b button{width:128px;min-height:44px;margin:0;padding:0 12px;box-sizing:border-box;background:#fff;color:#14161F;
  border:2px solid #14161F;border-radius:12px;box-shadow:none;font:inherit;font-weight:700;font-size:15.5px;line-height:1.2;cursor:pointer}
.agp-ck-b button:hover{background:#EDF0F5}
.agp-ck-b button.agp-ck-sim{background:#0B7A55;color:#fff}
.agp-ck-b button.agp-ck-sim:hover{background:#096647}
.agp-ck a:focus-visible,.agp-ck-b button:focus-visible{outline:3px solid #3D8BFD;outline-offset:2px}
html.agp-ck-aberto body{padding-bottom:var(--agp-ck-h,0px)}
@media (max-width:640px){
  .agp-ck{padding:10px 14px calc(12px + env(safe-area-inset-bottom,0px));font-size:14px;line-height:1.4}
  .agp-ck-c{display:block}
  .agp-ck-b{margin-top:8px}
  .agp-ck-b button{flex:1 1 0;width:auto;min-width:0}
}
@media (max-width:359px){
  .agp-ck a{margin-right:0}
  .agp-ck-b{gap:8px}
  .agp-ck-b button{padding:0 4px}
}
`;

export function AvisoCookies() {
  const { pathname } = useLocation();
  // Começa fechado: o servidor não sabe o que a pessoa escolheu neste navegador.
  const [aberto, setAberto] = useState<false | "perguntando" | "revendo">(false);
  const [digitando, setDigitando] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const quemAbriu = useRef<HTMLElement | null>(null);

  // Nas telas de entrada, pergunta a quem ainda não escolheu.
  useEffect(() => {
    setAberto(!ehRobo() && avisoNaRota(pathname) && !lerEscolha() ? "perguntando" : false);
  }, [pathname]);

  // "Preferências de cookies" reabre o aviso para a pessoa rever a escolha.
  useEffect(
    () =>
      aoPedirPreferencias(() => {
        quemAbriu.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setAberto("revendo");
      }),
    [],
  );
  useEffect(() => {
    if (aberto === "revendo") caixa.current?.focus();
  }, [aberto]);

  // No celular o teclado ocupa meia tela: o aviso sai da frente enquanto a pessoa digita.
  useEffect(() => {
    if (!window.matchMedia?.("(pointer: coarse)").matches) return;
    let espera = 0;
    const olhar = () => {
      window.clearTimeout(espera);
      // O foco só assenta depois do evento (ao pular de um campo para outro).
      espera = window.setTimeout(() => {
        const el = document.activeElement;
        setDigitando(!!el && !caixa.current?.contains(el) && el.matches(CAMPO_DE_TEXTO));
      }, 0);
    };
    document.addEventListener("focusin", olhar);
    document.addEventListener("focusout", olhar);
    return () => {
      window.clearTimeout(espera);
      document.removeEventListener("focusin", olhar);
      document.removeEventListener("focusout", olhar);
    };
  }, []);

  const naTela = aberto === "revendo" || (aberto === "perguntando" && !digitando);

  // A página ganha, no fim, o espaço que o aviso ocupa: nada fica escondido atrás dele.
  useEffect(() => {
    const el = caixa.current;
    if (!naTela || !el) return;
    const raiz = document.documentElement;
    const medir = () =>
      raiz.style.setProperty("--agp-ck-h", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    medir();
    raiz.classList.add("agp-ck-aberto");
    const observador = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    observador?.observe(el);
    return () => {
      observador?.disconnect();
      raiz.classList.remove("agp-ck-aberto");
      raiz.style.removeProperty("--agp-ck-h");
    };
  }, [naTela]);

  if (!aberto) return null;

  const atual = aberto === "revendo" ? lerEscolha() : null;
  const naPolitica = pathname.replace(/\/$/, "") === "/privacidade";

  function escolher(aceitou: boolean) {
    const jaAceitava = lerEscolha()?.aceitou === true;
    // Ao recusar, tracking.ts para o Pixel e apaga os cookies do Meta.
    guardarEscolha(aceitou);
    // Ao aceitar, o Pixel liga já nesta tela, sem esperar a próxima.
    if (aceitou && !jaAceitava) trackPageView();
    setAberto(false);
    quemAbriu.current?.focus();
    quemAbriu.current = null;
  }

  return (
    <div
      ref={caixa}
      className="agp-ck"
      role="region"
      aria-label="Aviso de cookies"
      tabIndex={-1}
      hidden={!naTela}
    >
      <style>{ESTILO}</style>
      <div className="agp-ck-c">
        <div className="agp-ck-t">
          <p>
            Tudo bem se usarmos cookies do Meta? Eles nos ajudam a medir nossos anúncios e a
            mostrá-los a você no Facebook e no Instagram.
          </p>
          {atual && (
            <p className="agp-ck-e">
              Sua escolha hoje: você {atual.aceitou ? "aceitou" : "recusou"}.
            </p>
          )}
        </div>
        <div className="agp-ck-b">
          {naPolitica ? (
            <a href="#cookies">Saiba mais</a>
          ) : (
            <a href="/privacidade#cookies" target="_blank" rel="noopener">
              Saiba mais
            </a>
          )}
          <button type="button" onClick={() => escolher(false)}>
            Prefiro não
          </button>
          <button type="button" className="agp-ck-sim" onClick={() => escolher(true)}>
            Tudo bem
          </button>
        </div>
      </div>
    </div>
  );
}
