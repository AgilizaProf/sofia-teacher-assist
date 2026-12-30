// O recado que a Sofia dá ao abrir a ficha de um aluno da Inclusão (sem tela).
//
// O PEI é medido aqui do mesmo jeito que no topo da ficha ("PEI em construção
// (3 de 8)"): pelas partes que a professora escreveu.

export type SituacaoDoPei = "nao_criado" | "rascunho" | "completo";

/**
 * O que a Sofia fica sabendo sobre o PEI do aluno que está aberto. Um PEI que
 * ela mesma escreveu e a professora salvou (página PEI / PDI) conta como pronto.
 */
export function situacaoDoPei(partes: number, total: number, daSofia = false): SituacaoDoPei {
  if (daSofia) return "completo";
  if (partes <= 0) return "nao_criado";
  return partes >= total ? "completo" : "rascunho";
}

export type SugestaoDaSofia = { message: string; actionLabel: string; actionPrompt: string };

export function sugestaoDaSofiaParaOAluno(e: {
  nome: string;
  diag?: string;
  cid?: string;
  proxima?: { minutos_ate: number; disciplina: string; bncc_codigo?: string | null } | null;
  eixosFeitos: number;
  eixosTotal: number;
  peiPartes: number;
  peiTotal: number;
}): SugestaoDaSofia {
  const primeiroNome = e.nome.split(" ")[0];
  const comDiag = `${e.nome}${e.diag ? ` (${e.diag})` : ""}`;
  const anamCompleta = e.eixosTotal > 0 && e.eixosFeitos >= e.eixosTotal;
  const peiCompleto = e.peiPartes >= e.peiTotal;
  const adaptar = {
    actionLabel: `Adaptar para ${primeiroNome}`,
    actionPrompt: `Adapte uma atividade para ${comDiag}.`,
  };

  if (e.proxima && e.proxima.minutos_ate <= 180) {
    return {
      message: `Tô vendo o perfil do(a) ${primeiroNome}. Próxima aula em ${e.proxima.minutos_ate}min (${e.proxima.disciplina}). Adapto agora?`,
      actionLabel: adaptar.actionLabel,
      actionPrompt: `Adapte a aula de ${e.proxima.disciplina} (${e.proxima.bncc_codigo || "BNCC"}) para ${comDiag}. Sugira 3 ajustes práticos com tempo estimado.`,
    };
  }
  if (anamCompleta && peiCompleto) {
    return {
      ...adaptar,
      message: `Perfil do(a) ${primeiroNome} está completo (Anamnese e PEI ${e.peiTotal}/${e.peiTotal}). Quer que eu gere uma adaptação para a próxima aula?`,
      actionLabel: "Sugerir adaptação",
    };
  }
  if (peiCompleto) {
    return {
      message: `PEI do(a) ${primeiroNome} está pronto. Falta concluir a Anamnese (${e.eixosFeitos}/${e.eixosTotal}) para refinar as adaptações. Continuamos?`,
      actionLabel: "Continuar Anamnese",
      actionPrompt: `Vamos continuar a Anamnese de ${e.nome} do ponto onde paramos.`,
    };
  }
  if (anamCompleta) {
    const faltam = e.peiTotal - e.peiPartes;
    return {
      message: `Anamnese do(a) ${primeiroNome} concluída. ${faltam === 1 ? "Falta 1 parte" : `Faltam ${faltam} partes`} do PEI — vamos formalizar agora?`,
      actionLabel: "Abrir PEI",
      actionPrompt: `Vamos preencher as partes restantes do PEI de ${e.nome}.`,
    };
  }
  if (e.eixosFeitos >= 4) {
    return {
      ...adaptar,
      message: `Já dá pra eu sugerir uma adaptação simples pra próxima aula do(a) ${primeiroNome}. Continuar Anamnese ou gerar adaptação agora?`,
      actionLabel: "Sugerir adaptação",
    };
  }
  const cid = e.cid && e.cid !== "nao_informado" ? e.cid : "";
  return {
    message: `Tô vendo o perfil do(a) ${primeiroNome}. ${e.diag || "perfil singular"}${cid ? ` (${cid})` : ""} e apoio AEE/mediadora se houver já é boa base. Pra eu sugerir adaptações reais preciso da Anamnese — 8 minutos guiados. Topa?`,
    actionLabel: "Começar Anamnese",
    actionPrompt: `Vamos começar a Anamnese de ${e.nome}, eixo por eixo.`,
  };
}
