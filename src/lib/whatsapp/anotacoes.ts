// Anotações que a professora mandou pelo WhatsApp e que já estão guardadas
// (status "confirmado"). É daqui que a ficha do aluno, o parecer e o PEI leem,
// para uma coisa puxar a outra: escreveu no celular, aparece nos documentos.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export * from "./anotacoesPuras";
import {
  comoAnotacao,
  ehDaTurma,
  ehPedido,
  type AnotacaoCelular,
  type Linha,
} from "./anotacoesPuras";

function useEntradasGuardadas(): Linha[] {
  const [linhas, setLinhas] = useState<Linha[]>([]);
  useEffect(() => {
    let vivo = true;
    const carregar = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) return;
        const { data, error } = await supabase
          .from("whatsapp_entradas")
          .select("id, recebido_em, texto, aluno_id, aluno_nome, destino_final, payload")
          .eq("user_id", session.user.id)
          .eq("status", "confirmado")
          .order("recebido_em", { ascending: false })
          .limit(500);
        if (error || !vivo) return;
        setLinhas((data ?? []) as Linha[]);
      } catch {
        // segue sem as anotações
      }
    };
    void carregar();
    const deNovo = () => void carregar();
    window.addEventListener("aprof:wa-entradas", deNovo);
    return () => {
      vivo = false;
      window.removeEventListener("aprof:wa-entradas", deNovo);
    };
  }, []);
  return linhas;
}

/**
 * Anotações guardadas sobre alunos. Sem login, sem internet ou sem a tabela
 * no banco, devolve lista vazia e o app segue como antes.
 */
export function useAnotacoesCelular(): AnotacaoCelular[] {
  const linhas = useEntradasGuardadas();
  return useMemo(
    () =>
      linhas.filter((l) => !ehPedido(l.payload) && (l.aluno_id || l.aluno_nome)).map(comoAnotacao),
    [linhas],
  );
}

/** Anotações guardadas da turma (sem aluno), para o Diário de bordo. */
export function useAnotacoesDaTurma(): AnotacaoCelular[] {
  const linhas = useEntradasGuardadas();
  return useMemo(() => linhas.filter(ehDaTurma).map(comoAnotacao), [linhas]);
}

/** Tira do diário uma anotação que veio do WhatsApp (id "wa:<uuid>"). */
export async function apagarAnotacaoDoWhatsapp(idDoDiario: string): Promise<boolean> {
  const { error } = await supabase
    .from("whatsapp_entradas")
    .update({ status: "descartado" })
    .eq("id", idDoDiario.replace(/^wa:/, ""));
  if (error) return false;
  window.dispatchEvent(new Event("aprof:wa-entradas"));
  return true;
}

/**
 * Tira de uma vez várias anotações que vieram do WhatsApp (ids sem o "wa:"),
 * por exemplo as de um aluno que foi apagado. Sem anotações, não faz nada.
 */
export async function descartarAnotacoesDoWhatsapp(ids: string[]): Promise<boolean> {
  if (ids.length === 0) return true;
  const { error } = await supabase
    .from("whatsapp_entradas")
    .update({ status: "descartado" })
    .in("id", ids);
  if (error) return false;
  window.dispatchEvent(new Event("aprof:wa-entradas"));
  return true;
}
