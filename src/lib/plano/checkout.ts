// Links de assinatura do Mercado Pago (os mesmos planos do webhook).
// Fica separado de plano.functions.ts para poder ser usado nas telas sem
// levar código de servidor junto.

export const MP_PLAN_ID_MENSAL = "e2da862aba6042019234b1840f2593ef";
export const MP_PLAN_ID_ANUAL = "7798ddd616d8438a92b0e2bceaa20bab";

export const MP_CHECKOUT_MENSAL = `https://www.mercadopago.com.br/subscriptions/checkout?preapproval_plan_id=${MP_PLAN_ID_MENSAL}`;
export const MP_CHECKOUT_ANUAL = `https://www.mercadopago.com.br/subscriptions/checkout?preapproval_plan_id=${MP_PLAN_ID_ANUAL}`;

export const PRECO_MENSAL = 34.9;
export const PRECO_ANUAL = 247;
export const PRECO_MENSAL_TEXTO = "R$ 34,90/mês";
export const PRECO_ANUAL_TEXTO = "R$ 247/ano";
