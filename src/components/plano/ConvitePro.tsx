import { Link } from "@tanstack/react-router";
import { trackEvent } from "@/lib/tracking";
import {
  MP_CHECKOUT_ANUAL,
  MP_CHECKOUT_MENSAL,
  PRECO_ANUAL,
  PRECO_ANUAL_TEXTO,
  PRECO_MENSAL,
  PRECO_MENSAL_TEXTO,
} from "@/lib/plano/checkout";

// Aviso de conteúdo do plano PRO (cadernos prontos e vídeos) com os botões de
// assinatura. Aparece para quem está no período grátis ou no Free.

const css = `
.cpro{display:grid;gap:10px;margin:16px 0;padding:14px 16px;border-radius:14px;background:var(--pn-cream,#FFE2A8);
  border:2px solid var(--pn-ink,#14161F);font-size:15px;line-height:1.45;color:var(--pn-ink,#14161F);}
.cpro-t{display:flex;gap:10px;align-items:flex-start;}
.cpro-t svg{width:20px;height:20px;flex:none;margin-top:1px;}
.cpro-b{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}
.cpro-b a{display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 14px;border-radius:11px;
  border:2px solid var(--pn-ink,#14161F);font-weight:800;font-size:14px;text-decoration:none;color:var(--pn-ink,#14161F);background:#fff;}
.cpro-b a.pri{background:var(--pn-green,#0B7A55);color:#fff;box-shadow:3px 3px 0 var(--pn-ink,#14161F);}
.cpro-b a.link{border:none;background:none;height:auto;padding:0 4px;font-weight:700;color:var(--pn-green,#0B7A55);text-decoration:underline;}
`;

export function ConvitePro({
  oQue,
  local,
}: {
  /** O que fica liberado, ex.: "Os cadernos prontos". */
  oQue: string;
  /** Onde o aviso apareceu, para a medição de cliques. */
  local: string;
}) {
  return (
    <div className="cpro" role="note">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className="cpro-t">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        <span>
          <b>{oQue} fazem parte do plano PRO.</b> O resto do app continua grátis. Assine quando
          quiser: o acesso abre assim que o pagamento é confirmado. No Mercado Pago, use o mesmo
          e-mail da sua conta.
        </span>
      </div>
      <div className="cpro-b">
        <a
          className="pri"
          href={MP_CHECKOUT_ANUAL}
          target="_blank"
          rel="noopener noreferrer"
          data-track="planos.assinar.anual"
          onClick={() =>
            trackEvent("click_fazer_plano", {
              location: local,
              plan: "anual",
              value: PRECO_ANUAL,
              currency: "BRL",
            })
          }
        >
          Assinar anual · {PRECO_ANUAL_TEXTO}
        </a>
        <a
          href={MP_CHECKOUT_MENSAL}
          target="_blank"
          rel="noopener noreferrer"
          data-track="planos.assinar.mensal"
          onClick={() =>
            trackEvent("click_fazer_plano", {
              location: local,
              plan: "mensal",
              value: PRECO_MENSAL,
              currency: "BRL",
            })
          }
        >
          Mensal · {PRECO_MENSAL_TEXTO}
        </a>
        <Link className="link" to="/configuracoes">
          Ver meu plano
        </Link>
      </div>
    </div>
  );
}
