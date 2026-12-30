// PEIs escritos pela Sofia e salvos (tabela pei_pdi), vistos por aluno.
// A página PEI / PDI abre um aluno de cada vez: estas funções dizem o que é
// de cada aluno, para o PEI de um nunca aparecer dentro de outro.

export type PeiSalvoRef = { aluno_client_id: string; bimestre: string; versao: number };

/** PEIs salvos do aluno acessado, na ordem em que vieram (mais novo primeiro). */
export function peisDoAluno<T extends PeiSalvoRef>(salvos: T[], alunoId: string): T[] {
  if (!alunoId) return [];
  return salvos.filter((p) => p.aluno_client_id === alunoId);
}

/** O PEI salvo mais novo de cada aluno (as linhas vêm do mais novo ao mais antigo). */
export function peiMaisNovoPorAluno<T extends PeiSalvoRef>(salvos: T[]): Map<string, T> {
  const maisNovo = new Map<string, T>();
  for (const p of salvos) if (!maisNovo.has(p.aluno_client_id)) maisNovo.set(p.aluno_client_id, p);
  return maisNovo;
}

/** Quantos PEIs salvos cada aluno tem. */
export function contarPeisPorAluno<T extends PeiSalvoRef>(salvos: T[]): Map<string, number> {
  const conta = new Map<string, number>();
  for (const p of salvos) conta.set(p.aluno_client_id, (conta.get(p.aluno_client_id) ?? 0) + 1);
  return conta;
}

/** PEIs salvos de alunos que não estão mais na lista. */
export function peisSemAluno<T extends PeiSalvoRef>(
  salvos: T[],
  alunos: Array<{ id: string }>,
): T[] {
  const ids = new Set(alunos.map((a) => a.id));
  return salvos.filter((p) => !ids.has(p.aluno_client_id));
}

/** Número da próxima versão do PEI de um aluno num período. */
export function proximaVersao<T extends PeiSalvoRef>(
  salvos: T[],
  alunoId: string,
  bimestre: string,
): number {
  return (
    salvos
      .filter((p) => p.aluno_client_id === alunoId && p.bimestre === bimestre)
      .reduce((maior, p) => Math.max(maior, p.versao), 0) + 1
  );
}

/** Alunos que saíram da lista mas ainda têm PEI salvo, com o nome que ficou no PEI mais novo. */
export function exAlunosComPei<T extends PeiSalvoRef & { aluno_nome: string }>(
  salvos: T[],
  alunos: Array<{ id: string }>,
): Array<{ id: string; name: string; quantos: number }> {
  const porAluno = new Map<string, { id: string; name: string; quantos: number }>();
  for (const p of peisSemAluno(salvos, alunos)) {
    const ja = porAluno.get(p.aluno_client_id);
    if (ja) ja.quantos += 1;
    else porAluno.set(p.aluno_client_id, { id: p.aluno_client_id, name: p.aluno_nome, quantos: 1 });
  }
  return [...porAluno.values()];
}
