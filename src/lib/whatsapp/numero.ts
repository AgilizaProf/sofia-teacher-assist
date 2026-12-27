// Número de WhatsApp da Sofia: para onde a professora escreve as anotações e
// pede atividades. Só dígitos, com 55 e DDD (ex.: "5521999991234").
// Vazio = o número ainda não foi informado, e as telas não mostram nada.
export const WHATSAPP_SOFIA = "";

/** "(21) 99999-1234" a partir de "5521999991234". */
export function numeroFormatado(digitos: string = WHATSAPP_SOFIA): string {
  const d = digitos.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return digitos;
}

/** Link que abre a conversa com a Sofia no WhatsApp. */
export function linkWhatsappSofia(digitos: string = WHATSAPP_SOFIA): string {
  return `https://wa.me/${digitos.replace(/\D/g, "")}`;
}
