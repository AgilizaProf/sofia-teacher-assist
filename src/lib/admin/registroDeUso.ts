// Registro de uso das telas, para o mapa do painel (Admin > Uso e IA > Mapa de
// uso): o resultado de cada pedido à Sofia e a parte da tela que ficou aberta.
// Daqui só saem nomes do catálogo do app, números e sim/não (ver `track.ts`).
import { useEffect } from "react";
import { aoTerminarPedido, type ResultadoDoPedido } from "@/lib/sofia/invocarIA";
import { EVENTOS, trackEvent } from "./track";

/** O que o evento do pedido leva: nada do que foi pedido nem do que voltou. */
export function detalhesDoPedido(r: ResultadoDoPedido): Record<string, string | number | boolean> {
  return {
    ferramenta: r.ferramenta,
    ok: r.ok,
    ...(r.erro ? { erro: r.erro } : {}),
    ms: r.ms,
  };
}

/** Liga o registro do resultado de cada pedido à Sofia. Devolve como desligar. */
export function ligarRegistroDeUso(): () => void {
  return aoTerminarPedido((r) => {
    void trackEvent(EVENTOS.IA_RESULTADO, detalhesDoPedido(r));
  });
}

/**
 * A conversa com a Sofia que não deu certo. As que deram certo já são contadas
 * pela mensagem enviada e pelo servidor: aqui entra só a falha, com o motivo.
 */
export function anotarFalhaDoChat(motivo: string) {
  void trackEvent(EVENTOS.IA_RESULTADO, { ferramenta: "chat_sofia", ok: false, erro: motivo });
}

type ParteAberta = { parte: string; em: number };

/** A tela monta mais de uma vez ao abrir: a mesma parte, em seguida, conta uma vez só. */
export function parteRepetida(anterior: ParteAberta | null, parte: string, em: number): boolean {
  return !!anterior && anterior.parte === parte && em - anterior.em < 2000;
}

let ultimaParte: ParteAberta | null = null;

/** Anota a parte da tela (aba ou módulo) que ficou aberta, como "planejar.m1". */
export function anotarParte(parte: string) {
  const em = Date.now();
  if (parteRepetida(ultimaParte, parte, em)) return;
  ultimaParte = { parte, em };
  void trackEvent(EVENTOS.USO_PARTE, { parte });
}

/**
 * Para as telas com abas ou módulos: anota a parte aberta ao entrar e a cada
 * troca. `tela` e `parte` são as chaves que a própria tela usa por dentro.
 */
export function useParteDaTela(tela: string, parte: string | null | undefined) {
  useEffect(() => {
    if (parte) anotarParte(`${tela}.${parte}`);
  }, [tela, parte]);
}
