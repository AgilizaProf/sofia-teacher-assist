// Trava 3 da resposta do chat da Sofia: data que não bate com o dia da semana.
//
// Caso real de 2/1/2027: o pedido dizia "a reunião de pais será na sexta-feira,
// às 18h" e o bilhete saiu com "na próxima sexta-feira, dia 7 de janeiro de
// 2027". A data não estava em lugar nenhum e está errada (7/1/2027 é quinta).
// A Constituição diz que a Sofia não inventa datas; o modelo inventou assim mesmo.
//
// A trava tira só a data, e só quando as três coisas são verdade:
//   1. o dia da semana e a data estão juntos na resposta e não batem no calendário;
//   2. o dia da semana é o que a professora escreveu (é a informação dela);
//   3. a data não está em nada do que o modelo leu (não veio de lugar nenhum).
// Fora disso o texto fica como veio. Quando a data é da professora, ou o dia da
// semana foi escolhido pelo modelo, não dá para saber qual dos dois está errado.

export type DiaDoCalendario = { ano: number; mes: number; dia: number };

/** O que a trava precisa saber da conversa para não mexer em data que veio de algum lugar. */
export type ConversaDoPedido = {
  /** As mensagens da professora nesta conversa. */
  falas: string[];
  /** Tudo o que o modelo leu: regras, contexto e mensagens da conversa. */
  visto: string;
  /** O pedido veio com foto: a data pode ter sido lida na imagem. */
  comImagem?: boolean;
  /** Dia de hoje em Brasília, para conferir a data escrita sem o ano. */
  hoje?: DiaDoCalendario;
};

type DataEscrita = { dia: number; mes: number; ano?: number };
type Grupos = Record<string, string | undefined>;

// ─────────────────────────────── Calendário ───────────────────────────────

/** Dia da semana da data (0 = domingo), ou null se ela não existe (31 de fevereiro). */
function diaDaSemana(ano: number, mes: number, dia: number): number | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  const existe =
    d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
  return existe ? d.getUTCDay() : null;
}

/**
 * Os dias da semana em que a data pode cair. Com o ano, é um só. Sem o ano,
 * vale a vez mais próxima de hoje para a frente e a mais próxima para trás:
 * bilhete fala do que vem, relato fala do que passou. Data que não existe não
 * cai em dia nenhum.
 */
function diasPossiveis(data: DataEscrita, hoje: DiaDoCalendario): number[] {
  if (data.ano !== undefined) {
    const s = diaDaSemana(data.ano, data.mes, data.dia);
    return s === null ? [] : [s];
  }
  const agora = Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia);
  const maisProxima = (passo: 1 | -1): number | null => {
    // Até 8 anos: 29 de fevereiro só existe de 4 em 4 (e 2100 não tem).
    for (let n = 0; n <= 8; n++) {
      const ano = hoje.ano + passo * n;
      const s = diaDaSemana(ano, data.mes, data.dia);
      if (s === null) continue;
      const quando = Date.UTC(ano, data.mes - 1, data.dia);
      if (passo === 1 ? quando >= agora : quando < agora) return s;
    }
    return null;
  };
  return [maisProxima(1), maisProxima(-1)].filter((s): s is number => s !== null);
}

function hojeEmBrasilia(): DiaDoCalendario {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());
  const parte = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value);
  return { ano: parte("year"), mes: parte("month"), dia: parte("day") };
}

// ───────────────────────── Como a resposta escreve ─────────────────────────

/** Espaço na mesma linha: dia da semana numa linha e data na outra não são um par. */
const E = String.raw`[^\S\r\n]`;

/** "sexta-feira", "sexta feira", "sexta", "sábado", "domingo". */
const DIA_DA_SEMANA = String.raw`(?:(?:segunda|ter[çc]a|quarta|quinta|sexta)(?:[- ]feira)?|s[áa]bado|domingo)`;

/** Três primeiras letras de cada dia, na ordem de Date.getUTCDay() (domingo = 0). */
const COMECO_DO_DIA = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
const COMECO_DO_MES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");

const tresLetras = (palavra: string) =>
  palavra
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z]/g, "")
    .slice(0, 3);
const qualDia = (palavra: string) => COMECO_DO_DIA.indexOf(tresLetras(palavra));
const qualMes = (palavra: string) => COMECO_DO_MES.indexOf(tresLetras(palavra)) + 1;

const NOMES_DOS_MESES = String.raw`janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro`;
const MES = `(?:${NOMES_DOS_MESES})`;

/**
 * "7 de janeiro", "7 de janeiro de 2027", "1º de maio", "07/01/2027" ou "07/01".
 * Em números e sem o ano, só com dois algarismos de cada lado e sem "de", "da"
 * ou "dos" depois: "2/3 da turma" e "10/11 dos alunos" são frações.
 */
const DATA =
  String.raw`(?:(?<dia>\d{1,2})[º°]?${E}+de${E}+(?<mes>${MES})(?:${E}+de${E}+(?<ano>\d{4}))?(?![\p{L}\d])` +
  String.raw`|(?<diaN>\d{1,2})/(?<mesN>\d{1,2})/(?<anoN>\d{4}|\d{2})(?![\d/])` +
  String.raw`|(?<diaC>\d{2})/(?<mesC>\d{2})(?![\d/]|${E}*d[aeo]s?(?!\p{L})))`;

function dataEscrita(g: Grupos): DataEscrita | null {
  if (g.dia && g.mes) {
    return { dia: Number(g.dia), mes: qualMes(g.mes), ano: g.ano ? Number(g.ano) : undefined };
  }
  const dia = Number(g.diaN ?? g.diaC);
  const mes = Number(g.mesN ?? g.mesC);
  // "10/15" não é data.
  if (!(dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12)) return null;
  const ano = g.anoN ? Number(g.anoN) : undefined;
  return { dia, mes, ano: ano !== undefined && ano < 100 ? 2000 + ano : ano };
}

/** "sexta-feira, dia 7 de janeiro", "sexta-feira (07/01)", "sexta-feira – 07/01". */
const SEMANA_E_DATA = new RegExp(
  String.raw`(?<antes>^|[^\p{L}\p{N}])(?<semana>${DIA_DA_SEMANA})(?<fechaSemana>\*\*)?` +
    String.raw`${E}*(?:(?:,|[-–—])${E}*)?(?<abre>\(${E}*)?(?<negrito1>\*\*)?(?:(?:no${E}+)?dia${E}+)?(?<negrito2>\*\*)?` +
    DATA +
    String.raw`(?<fechaData>\*\*)?(?<fecha>${E}*\))?`,
  "giu",
);

/** "no dia 7 de janeiro (sexta-feira)". */
const NO_DIA_E_SEMANA = new RegExp(
  String.raw`(?<antes>^|[^\p{L}\p{N}])(?<no>no)${E}+dia${E}+` +
    DATA +
    String.raw`${E}*\(${E}*(?<semana>${DIA_DA_SEMANA})${E}*\)`,
  "giu",
);

/** "Data: 07/01/2027 (sexta-feira)". */
const ROTULO_E_SEMANA = new RegExp(
  String.raw`(?<rotulo>:(?:\*\*)?${E}*(?:\*\*)?)` +
    DATA +
    String.raw`${E}*\(${E}*(?<semana>${DIA_DA_SEMANA})${E}*\)`,
  "giu",
);

// ─────────────────────── O que veio de algum lugar ───────────────────────

/** Os dias da semana que a professora escreveu. */
function diasDaSemanaEm(texto: string): Set<number> {
  const regex = new RegExp(
    String.raw`(?:^|[^\p{L}\p{N}])(${DIA_DA_SEMANA})(?![\p{L}\p{N}])`,
    "giu",
  );
  return new Set([...texto.matchAll(regex)].map((m) => qualDia(m[1])));
}

/** Mês por extenso ou abreviado ("jan", "jan."), como aparece em agenda e calendário. */
const MES_LIDO = String.raw`(?:${NOMES_DOS_MESES}|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?!\p{L})`;

/**
 * Datas (dia/mês) em qualquer formato que o modelo possa ter lido: "07/01",
 * "07.01.2027", "2027-01-07", "7 de janeiro", "7 de jan.". Aceita mais formatos
 * que a resposta, de propósito: na dúvida, a data conta como lida e fica.
 */
function datasLidasEm(texto: string): Set<string> {
  const lidas = new Set<string>();
  const guarda = (dia: string, mes: number) => lidas.add(`${Number(dia)}/${mes}`);
  for (const m of texto.matchAll(/(\d{4})-(\d{1,2})-(\d{1,2})/g)) guarda(m[3], Number(m[2]));
  for (const m of texto.matchAll(/(\d{1,2})\/(\d{1,2})(?!\d)/g)) guarda(m[1], Number(m[2]));
  for (const m of texto.matchAll(/(\d{1,2})[.-](\d{1,2})[.-]\d{4}/g)) guarda(m[1], Number(m[2]));
  const comNomeDoMes = new RegExp(String.raw`(\d{1,2})[º°]?\s*(?:de\s+|/)?(${MES_LIDO})`, "giu");
  for (const m of texto.matchAll(comNomeDoMes)) guarda(m[1], qualMes(m[2]));
  return lidas;
}

/**
 * Números de um ou dois algarismos que a professora escreveu: "dia 7",
 * "sexta-feira 14", "dias 7 e 8". Data com um desses dias pode ser a dela.
 */
function numerosEm(texto: string): Set<number> {
  const curtos = [...texto.matchAll(/\d+/g)].filter((m) => m[0].length <= 2);
  return new Set(curtos.map((m) => Number(m[0])));
}

// ───────────────────────────────── A trava ─────────────────────────────────

/**
 * Trava 3: tira a data inventada que não bate com o dia da semana dito pela
 * professora. Espera as falas já sem o "[Contexto: ...]" que o app junta ao
 * pedido (aplicarTravas cuida disso).
 */
export function tirarDataQueNaoBate(
  texto: string,
  conversa: ConversaDoPedido,
): { texto: string; tirou: boolean } {
  if (conversa.comImagem) return { texto, tirou: false };
  const ditoPelaProfessora = conversa.falas.join("\n");
  const diasDela = diasDaSemanaEm(ditoPelaProfessora);
  if (diasDela.size === 0) return { texto, tirou: false };
  const lidas = datasLidasEm(conversa.visto);
  const numerosDela = numerosEm(ditoPelaProfessora);
  const hoje = conversa.hoje ?? hojeEmBrasilia();

  const inventadaEErrada = (g: Grupos): boolean => {
    const data = dataEscrita(g);
    const semana = qualDia(g.semana ?? "");
    if (!data || !diasDela.has(semana)) return false;
    if (lidas.has(`${data.dia}/${data.mes}`) || numerosDela.has(data.dia)) return false;
    return !diasPossiveis(data, hoje).includes(semana);
  };

  let tirou = false;
  const trocar = (regex: RegExp, semAData: (g: Grupos) => string | null) => (atual: string) =>
    atual.replace(regex, (...achado) => {
      const g = achado[achado.length - 1] as Grupos;
      const novo = inventadaEErrada(g) ? semAData(g) : null;
      if (novo === null) return achado[0] as string;
      tirou = true;
      return novo;
    });

  const semData = [
    trocar(SEMANA_E_DATA, (g) => {
      const abertos = (g.negrito1 ? 1 : 0) + (g.negrito2 ? 1 : 0);
      const fechados = g.fechaData ? 1 : 0;
      // Parêntese ou negrito que abre junto da data precisa fechar nela.
      if (g.abre ? !g.fecha || abertos !== fechados : abertos > fechados) return null;
      // O que fecha sem ter aberto aqui é do texto em volta e continua.
      const sobra = (abertos < fechados ? "**" : "") + (g.abre ? "" : (g.fecha ?? ""));
      return `${g.antes}${g.semana}${g.fechaSemana ?? ""}${sobra}`;
    }),
    trocar(NO_DIA_E_SEMANA, (g) => {
      const masculino = qualDia(g.semana ?? "") % 6 === 0; // sábado e domingo
      const no = g.no ?? "no";
      return `${g.antes}${masculino ? no : `${no[0]}a`} ${g.semana}`;
    }),
    trocar(ROTULO_E_SEMANA, (g) => `${g.rotulo}${g.semana}`),
  ].reduce((atual, passo) => passo(atual), texto);

  return tirou ? { texto: semData, tirou } : { texto, tirou: false };
}
