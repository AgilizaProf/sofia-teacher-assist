// Três atividades prontas para sugerir no primeiro acesso, conforme o mês do
// ano escolar e a etapa. A professora toca numa e a Sofia já monta.

export type SugestaoDoMes = {
  /** Título curto do cartão. */
  titulo: string;
  /** O pedido enviado à Sofia ("Atividade sobre …"). */
  tema: string;
};

type Item = SugestaoDoMes & {
  /** Versão para a Educação Infantil, quando o tema geral não serve. */
  ei?: SugestaoDoMes;
  /** Versão para 6º ao 9º ano, Ensino Médio e EJA, quando o tema geral não serve. */
  fim?: SugestaoDoMes;
};

const s = (titulo: string, tema: string): SugestaoDoMes => ({ titulo, tema });

const ACOLHIMENTO: Item = {
  ...s("Acolhimento e sondagem", "acolhimento da turma e sondagem diagnóstica do início do ano"),
  ei: s(
    "Semana de adaptação",
    "semana de adaptação: acolhimento, rotina e vínculo com as crianças",
  ),
};
const COMBINADOS: Item = s("Combinados da turma", "combinados da turma e regras de convivência");

/** Índice 0 = janeiro. Cada mês tem exatamente três itens. */
const POR_MES: Item[][] = [
  // Janeiro: preparação para o início do ano letivo.
  [
    ACOLHIMENTO,
    COMBINADOS,
    {
      ...s("Quem sou eu", "identidade e apresentação: quem sou eu"),
      ei: s("Meu nome, minha história", "meu nome e minha história"),
      fim: s("Metas para o ano", "projeto de vida e metas para o ano letivo"),
    },
  ],
  // Fevereiro
  [ACOLHIMENTO, COMBINADOS, s("Carnaval", "Carnaval: cultura, música e tradições do Brasil")],
  // Março
  [
    s("Dia Mundial da Água", "Dia Mundial da Água (22 de março) e o cuidado com a água"),
    {
      ...s("Dia da Mulher", "Dia Internacional da Mulher (8 de março): mulheres que inspiram"),
      ei: s("Mulheres que cuidam de mim", "as mulheres da minha família e da escola"),
    },
    {
      ...s("Sondagem de leitura e escrita", "sondagem diagnóstica de leitura e escrita"),
      ei: s("Rotina e autonomia", "rotina e autonomia das crianças"),
      fim: s("Avaliação diagnóstica", "avaliação diagnóstica de leitura e interpretação de texto"),
    },
  ],
  // Abril
  [
    {
      ...s(
        "Dia do Livro Infantil",
        "Dia Nacional do Livro Infantil (18 de abril) e Monteiro Lobato",
      ),
      fim: s("Clube de leitura", "clube de leitura e indicação de livros"),
    },
    s("Povos indígenas", "Dia dos Povos Indígenas (19 de abril): cultura e diversidade"),
    {
      ...s("Páscoa e partilha", "Páscoa: partilha e solidariedade"),
      fim: s("Tiradentes", "Tiradentes e a Inconfidência Mineira (21 de abril)"),
    },
  ],
  // Maio
  [
    {
      ...s("Dia das Mães", "Dia das Mães: quem cuida de mim"),
      fim: s("Abolição da escravatura", "13 de maio: abolição da escravatura e suas consequências"),
    },
    {
      ...s("Profissões", "Dia do Trabalho (1º de maio) e as profissões"),
      ei: s("O que eu quero ser", "profissões: o que eu quero ser quando crescer"),
    },
    s("Alimentação saudável", "alimentação saudável"),
  ],
  // Junho
  [
    s("Festa Junina", "Festa Junina: tradições, comidas e brincadeiras"),
    s("Meio Ambiente", "Dia Mundial do Meio Ambiente (5 de junho)"),
    {
      ...s("Avaliação do 1º semestre", "avaliação do 1º semestre"),
      ei: s("Inverno", "inverno: frio, roupas e cuidados"),
    },
  ],
  // Julho
  [
    {
      ...s("Revisão do semestre", "revisão do que a turma aprendeu no 1º semestre"),
      ei: s("Brincadeiras antigas", "brinquedos e brincadeiras antigas"),
    },
    {
      ...s("Recuperação", "recuperação: retomando o que ficou em aberto no semestre"),
      ei: s("Inverno", "inverno: frio, roupas e cuidados"),
    },
    {
      ...s("Volta às aulas", "volta às aulas do 2º semestre: acolhimento da turma"),
      ei: s("Acolhimento na volta", "acolhimento das crianças na volta das férias"),
    },
  ],
  // Agosto
  [
    s("Folclore", "Dia do Folclore (22 de agosto): lendas e cultura popular"),
    {
      ...s("Dia dos Pais", "Dia dos Pais: quem cuida de mim"),
      fim: s("Dia do Estudante", "Dia do Estudante (11 de agosto): ser estudante hoje"),
    },
    {
      ...s("Sondagem do 2º semestre", "sondagem diagnóstica do 2º semestre"),
      ei: s("Família", "família: quem mora comigo"),
    },
  ],
  // Setembro
  [
    {
      ...s("Independência do Brasil", "Independência do Brasil (7 de setembro)"),
      ei: s("Símbolos do Brasil", "símbolos do Brasil: bandeira e cores"),
    },
    {
      ...s("Primavera", "chegada da primavera: flores e natureza"),
      fim: s("Setembro Amarelo", "Setembro Amarelo: cuidar da saúde emocional e valorizar a vida"),
    },
    s("Semana do Trânsito", "Semana Nacional do Trânsito: segurança no trânsito"),
  ],
  // Outubro
  [
    {
      ...s("Dia das Crianças", "Dia das Crianças: brincar é um direito"),
      fim: s("ECA e direitos", "Estatuto da Criança e do Adolescente: direitos e deveres"),
    },
    s("Dia do Professor", "Dia do Professor (15 de outubro)"),
    s("Dia da Alimentação", "Dia Mundial da Alimentação (16 de outubro)"),
  ],
  // Novembro
  [
    s("Consciência Negra", "Dia da Consciência Negra (20 de novembro): cultura afro-brasileira"),
    {
      ...s("Proclamação da República", "Proclamação da República (15 de novembro)"),
      ei: s("Brinquedos e brincadeiras", "brinquedos e brincadeiras de várias culturas"),
    },
    {
      ...s("Revisão para as avaliações", "revisão para as avaliações finais"),
      ei: s("Meu corpo e minha saúde", "meu corpo e o cuidado com a saúde"),
    },
  ],
  // Dezembro
  [
    s("Natal e solidariedade", "Natal: solidariedade e tradições"),
    s("Retrospectiva do ano", "retrospectiva do ano: o que aprendemos"),
    {
      ...s("Revisão final", "revisão final do ano"),
      ei: s("Portfólio da turma", "encerramento do ano: portfólio e memórias da turma"),
    },
  ],
];

/** Mês de hoje em Brasília (0 = janeiro). */
export function mesEmBrasilia(agora = new Date()): number {
  const m = agora.toLocaleDateString("en-US", { timeZone: "America/Sao_Paulo", month: "numeric" });
  const n = Number(m) - 1;
  return n >= 0 && n <= 11 ? n : agora.getMonth();
}

/**
 * As três sugestões do mês para a etapa ("ed_infantil", "anos_iniciais",
 * "anos_finais", "ensino_medio", "eja" ou vazio).
 */
export function sugestoesDoMes(mes: number, etapa: string): SugestaoDoMes[] {
  const lista = POR_MES[((mes % 12) + 12) % 12];
  const grupo =
    etapa === "ed_infantil" ? "ei" : /^(anos_finais|ensino_medio|eja)$/.test(etapa) ? "fim" : "";
  return lista.map((it) => {
    const v = (grupo && it[grupo]) || it;
    return { titulo: v.titulo, tema: v.tema };
  });
}

/**
 * Aviso que vai para a Sofia dentro do "[Contexto: …]", que a professora não vê:
 * ela tocou numa atividade pronta, então a resposta é a atividade, não uma pergunta.
 */
export const PEDIDO_PRONTO =
  "Atividade pronta escolhida no primeiro acesso: entregue agora, sem perguntas";

/**
 * O pedido de uma sugestão: "texto" aparece na conversa e "envio" vai para a
 * Sofia. Com a turma do cadastro, o envio leva o ano e o aviso de entregar na
 * hora; sem turma, a Sofia ainda precisa perguntar o ano.
 */
export function pedidoDaSugestao(
  tema: string,
  turma: string,
  ano: string,
): { texto: string; envio: string } {
  const texto = `Atividade sobre ${tema}`;
  // Colchetes no nome da turma fechariam o bloco de contexto antes da hora.
  const nome = turma.replace(/[[\]]/g, "").trim();
  if (!nome) return { texto, envio: texto };
  const serie = ano.replace(/[[\]]/g, "").trim();
  return {
    texto,
    envio: `${texto}\n\n[Contexto: Turma: ${nome}${serie ? ` (${serie})` : ""} · ${PEDIDO_PRONTO}]`,
  };
}
