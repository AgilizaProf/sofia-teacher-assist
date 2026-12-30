// Corrigir e excluir registros da ficha do aluno (sem tela e sem banco).
//
// Os registros ficam guardados por aluno. Os que a professora mandou pelo
// WhatsApp aparecem na mesma lista, mas são guardados em outro lugar.

type Registro = { id: string; body: string };

/** O registro veio de uma anotação mandada pelo WhatsApp. */
export function veioDoWhatsapp(r: { id: string }): boolean {
  return r.id.startsWith("wa:");
}

/** Os registros com o texto de um deles corrigido. Correção sem texto não vale. */
export function corrigirRegistro<T extends Registro>(
  todos: Record<string, T[]>,
  alunoId: string,
  id: string,
  texto: string,
): Record<string, T[]> {
  const corrigido = texto.trim();
  const doAluno = todos[alunoId];
  if (!corrigido || !doAluno?.some((r) => r.id === id)) return todos;
  return {
    ...todos,
    [alunoId]: doAluno.map((r) => (r.id === id ? { ...r, body: corrigido } : r)),
  };
}

/** Os registros sem um deles. */
export function excluirRegistro<T extends Registro>(
  todos: Record<string, T[]>,
  alunoId: string,
  id: string,
): Record<string, T[]> {
  const doAluno = todos[alunoId];
  if (!doAluno?.some((r) => r.id === id)) return todos;
  return { ...todos, [alunoId]: doAluno.filter((r) => r.id !== id) };
}
