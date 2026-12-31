// PEIs que a Sofia escreveu e a professora salvou na página PEI / PDI (tabela
// pei_pdi), lidos pela ficha do aluno na Inclusão.
import { supabase } from "@/integrations/supabase/client";
import type { LinhaPeiPdi } from "@/lib/pei/resumoPeiPdi";

/** O que a ficha mostra de um PEI salvo, sem o texto dele. */
export type PeiDaSofiaSalvo = {
  aluno_client_id: string;
  bimestre: string;
  versao: number;
  gerado_em: string;
};

/** O PEI de um aluno com o texto que vai para a Sofia (relatório e aula adaptada). */
export type PeiDaSofiaComTexto = LinhaPeiPdi & { gerado_em: string };

/** Os PEIs salvos de todos os alunos, do mais novo ao mais antigo, sem o texto. */
export async function listarPeisDaSofia(): Promise<PeiDaSofiaSalvo[]> {
  const { data, error } = await supabase
    .from("pei_pdi")
    .select("aluno_client_id,bimestre,versao,gerado_em")
    .order("gerado_em", { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data ?? []) as PeiDaSofiaSalvo[];
}

/** O PEI mais novo de um aluno, com o texto. Devolve nada quando ele não tem PEI salvo. */
export async function lerPeiDaSofia(alunoId: string): Promise<PeiDaSofiaComTexto | null> {
  const { data, error } = await supabase
    .from("pei_pdi")
    .select(
      "aluno_client_id,aluno_nome,bimestre,objetivos_longo,objetivos_curto,estrategias,avaliacao,gerado_em",
    )
    .eq("aluno_client_id", alunoId)
    .order("gerado_em", { ascending: false })
    .limit(1);
  if (error) throw error;
  return ((data ?? [])[0] as PeiDaSofiaComTexto | undefined) ?? null;
}
