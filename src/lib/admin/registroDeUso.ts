// Registro de uso das telas, para o mapa do painel (Admin > Uso e IA > Mapa de
// uso): o resultado de cada pedido à Sofia e a parte da tela que ficou aberta.
// Daqui só saem nomes do catálogo do app, números e sim/não (ver `track.ts`).
import { useEffect } from "react";
import { aoTerminarPedido, type ResultadoDoPedido } from "@/lib/sofia/invocarIA";
import type { DocumentoDoApp, FormatoDeSaida } from "./nomesUso";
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

/** O que o evento da saída leva: o formato e o documento, nada do conteúdo. */
export function detalhesDaSaida(
  formato: FormatoDeSaida,
  oQue: DocumentoDoApp,
): Record<string, string> {
  return { formato, o_que: oQue };
}

/**
 * A professora levou um documento do app: imprimiu, baixou, copiou ou abriu o
 * PDF. Chame no botão, depois que a saída começou de verdade.
 */
export function anotarSaida(formato: FormatoDeSaida, oQue: DocumentoDoApp) {
  void trackEvent(EVENTOS.DOCUMENTO_EXPORTADO, detalhesDaSaida(formato, oQue));
}

const NOME_DE_BOTAO = /^[a-z0-9][a-z0-9_.:-]{0,59}$/;

/**
 * O nome do botão clicado: o `data-track` dele ou de quem o envolve. Só vale
 * nome em forma de código; o texto do botão nunca é lido.
 */
export function alvoDoClique(clicado: Element | null): string | null {
  const el = clicado?.closest?.("[data-track]");
  const nome = (el?.getAttribute("data-track") ?? "").trim().toLowerCase();
  return NOME_DE_BOTAO.test(nome) ? nome : null;
}

/**
 * O ajuste que o botão clicado faz: o `data-ajuste` dele ou de quem o envolve
 * ("parecer.editar", "semana.regenerar"...).
 */
export function ajusteDoClique(clicado: Element | null): string | null {
  const el = clicado?.closest?.("[data-ajuste]");
  const nome = (el?.getAttribute("data-ajuste") ?? "").trim().toLowerCase();
  return NOME_DE_BOTAO.test(nome) ? nome : null;
}

/** A pessoa mexeu no que a Sofia fez: pediu de novo, trocou ou mudou à mão. */
export function anotarAjuste(oQue: string) {
  void trackEvent(EVENTOS.AJUSTE, { o_que: oQue });
}

/**
 * O que o toque num botão com nome anota: o toque e, nos botões dos planos
 * ("planos.ver", "planos.assinar.anual"...), também o interesse em assinar,
 * que é o passo "Considerou upgrade" do Caminho do usuário.
 */
export function eventosDoClique(
  alvo: string,
): { evento: string; detalhes: Record<string, string> }[] {
  const eventos: { evento: string; detalhes: Record<string, string> }[] = [
    { evento: EVENTOS.USO_CLIQUE, detalhes: { alvo } },
  ];
  if (alvo.startsWith("planos."))
    eventos.push({ evento: EVENTOS.UPGRADE_CLICK, detalhes: { alvo } });
  return eventos;
}

/**
 * Anota o toque num botão com nome (`data-track`) e o ajuste de um botão de
 * ajuste (`data-ajuste`). Botão sem nenhum dos dois não é anotado.
 */
export function anotarClique(clicado: Element | null) {
  const alvo = alvoDoClique(clicado);
  if (alvo) for (const e of eventosDoClique(alvo)) void trackEvent(e.evento, e.detalhes);
  const ajuste = ajusteDoClique(clicado);
  if (ajuste) anotarAjuste(ajuste);
}

/**
 * O nome do atalho para uma tela: "menu" e "/inclusao/pei" dão
 * "menu.inclusao.pei"; a tela inicial é "inicio".
 */
export function alvoDeRota(grupo: string, rota: string): string {
  const tela = rota
    .split(/[?#]/)[0]
    .replace(/^\/+|\/+$/g, "")
    .replace(/\//g, ".");
  return `${grupo}.${tela || "inicio"}`;
}
