// Contas e textos da ficha do aluno na Inclusão (sem tela e sem banco).
//
// A ficha mostra os dados do aluno numa linha só e um único "próximo passo"
// (anamnese, depois PEI, depois registros). O cartão da lista usa as mesmas
// contas, para não depender de a professora apertar "Salvar".

export type AlunoDaFicha = {
  age?: string;
  anoEscolar?: string;
  turma?: string;
  cid?: string;
  aee?: string;
};

const semMarca = (texto: string) =>
  texto.toLowerCase().replace(/[º°ª]/g, "").replace(/\s+/g, " ").trim();

/** "3º Ano EF" → "3 ano": o pedaço que a turma ("3º ano A") costuma repetir. */
const anoSemEtapa = (ano: string) => semMarca(ano).replace(/ (ef|em)$/, "");

/** Idade, ano, turma, CID e AEE numa linha só, sem repetir e sem campo vazio. */
export function linhaDoAluno(a: AlunoDaFicha): string {
  const idade = (a.age || "").trim();
  const ano = (a.anoEscolar || "").trim();
  const turma = (a.turma || "").trim();
  const temTurma = turma !== "" && turma !== "Sem turma";
  const turmaDizOAno = temTurma && ano !== "" && semMarca(turma).includes(anoSemEtapa(ano));
  const partes = [
    idade && idade !== "—" ? idade : "",
    turmaDizOAno ? "" : ano,
    temTurma ? `Turma ${turma}` : "",
    (a.cid || "").trim(),
    (a.aee || "").trim(),
  ].filter(Boolean);
  return partes.length > 0 ? partes.join(" · ") : "Sem turma";
}

export type Etapa = "anamnese" | "pei" | "registros";
export type PassoDaFicha = {
  etapa: Etapa;
  nome: string;
  detalhe: string;
  estado: "feito" | "agora" | "depois";
};
export type ProximoPasso = {
  etapa: Etapa;
  titulo: string;
  texto: string;
  botao: string;
  passos: PassoDaFicha[];
};

/**
 * O próximo passo da ficha: a primeira etapa que ainda não está completa.
 * `peiPartes` é quantas das partes do PEI têm algo escrito pela professora
 * (a mesma conta do aviso "PEI em construção (3 de 8)" do topo da ficha).
 */
export function proximoPasso(e: {
  nome: string;
  eixosFeitos: number;
  eixosTotal: number;
  peiPartes: number;
  peiTotal: number;
  /** A Sofia já escreveu um PEI deste aluno e a professora salvou (página PEI / PDI). */
  peiDaSofia?: boolean;
  registros: number;
}): ProximoPasso {
  const anamCompleta = e.eixosTotal > 0 && e.eixosFeitos >= e.eixosTotal;
  const peiDaFichaCompleto = e.peiTotal > 0 && e.peiPartes >= e.peiTotal;
  const peiCompleto = peiDaFichaCompleto || !!e.peiDaSofia;
  const etapa: Etapa = !anamCompleta ? "anamnese" : !peiCompleto ? "pei" : "registros";
  const estado = (qual: Etapa, feito: boolean): PassoDaFicha["estado"] =>
    feito ? "feito" : qual === etapa ? "agora" : "depois";

  const passos: PassoDaFicha[] = [
    {
      etapa: "anamnese",
      nome: "Anamnese",
      detalhe: anamCompleta
        ? "Completa"
        : e.eixosFeitos > 0
          ? `${e.eixosFeitos} de ${e.eixosTotal} respondidas`
          : `0 de ${e.eixosTotal} respondidas · uns 10 minutos`,
      estado: estado("anamnese", anamCompleta),
    },
    {
      etapa: "pei",
      nome: "PEI",
      detalhe: peiDaFichaCompleto
        ? "Completo"
        : e.peiDaSofia
          ? "Escrito com a Sofia"
          : e.peiPartes > 0
            ? `${e.peiPartes} de ${e.peiTotal} partes`
            : "A Sofia escreve, você revisa",
      estado: estado("pei", peiCompleto),
    },
    {
      etapa: "registros",
      nome: "Registros",
      detalhe:
        e.registros > 0
          ? `${e.registros} registro${e.registros === 1 ? "" : "s"}`
          : "Anote o que acontece nas aulas",
      estado: estado("registros", false),
    },
  ];

  if (etapa === "anamnese") {
    if (e.eixosFeitos === 0) {
      return {
        etapa,
        titulo: `Próximo passo: conhecer ${e.nome}`,
        texto: `Responda a anamnese. Com ela, a Sofia escreve o PEI e sugere adaptações para ${e.nome}.`,
        botao: "Começar a anamnese",
        passos,
      };
    }
    const faltam = e.eixosTotal - e.eixosFeitos;
    return {
      etapa,
      titulo: "Próximo passo: terminar a anamnese",
      texto: `${faltam === 1 ? "Falta 1" : `Faltam ${faltam}`} das ${e.eixosTotal} partes. Com a anamnese completa, a Sofia adapta melhor as aulas de ${e.nome}.`,
      botao: "Continuar a anamnese",
      passos,
    };
  }
  if (etapa === "pei") {
    if (e.peiPartes === 0) {
      return {
        etapa,
        titulo: `Próximo passo: o PEI de ${e.nome}`,
        texto:
          "A anamnese está completa. Agora é a vez do PEI: a Sofia escreve com você e você revisa.",
        botao: "Abrir o PEI",
        passos,
      };
    }
    return {
      etapa,
      titulo: "Próximo passo: terminar o PEI",
      texto: `O PEI tem ${e.peiPartes} de ${e.peiTotal} partes preenchidas. Falta pouco para ficar completo.`,
      botao: "Continuar o PEI",
      passos,
    };
  }
  return {
    etapa,
    titulo: "Próximo passo: registrar as aulas",
    texto: `A anamnese e o PEI estão completos. Anote o que acontece nas aulas para acompanhar a evolução de ${e.nome}.`,
    botao: "Novo registro",
    passos,
  };
}

/** O PEI mais novo que a Sofia escreveu para o aluno e a professora salvou (página PEI / PDI). */
export type PeiDaSofia = { bimestre: string; versao: number; gerado_em?: string | null };

export type PeiNaFicha = {
  /** Há PEI pronto: as partes da ficha todas preenchidas ou um PEI escrito com a Sofia. */
  pronto: boolean;
  /** O aviso do topo da ficha (nada quando o aluno ainda não tem PEI). */
  aviso: { texto: string; quando: string; tom: "ok" | "andamento" } | null;
  /** As linhas de situação da aba PEI. */
  situacao: string[];
};

const diaDoMes = (quando?: string | null): string => {
  const d = quando ? new Date(quando) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("pt-BR") : "";
};

/**
 * Como o PEI do aluno aparece na ficha. Existem dois: o que a professora
 * preenche na própria ficha (em partes) e o que a Sofia escreve na página
 * PEI / PDI. Os dois contam, para a ficha não dizer que falta um PEI que existe.
 */
export function peiNaFicha(e: {
  partes: number;
  total: number;
  atualizadoEm?: string | null;
  daSofia?: PeiDaSofia | null;
}): PeiNaFicha {
  const completo = e.total > 0 && e.partes >= e.total;
  const atualizado = e.partes > 0 ? diaDoMes(e.atualizadoEm) : "";
  const quandoDaFicha = atualizado ? `atualizado em ${atualizado}` : "";
  const salvo = e.daSofia ? diaDoMes(e.daSofia.gerado_em) : "";
  const quandoDaSofia = salvo ? `salvo em ${salvo}` : "";
  const comQuando = (texto: string, quando: string) => (quando ? `${texto} · ${quando}` : texto);

  const situacao: string[] = [];
  if (e.partes > 0) {
    situacao.push(
      comQuando(
        completo ? "Completo" : `Em construção: ${e.partes} de ${e.total} partes preenchidas`,
        quandoDaFicha,
      ),
    );
  }
  if (e.daSofia) {
    situacao.push(
      comQuando(
        `Escrito com a Sofia: ${e.daSofia.bimestre} · versão ${e.daSofia.versao}`,
        quandoDaSofia,
      ),
    );
  }
  if (situacao.length === 0) situacao.push("Ainda não começado");

  const aviso: PeiNaFicha["aviso"] = completo
    ? { texto: "PEI completo", quando: quandoDaFicha, tom: "ok" }
    : e.daSofia
      ? { texto: "PEI escrito com a Sofia", quando: quandoDaSofia, tom: "ok" }
      : e.partes > 0
        ? {
            texto: `PEI em construção (${e.partes} de ${e.total})`,
            quando: quandoDaFicha,
            tom: "andamento",
          }
        : null;
  return { pronto: completo || !!e.daSofia, aviso, situacao };
}

export type EixoDaAnamnese = { items: Array<{ s: string }>; obs?: string };

/** Eixos da anamnese com pelo menos uma marcação ou uma observação escrita. */
export function eixosPreenchidos(eixos: EixoDaAnamnese[] | null | undefined): number {
  return (eixos ?? []).filter(
    (e) => e.items.some((i) => i.s !== "naoObservado") || !!(e.obs && e.obs.trim()),
  ).length;
}

/**
 * "1/14" do cartão do aluno. Vem da anamnese que está neste aparelho; sem ela,
 * vale o número guardado no cadastro do aluno.
 */
export function anamneseDoCartao(
  eixos: EixoDaAnamnese[] | null | undefined,
  guardado: string,
): string {
  if (!eixos || eixos.length === 0) return guardado || "0/14";
  return `${eixosPreenchidos(eixos)}/${eixos.length}`;
}

/**
 * "Concluído" cobre os dois vocabulários de status que circulam no app:
 * a_fazer/em_construcao/realizado (painel) e nao_iniciado/em_andamento/atingido (modelo antigo).
 */
export function objetivoConcluido(status: string): boolean {
  return status === "realizado" || status === "atingido";
}

export type ObjetivosDoCartao = { trend: string; trendTone: "ok" | "warn" | "muted" };

/**
 * "1/3" dos objetivos do PEI no cartão do aluno. `status` traz a situação de
 * cada objetivo do PEI deste aparelho; `null` quer dizer que o PEI não está
 * aqui, e então vale o que está guardado no cadastro do aluno.
 */
export function objetivosDoCartao(
  status: string[] | null,
  guardado: ObjetivosDoCartao,
): ObjetivosDoCartao {
  if (status === null) return { trend: guardado.trend, trendTone: guardado.trendTone };
  if (status.length === 0) return { trend: "—", trendTone: "muted" };
  const feitos = status.filter(objetivoConcluido).length;
  return {
    trend: `${feitos}/${status.length}`,
    trendTone: feitos / status.length >= 0.5 ? "ok" : "warn",
  };
}
