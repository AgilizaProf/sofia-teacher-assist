// Contas internas e de teste: as contas do dono e da equipe, usadas para
// acessar o app, e as contas criadas só para testar. Elas ficam fora de todas
// as contas do painel (pessoas cadastradas, quem usou, documentos, planos,
// caminho, quem volta, IA, indicações).
// A lista mora no banco (tabela contas_internas, só o banco lê); aqui chegam
// apenas os códigos das contas, pela função admin_contas_internas.
// Para pôr ou tirar uma conta, é uma linha nessa tabela, com o e-mail em
// minúsculas, gravada direto no banco (nunca neste repositório, que é público).

import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Internas = {
  /** Códigos (user_id) das contas internas. */
  ids: string[];
  /** false quando a lista não pôde ser lida: os números incluem todo mundo. */
  ok: boolean;
};

const CODIGO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let pedido: Promise<Internas> | null = null;

/** Lê a lista uma vez por abertura do painel. Falha não derruba a tela. */
export function carregarInternas(): Promise<Internas> {
  pedido ??= (async (): Promise<Internas> => {
    try {
      const { data, error } = await (
        supabase.rpc as unknown as (
          f: string,
        ) => Promise<{ data: string[] | null; error: { message: string } | null }>
      )("admin_contas_internas");
      if (error || !Array.isArray(data)) throw new Error(error?.message ?? "sem resposta");
      return { ids: data.filter((id) => CODIGO.test(id)), ok: true };
    } catch {
      pedido = null; // tenta de novo na próxima tela
      return { ids: [], ok: false };
    }
  })();
  return pedido;
}

/** A lista, para as telas do painel. null enquanto carrega. */
export function useInternas(): Internas | null {
  const [internas, setInternas] = useState<Internas | null>(null);
  useEffect(() => {
    let vivo = true;
    void carregarInternas().then((lista) => {
      if (vivo) setInternas(lista);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return internas;
}

/**
 * Filtro para o `.or()` de uma consulta: tira as linhas das contas internas e
 * mantém as linhas sem conta (visitante que ainda não entrou). Sem contas
 * internas, devolve null.
 */
export function filtroSemInternas(ids: readonly string[], coluna = "user_id"): string | null {
  const validos = ids.filter((id) => CODIGO.test(id));
  if (!validos.length) return null;
  return `${coluna}.is.null,${coluna}.not.in.(${validos.join(",")})`;
}

/** Aplica o filtro numa consulta do Supabase, quando há contas internas. */
export function semInternas<Q extends { or(filtro: string): Q }>(
  consulta: Q,
  ids: readonly string[],
  coluna = "user_id",
): Q {
  const filtro = filtroSemInternas(ids, coluna);
  return filtro ? consulta.or(filtro) : consulta;
}

// A saída do app é gravada depois que a pessoa saiu, por isso sem conta: quem
// saiu fica anotado em metadata.user_id.
const SAIDA = "auth_logout";

/**
 * Filtros para o registro de uso (activity_events), um `.or()` para cada: o
 * banco só devolve a linha que passa por todos. Tiram os eventos das contas
 * internas, as saídas delas e as saídas em que ninguém ficou anotado (não dá
 * para saber de quem são; na dúvida, não contam).
 */
export function filtrosEventosSemInternas(ids: readonly string[]): string[] {
  const proprio = filtroSemInternas(ids);
  const quemSaiu = filtroSemInternas(ids, "metadata->>user_id");
  if (!proprio || !quemSaiu) return [];
  return [
    proprio,
    quemSaiu,
    `event_type.neq.${SAIDA},user_id.not.is.null,metadata->>user_id.not.is.null`,
  ];
}

/**
 * Detalhes de uso que têm quadro próprio no Mapa de uso (/admin/mapa): a aba
 * aberta, o botão tocado, o resultado de cada pedido à Sofia e os ajustes.
 * Nas outras telas do painel eles não entram: lá, "usar o app" continua sendo
 * entrar, criar e gerar, e as contas não mudam de sentido.
 */
export const EVENTOS_SO_DO_MAPA = ["uso_parte", "uso_clique", "ia_resultado", "ajuste"] as const;

/** O `.or()` que deixa esses eventos de fora de uma consulta do registro de uso. */
export const FILTRO_SEM_DETALHES_DO_MAPA = `event_type.not.in.(${EVENTOS_SO_DO_MAPA.join(",")})`;

/**
 * Aplica os filtros do registro de uso numa consulta do Supabase: sem os
 * detalhes que só o Mapa de uso mostra e sem as contas internas.
 */
export function semInternasEventos<Q extends { or(filtro: string): Q }>(
  consulta: Q,
  ids: readonly string[],
): Q {
  return [FILTRO_SEM_DETALHES_DO_MAPA, ...filtrosEventosSemInternas(ids)].reduce(
    (q, filtro) => q.or(filtro),
    consulta,
  );
}

/** As contas de uma lista de eventos. Linha sem conta não é uma pessoa. */
export function pessoasDe(linhas: readonly { user_id: string | null }[]): Set<string> {
  const pessoas = new Set<string>();
  for (const l of linhas) if (l.user_id) pessoas.add(l.user_id);
  return pessoas;
}

/** A linha cita uma conta interna em alguma das colunas? (indicações: quem indicou e o indicado) */
export function envolveInterna(
  linha: Readonly<Record<string, unknown>>,
  ids: readonly string[],
  colunas: readonly string[],
): boolean {
  const lista = new Set(ids);
  return colunas.some((c) => {
    const v = linha[c];
    return typeof v === "string" && lista.has(v);
  });
}

/** Frase curta para o subtítulo das telas que deixam essas contas de fora. */
export function notaInternas(i: Internas | null): string {
  if (!i) return "";
  if (!i.ok) return "contas internas e de teste incluídas (lista indisponível)";
  if (!i.ids.length) return "";
  return i.ids.length === 1
    ? "sem 1 conta interna ou de teste"
    : `sem as ${i.ids.length} contas internas e de teste`;
}

/** O subtítulo da tela, com a frase sobre as contas que ficaram de fora. */
export function comNota(subtitulo: string, i: Internas | null): string {
  const nota = notaInternas(i);
  return nota ? `${subtitulo} · ${nota}` : subtitulo;
}
