// Rubrica BNCC dos pareceres (Pareceres > Avaliar BNCC): status, Campos de
// Experiência da Educação Infantil e habilidades por ano. Antes ficava dentro
// de src/pages/Relatorios.tsx; aqui é usado também na montagem do parecer
// pedido pelo WhatsApp (pedidoDoParecer.ts).
import { isEducacaoInfantilGrade } from "@/lib/turmaGrade";
import { inferirNivelEnsino } from "@/lib/sofia/nivelEnsino";

// Status BNCC clicáveis
export type BnccStatus = "no" | "na" | "ed" | "co"; // não observada / não alcançada / em desenvolvimento / consolidada
export const BNCC_STATUS: Array<{
  k: BnccStatus;
  label: string;
  short: string;
  color: string;
  bg: string;
}> = [
  { k: "no", label: "Não observada", short: "NO", color: "#6B7280", bg: "#F3F4F6" },
  { k: "na", label: "Não alcançada", short: "NA", color: "#DC2626", bg: "#FDECEC" },
  { k: "ed", label: "Em desenvolvimento", short: "ED", color: "#E9A23B", bg: "#FCF1DC" },
  { k: "co", label: "Consolidada", short: "CO", color: "#16A36B", bg: "#E7F6EE" },
];
// Mesma chave, rótulos adequados à Educação Infantil (sem linguagem comparativa/capacitista).
export const BNCC_STATUS_EI: Array<{
  k: BnccStatus;
  label: string;
  short: string;
  color: string;
  bg: string;
}> = [
  { k: "no", label: "Não observada", short: "NO", color: "#6B7280", bg: "#F3F4F6" },
  { k: "na", label: "Em construção", short: "EC", color: "#6E5BE6", bg: "#EDEAFE" },
  { k: "ed", label: "Desenvolvendo", short: "DE", color: "#E9A23B", bg: "#FCF1DC" },
  { k: "co", label: "Consolidado", short: "CO", color: "#16A36B", bg: "#E7F6EE" },
];

// ===== Educação Infantil — Campos de Experiência + Direitos de Aprendizagem (BNCC) =====
export const EI_CAMPOS_EXPERIENCIA: BnccArea[] = [
  {
    area: "O eu, o outro e o nós",
    comps: [
      "Conviver com colegas e adultos respeitando diferenças",
      "Brincar em grupo e participar de combinados coletivos",
      "Expressar sentimentos, necessidades e opiniões",
      "Demonstrar autonomia nas rotinas do dia a dia",
    ],
  },
  {
    area: "Corpo, gestos e movimentos",
    comps: [
      "Explorar movimentos corporais em brincadeiras e jogos",
      "Desenvolver coordenação motora ampla e fina",
      "Cuidar do próprio corpo e da higiene com apoio",
      "Vivenciar diferentes ritmos, sons e expressões corporais",
    ],
  },
  {
    area: "Traços, sons, cores e formas",
    comps: [
      "Explorar materiais artísticos e produções gráficas",
      "Apreciar e produzir música, dança e teatro",
      "Manifestar curiosidade por cores, formas e texturas",
    ],
  },
  {
    area: "Escuta, fala, pensamento e imaginação",
    comps: [
      "Participar de rodas de conversa e narrativas",
      "Demonstrar interesse por livros, histórias e leitura compartilhada",
      "Expressar ideias por meio da oralidade e do faz de conta",
      "Reconhecer letras do próprio nome e da turma",
    ],
  },
  {
    area: "Espaços, tempos, quantidades, relações e transformações",
    comps: [
      "Explorar elementos da natureza e fenômenos do cotidiano",
      "Estabelecer relações de quantidade, ordem e medida",
      "Reconhecer rotinas, sequências e marcações de tempo",
      "Investigar causas e transformações com curiosidade",
    ],
  },
];

export const EI_DIREITOS_APRENDIZAGEM =
  "Conviver · Brincar · Participar · Explorar · Expressar · Conhecer-se";

export type BnccArea = { area: string; comps: string[] };
// Comportamento e socialização — avaliado para todos os alunos, mesmo padrão das demais áreas
export const BNCC_SOCIO: string[] = [
  "Autonomia e responsabilidade nas tarefas",
  "Cooperação e respeito nas relações",
  "Autorregulação e persistência diante de desafios",
  "Cumprimento de combinados e regras de convivência",
  "Participação em atividades coletivas e trabalhos em grupo",
  "Resolução de conflitos pelo diálogo",
];
// Inclusão (PEI) — adicionado apenas para alunos PCD, mesmo padrão das demais áreas
export const BNCC_INCLUSAO: string[] = [
  "Resposta às adaptações curriculares e recursos de acessibilidade",
  "Comunicação e expressão de necessidades",
  "Autonomia nas atividades da rotina escolar",
  "Interação social e vínculo com colegas",
  "Regulação emocional e tolerância à frustração",
  "Progresso em relação às metas do PEI",
];

// Habilidades BNCC por ano de escolaridade (Ensino Fundamental).
// Resumos didáticos por ano — mantidos curtos pra interface.
export const BNCC_BY_YEAR: Record<string, BnccArea[]> = {
  "1": [
    {
      area: "Língua Portuguesa",
      comps: [
        "Reconhecer letras, sílabas e sons",
        "Ler palavras e frases curtas",
        "Escrever o próprio nome e palavras simples",
        "Participar de rodas de conversa",
      ],
    },
    {
      area: "Matemática",
      comps: [
        "Contar, ler e escrever números até 100",
        "Adição e subtração com material concreto",
        "Identificar formas geométricas básicas",
        "Comparar grandezas (maior/menor)",
      ],
    },
    {
      area: "Ciências",
      comps: [
        "Observar plantas, animais e fenômenos do dia a dia",
        "Reconhecer partes do corpo e cuidados de higiene",
      ],
    },
    {
      area: "Humanas (História/Geografia)",
      comps: ["Reconhecer-se na família e na escola", "Identificar lugares de vivência"],
    },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "2": [
    {
      area: "Língua Portuguesa",
      comps: [
        "Ler frases e pequenos textos com fluência inicial",
        "Escrever frases com coerência ortográfica básica",
        "Compreender textos lidos pela professora",
        "Relatar experiências oralmente",
      ],
    },
    {
      area: "Matemática",
      comps: [
        "Números até 1000 e valor posicional",
        "Adição e subtração com reagrupamento",
        "Medidas de tempo, comprimento e massa",
        "Sólidos e figuras planas",
      ],
    },
    {
      area: "Ciências",
      comps: ["Ciclo de vida de plantas e animais", "Materiais e suas propriedades"],
    },
    {
      area: "Humanas (História/Geografia)",
      comps: ["Comunidade, bairro e regras de convivência", "Linha do tempo pessoal e familiar"],
    },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "3": [
    {
      area: "Língua Portuguesa",
      comps: [
        "Leitura fluente de textos curtos",
        "Produção de textos narrativos simples",
        "Ortografia regular e pontuação básica",
        "Oralidade em apresentações curtas",
      ],
    },
    {
      area: "Matemática",
      comps: [
        "Multiplicação e divisão (ideias iniciais)",
        "Resolução de problemas em uma operação",
        "Frações como parte do todo (intuição)",
        "Leitura de tabelas e gráficos simples",
      ],
    },
    {
      area: "Ciências",
      comps: ["Sistema solar e ambiente terrestre", "Saúde, alimentação e higiene"],
    },
    {
      area: "Humanas (História/Geografia)",
      comps: ["Município, paisagem e mobilidade", "Marcadores de tempo (calendário, gerações)"],
    },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "4": [
    {
      area: "Língua Portuguesa",
      comps: [
        "Compreensão de textos informativos",
        "Produção de relatos e cartas",
        "Ortografia: regras contextuais",
        "Argumentação oral em debates",
      ],
    },
    {
      area: "Matemática",
      comps: [
        "Operações com números naturais (até milhar)",
        "Frações e decimais (introdução)",
        "Perímetro, área e medidas",
        "Probabilidade e leitura de gráficos",
      ],
    },
    {
      area: "Ciências",
      comps: ["Cadeia alimentar e ecossistemas", "Ciclo da água e estados físicos"],
    },
    {
      area: "Humanas (História/Geografia)",
      comps: ["Estado, regiões do Brasil e diversidade", "Patrimônio cultural"],
    },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "5": [
    {
      area: "Língua Portuguesa",
      comps: [
        "Leitura crítica e inferência",
        "Produção de textos com coesão e revisão",
        "Análise linguística (classes de palavras)",
        "Oralidade argumentativa",
      ],
    },
    {
      area: "Matemática",
      comps: [
        "Operações com naturais e decimais",
        "Frações: equivalência e operações",
        "Geometria: ângulos e simetria",
        "Estatística: média, tabelas e gráficos",
      ],
    },
    { area: "Ciências", comps: ["Corpo humano e saúde", "Materiais, energia e sustentabilidade"] },
    {
      area: "Humanas (História/Geografia)",
      comps: ["Brasil: povos originários e colonização", "Cartografia e representação do espaço"],
    },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "6": [
    {
      area: "Língua Portuguesa",
      comps: [
        "Gêneros textuais variados (notícia, artigo)",
        "Produção de textos com revisão autoral",
        "Análise linguística: morfologia básica",
        "Práticas de oralidade formal",
      ],
    },
    {
      area: "Matemática",
      comps: [
        "Números racionais e operações",
        "Razão, proporção e porcentagem (intro)",
        "Geometria: figuras e construções",
        "Estatística e probabilidade",
      ],
    },
    {
      area: "Ciências",
      comps: ["Célula, vida e organização dos seres vivos", "Terra, universo e fenômenos naturais"],
    },
    {
      area: "Humanas (História/Geografia)",
      comps: ["Civilizações antigas e formação cultural", "Espaço geográfico e paisagens"],
    },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "7": [
    {
      area: "Língua Portuguesa",
      comps: [
        "Argumentação em textos opinativos",
        "Análise crítica de mídias",
        "Sintaxe: períodos simples",
        "Oralidade em debates regrados",
      ],
    },
    {
      area: "Matemática",
      comps: [
        "Inteiros e racionais: operações",
        "Equações de 1º grau",
        "Geometria: ângulos, polígonos e simetrias",
        "Estatística: amostra e gráficos",
      ],
    },
    {
      area: "Ciências",
      comps: ["Ecossistemas e impactos ambientais", "Máquinas simples, energia e movimento"],
    },
    {
      area: "Humanas (História/Geografia)",
      comps: ["Idade Média e Moderna; Brasil colonial", "Regionalização e dinâmicas populacionais"],
    },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "8": [
    {
      area: "Língua Portuguesa",
      comps: [
        "Textos argumentativos e dissertativos",
        "Análise de discursos e ideologia",
        "Sintaxe: período composto (intro)",
        "Oralidade: apresentações estruturadas",
      ],
    },
    {
      area: "Matemática",
      comps: [
        "Potências, raízes e notação científica",
        "Equações e sistemas de 1º grau",
        "Geometria: triângulos e quadriláteros",
        "Probabilidade e estatística aplicadas",
      ],
    },
    {
      area: "Ciências",
      comps: ["Corpo humano: sistemas integrados", "Eletricidade, magnetismo e ondas (intro)"],
    },
    {
      area: "Humanas (História/Geografia)",
      comps: ["Revoluções modernas e Brasil Império", "Globalização e geopolítica"],
    },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
  "9": [
    {
      area: "Língua Portuguesa",
      comps: [
        "Produção de artigos de opinião e ensaios",
        "Leitura crítica de literatura e mídia",
        "Análise sintática e semântica",
        "Oralidade em situações públicas",
      ],
    },
    {
      area: "Matemática",
      comps: [
        "Funções (intro) e equações de 2º grau",
        "Teorema de Pitágoras e semelhança",
        "Trigonometria no triângulo retângulo",
        "Estatística: medidas e inferências",
      ],
    },
    {
      area: "Ciências",
      comps: ["Genética, hereditariedade e evolução", "Química: substâncias, reações e ambiente"],
    },
    {
      area: "Humanas (História/Geografia)",
      comps: [
        "Século XX: guerras, ditaduras, redemocratização",
        "Brasil contemporâneo e territórios",
      ],
    },
    { area: "Comportamento e socialização", comps: BNCC_SOCIO },
  ],
};
export const YEAR_OPTIONS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
export function bnccAreasFor(year: string): BnccArea[] {
  return BNCC_BY_YEAR[year] || [];
}

export function isEiTurma(grade?: string | null): boolean {
  const g = (grade || "").trim();
  if (!g) return false;
  if (isEducacaoInfantilGrade(g)) return true;
  // Aceita também texto livre como "Pré II", "Maternal", "Berçário I",
  // "Educação Infantil", "Creche" — qualquer coisa que infere EI.
  return inferirNivelEnsino(g) === "Educação Infantil";
}

export function normalizeTurmaName(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
