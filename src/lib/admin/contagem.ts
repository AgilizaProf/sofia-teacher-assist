// Início da contagem do painel: a partir dele, o painel conta de novo, do zero.
// O que veio antes continua guardado no banco e só deixa de entrar nas contas.
// Contas cadastradas, assinaturas e receita não são contagem: continuam como estão.
// O início mora no banco (tabela inicios_da_contagem, só o banco lê); aqui chega
// o que está em vigor, pela função admin_inicio_da_contagem. Um início só vale
// depois que chega: antes dele, nada muda. Com o painel aberto na hora em que
// ele chega, a tela se atualiza sozinha em poucos minutos.

import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { diaDeBrasilia } from "./nomesUso";

export type Contagem = {
  /** Quando a contagem em vigor começou. null: o painel conta desde o primeiro registro. */
  inicio: string | null;
  /** false quando o início não pôde ser lido: os números podem incluir o que veio antes. */
  ok: boolean;
};

/** Lê a resposta do banco: uma data (o início em vigor) ou vazio (sem início). */
export function lerInicio(resposta: unknown): Contagem {
  if (resposta === null) return { inicio: null, ok: true };
  const quando = typeof resposta === "string" && resposta ? Date.parse(resposta) : NaN;
  if (Number.isNaN(quando)) return { inicio: null, ok: false };
  return { inicio: new Date(quando).toISOString(), ok: true };
}

/**
 * Por quanto tempo a resposta do banco vale. Depois disso a tela seguinte
 * pergunta de novo, e a tela que ficou aberta confere se o início mudou.
 */
const VALIDADE_MS = 5 * 60 * 1000;

let pedido: Promise<Contagem> | null = null;
let pedidoEm = 0;
let ultimaBoa: Contagem | null = null;

/** Pergunta ao banco. null quando não deu para ler. */
async function perguntar(): Promise<Contagem | null> {
  try {
    const { data, error } = await (
      supabase.rpc as unknown as (
        f: string,
      ) => Promise<{ data: unknown; error: { message: string } | null }>
    )("admin_inicio_da_contagem");
    const contagem = error ? null : lerInicio(data);
    return contagem?.ok ? contagem : null;
  } catch {
    return null;
  }
}

/**
 * Lê o início em vigor. As telas abertas em seguida aproveitam a resposta por
 * alguns minutos. Falha não derruba a tela: vale a última leitura que deu
 * certo (sem nenhuma, o painel conta tudo e avisa), e a tela seguinte tenta de novo.
 */
export function carregarContagem(): Promise<Contagem> {
  const agora = Date.now();
  if (pedido && agora - pedidoEm < VALIDADE_MS) return pedido;
  const este = perguntar().then((lida): Contagem => {
    if (lida) {
      ultimaBoa = lida;
      return lida;
    }
    if (pedido === este) pedido = null; // tenta de novo na próxima tela
    return ultimaBoa ?? { inicio: null, ok: false };
  });
  pedido = este;
  pedidoEm = agora;
  return este;
}

/**
 * Com a tela aberta, o início em vigor mudou? Só vale entre duas leituras que
 * deram certo: leitura que falhou não é mudança.
 */
export function mudouAContagem(naTela: Contagem | null, agora: Contagem): boolean {
  return !!naTela && naTela.ok && agora.ok && naTela.inicio !== agora.inicio;
}

/** O início da contagem, para as telas do painel. null enquanto carrega. */
export function useContagem(): Contagem | null {
  const [contagem, setContagem] = useState<Contagem | null>(null);
  useEffect(() => {
    let vivo = true;
    let naTela: Contagem | null = null;
    void carregarContagem().then((c) => {
      if (!vivo) return;
      naTela = c;
      setContagem(c);
    });
    // Painel aberto na hora em que um início chega (ou sai): a tela se
    // atualiza sozinha, para tudo o que ela mostra contar do mesmo ponto.
    const relogio = window.setInterval(() => {
      void carregarContagem().then((c) => {
        if (vivo && mudouAContagem(naTela, c)) window.location.reload();
      });
    }, VALIDADE_MS);
    return () => {
      vivo = false;
      window.clearInterval(relogio);
    };
  }, []);
  return contagem;
}

/**
 * De quando em diante uma conta vale: o que começar depois, entre o começo que
 * a tela pediu (últimos 7 dias, este mês) e o início da contagem. null quando
 * não há nenhum dos dois.
 */
export function desdeAContagem(
  desde: string | Date | null | undefined,
  c: Pick<Contagem, "inicio"> | null,
): string | null {
  const momentos = [desde == null ? NaN : new Date(desde).getTime(), Date.parse(c?.inicio ?? "")];
  const validos = momentos.filter((m) => !Number.isNaN(m));
  return validos.length ? new Date(Math.max(...validos)).toISOString() : null;
}

/**
 * Aplica numa consulta do Supabase: só entra o que veio do início da contagem
 * em diante (e do começo que a tela pediu, quando há um).
 */
export function naContagem<Q extends { gte(coluna: string, valor: string): Q }>(
  consulta: Q,
  c: Pick<Contagem, "inicio"> | null,
  desde?: string | Date | null,
  coluna = "created_at",
): Q {
  const aPartirDe = desdeAContagem(desde, c);
  return aPartirDe ? consulta.gte(coluna, aPartirDe) : consulta;
}

/**
 * Frase curta para o subtítulo das telas que contam do início em diante. Nas
 * telas que também mostram o que não é contagem (pessoas cadastradas, planos),
 * passe "uso": a frase diz que é o uso que conta do início.
 */
export function notaContagem(c: Contagem | null, oQue: "tudo" | "uso" = "tudo"): string {
  if (!c) return "";
  if (!c.ok) return "período anterior incluído (início da contagem indisponível)";
  const dia = diaDeBrasilia(c.inicio);
  if (!dia) return "";
  return oQue === "uso" ? `uso contado desde ${dia}` : `contando desde ${dia}`;
}

/** O subtítulo da tela, com a frase sobre o início da contagem. */
export function comContagem(
  subtitulo: string,
  c: Contagem | null,
  oQue: "tudo" | "uso" = "tudo",
): string {
  const nota = notaContagem(c, oQue);
  return nota ? `${subtitulo} · ${nota}` : subtitulo;
}
