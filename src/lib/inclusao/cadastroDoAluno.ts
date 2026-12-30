// O cadastro do aluno na Inclusão (sem tela e sem banco).
//
// A lista de alunos é uma só para o app inteiro: o aluno da turma que não é da
// Inclusão fica marcado com pcd "nao". Estas funções dizem quem o cadastro da
// Inclusão já conhece e o que muda no aluno que entra ou sai da Inclusão.

export type AlunoDoCadastro = { id: string; name: string; turma?: string; pcd?: string };

export type QuemJaExiste<T> =
  | { tipo: "ninguem" }
  /** Está na lista da turma, fora da Inclusão: o cadastro traz esse aluno, sem criar outro. */
  | { tipo: "na_turma"; aluno: T }
  /** Já existe com esse nome e essa turma e não pode ser cadastrado de novo. */
  | { tipo: "repetido"; aluno: T };

const igual = (texto: string) => texto.trim().toLowerCase().replace(/\s+/g, " ");
const turmaDe = (turma?: string | null) => igual(turma || "") || igual("Sem turma");

/** O aluno está só na lista da turma (marcado como sem deficiência). */
export function foraDaInclusao(a: { pcd?: string | null }): boolean {
  return (a.pcd ?? "").toString().trim().toLowerCase() === "nao";
}

/**
 * Quem já existe com o nome (e a turma) que a professora digitou no cadastro.
 * Sem turma digitada, o aluno da turma só é reconhecido quando é o único com
 * esse nome; com dois iguais, não dá para saber qual é.
 */
export function quemJaExiste<T extends AlunoDoCadastro>(
  alunos: T[],
  nome: string,
  turma: string,
  editandoId?: string | null,
): QuemJaExiste<T> {
  const mesmoNome = alunos.filter((a) => a.id !== editandoId && igual(a.name) === igual(nome));
  const exato = mesmoNome.find((a) => turmaDe(a.turma) === turmaDe(turma));
  if (exato) {
    return !editandoId && foraDaInclusao(exato)
      ? { tipo: "na_turma", aluno: exato }
      : { tipo: "repetido", aluno: exato };
  }
  if (!editandoId && !turma.trim() && mesmoNome.length === 1 && foraDaInclusao(mesmoNome[0])) {
    return { tipo: "na_turma", aluno: mesmoNome[0] };
  }
  return { tipo: "ninguem" };
}

/**
 * O que muda no aluno da turma que entra na Inclusão: recebe o diagnóstico, os
 * CIDs e o AEE do cadastro e perde a marca de sem deficiência. O nome e a turma
 * ficam como estão, e o ano escolar só muda se foi informado.
 */
export function paraTrazerParaAInclusao(doCadastro: {
  anoEscolar?: string;
  diag: string;
  cid: string;
  cids: string[];
  aee: string;
}) {
  const { anoEscolar, diag, cid, cids, aee } = doCadastro;
  return { ...(anoEscolar ? { anoEscolar } : {}), diag, cid, cids, aee, pcd: "" };
}

/**
 * O que muda no aluno que sai da Inclusão: volta a ser só aluno da turma, sem
 * diagnóstico, CID e AEE. A ficha dele (anamnese, PEI, registros) não é mexida.
 */
export function paraTirarDaInclusao() {
  return { pcd: "nao", diag: "", cid: "", cids: [] as string[], aee: "" };
}

/** O que está guardado por aluno, sem o que é de um deles (para apagar a ficha). */
export function semOAluno<T>(porAluno: Record<string, T>, alunoId: string): Record<string, T> {
  if (!(alunoId in porAluno)) return porAluno;
  const resto = { ...porAluno };
  delete resto[alunoId];
  return resto;
}
