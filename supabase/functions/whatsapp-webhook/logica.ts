// Regras do recebimento do WhatsApp que não dependem de rede: ler o aviso da
// Meta, comparar telefones, sugerir o destino e achar o aluno citado.
// Sem imports do Deno, para os testes do app também rodarem este arquivo.

export type MensagemRecebida = {
  id: string;
  de: string;
  tipo: "texto" | "audio" | "outro";
  texto: string;
  midiaId: string | null;
  numeroId: string | null;
};

/** Mensagens de um aviso (webhook) da API oficial do WhatsApp. */
export function mensagensDoAviso(corpo: unknown): MensagemRecebida[] {
  const saida: MensagemRecebida[] = [];
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const entradas = (corpo as any)?.entry;
  if (!Array.isArray(entradas)) return saida;
  for (const e of entradas) {
    for (const c of Array.isArray(e?.changes) ? e.changes : []) {
      const v = c?.value;
      const numeroId =
        typeof v?.metadata?.phone_number_id === "string" ? v.metadata.phone_number_id : null;
      for (const m of Array.isArray(v?.messages) ? v.messages : []) {
        if (typeof m?.id !== "string" || typeof m?.from !== "string") continue;
        if (m.type === "text" && typeof m.text?.body === "string") {
          saida.push({
            id: m.id,
            de: m.from,
            tipo: "texto",
            texto: m.text.body,
            midiaId: null,
            numeroId,
          });
        } else if (m.type === "audio" && typeof m.audio?.id === "string") {
          saida.push({
            id: m.id,
            de: m.from,
            tipo: "audio",
            texto: "",
            midiaId: m.audio.id,
            numeroId,
          });
        } else {
          saida.push({ id: m.id, de: m.from, tipo: "outro", texto: "", midiaId: null, numeroId });
        }
      }
    }
  }
  return saida;
}

/**
 * Chave para comparar telefones do Brasil: DDD + os 8 últimos dígitos.
 * O WhatsApp às vezes manda o celular sem o 9 da frente, e a professora pode
 * ter escrito "(21) 99999-1234", "+55 21 999991234" ou "021 99999 1234".
 */
export function chaveTelefone(telefone: string | null | undefined): string | null {
  let d = (telefone || "").replace(/\D+/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  d = d.replace(/^0+/, "");
  if (d.length < 10 || d.length > 11) return null;
  return d.slice(0, 2) + d.slice(-8);
}

const DESTINOS: Array<[string, RegExp]> = [
  [
    "agenda",
    /\b(reuni[aã]o|lembr(ar|ete|e)|amanh[aã]|agenda|prazo|entregar|dia \d{1,2}|[àa]s \d{1,2}\s*h)\b/i,
  ],
  ["inclusao_pei", /\b(pei|laudo|autis|tea\b|tdah|inclus[aã]o|mediador|aee|adapta[cç][aã]o)\b/i],
  ["planejamento", /\b(planej|plano de aula|pr[oó]xima aula|semana que vem|vou trabalhar)\b/i],
  ["diario", /\b(a turma|a sala|hoje a aula|di[aá]rio|todos os alunos)\b/i],
  ["parecer", /\b(parecer|relat[oó]rio|bimestre|trimestre|conselho de classe)\b/i],
];

/** Para onde a anotação provavelmente vai. A professora confirma ou troca no app. */
export function destinoSugerido(texto: string, temAluno: boolean): string {
  for (const [destino, re] of DESTINOS) if (re.test(texto)) return destino;
  return temAluno ? "registro" : "diario";
}

function palavras(s: string): string[] {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * Aluno citado na mensagem, pelo primeiro nome. Um aluno só com esse nome: já
 * vai com o id. Dois ou mais: vai só o nome, e o app pergunta "Qual Bento?".
 */
export function alunoCitado(
  texto: string,
  alunos: Array<{ id: string; nome: string }>,
): { aluno_id: string | null; aluno_nome: string | null } {
  const ditas = palavras(texto);
  const porNome = new Map<string, Array<{ id: string; nome: string }>>();
  for (const a of alunos) {
    const primeiro = palavras(a.nome)[0];
    if (!primeiro || primeiro.length < 3) continue;
    porNome.set(primeiro, [...(porNome.get(primeiro) ?? []), a]);
  }
  for (const p of ditas) {
    const achados = porNome.get(p);
    if (!achados) continue;
    if (achados.length === 1) return { aluno_id: achados[0].id, aluno_nome: achados[0].nome };
    // Mais de um com o mesmo primeiro nome: o sobrenome dito na mensagem decide.
    const comSobrenome = achados.filter((a) =>
      palavras(a.nome)
        .slice(1)
        .some((s) => s.length > 2 && ditas.includes(s)),
    );
    if (comSobrenome.length === 1)
      return { aluno_id: comSobrenome[0].id, aluno_nome: comSobrenome[0].nome };
    return {
      aluno_id: null,
      aluno_nome: palavras(achados[0].nome)[0].replace(/^./, (c) => c.toUpperCase()),
    };
  }
  return { aluno_id: null, aluno_nome: null };
}

const NAO_E_NOME = new Set(
  (
    "turma sala escola prova aula atividade hoje amanha ontem segunda terca quarta quinta sexta " +
    "sabado domingo professora professor diretora diretor coordenadora coordenador reuniao pei " +
    "bncc agilizaprof sofia deus brasil natal pascoa enem matematica portugues ciencias historia " +
    "geografia arte ingles janeiro fevereiro marco abril maio junho julho agosto setembro outubro " +
    "novembro dezembro"
  ).split(" "),
);

/**
 * A mensagem parece falar de uma pessoa pelo nome ("o Heitor leu sozinho",
 * "aluna Júlia")? Serve para o caso em que o nome não está entre os alunos
 * cadastrados: aí fica uma dúvida de quem é, e a professora resolve no app.
 */
export function pareceCitarAlguem(texto: string): boolean {
  const re =
    /(?:^|[\s,.;:!?])(?:[Oo]|[Aa]|[Dd]o|[Dd]a|[Pp]ro|[Pp]ra|[Cc]om o|[Cc]om a|[Pp]ara o|[Pp]ara a|[Aa]lun[oa]s?)\s+([A-ZÀ-Ý][a-zà-ÿ]{2,})/g;
  for (const m of (texto || "").matchAll(re)) {
    const nome = m[1]
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!NAO_E_NOME.has(nome)) return true;
  }
  return false;
}

// Nomes de aluno que também são palavras do dia a dia ("a turma teve uma
// vitória", "pintaram a rosa"). Escritos com minúscula, não dá para ter certeza.
const NOME_QUE_E_PALAVRA = new Set(
  (
    "vitoria rosa clara flor sol luz lua estrela linda bela gloria graca esperanca aurora pedra " +
    "mar cruz paz socorro pilar dores conceicao branca violeta margarida iris amora dalia perola " +
    "safira rubi angelica felix justo franco leao lobo pinto coelho pureza alegria fe vida ceu " +
    "angel angelo anjo rei reis santos santa santo bem alma dia mel jade maia"
  ).split(" "),
);

/** Quantos alunos diferentes (pelo primeiro nome) a mensagem cita. */
export function quantosAlunosCitados(texto: string, alunos: Array<{ nome: string }>): number {
  const ditas = new Set(palavras(texto));
  const nomes = new Set<string>();
  for (const a of alunos) {
    const primeiro = palavras(a.nome)[0];
    if (primeiro && primeiro.length >= 3 && ditas.has(primeiro)) nomes.add(primeiro);
  }
  return nomes.size;
}

/** O primeiro nome do aluno é uma palavra comum e veio escrito com minúscula? */
export function nomeIncerto(texto: string, alunoNome: string | null): boolean {
  const primeiro = palavras(alunoNome || "")[0];
  if (!primeiro || !NOME_QUE_E_PALAVRA.has(primeiro)) return false;
  // Sobrenome dito junto tira a dúvida.
  const ditas = palavras(texto);
  if (
    palavras(alunoNome || "")
      .slice(1)
      .some((sobre) => sobre.length > 2 && ditas.includes(sobre))
  )
    return false;
  // Com maiúscula no meio da frase ("a Vitória leu"), é nome.
  for (const m of (texto || "").matchAll(/(\S+)/g)) {
    const palavra = m[1].replace(/[^\p{L}]/gu, "");
    if (palavras(palavra)[0] !== primeiro) continue;
    if ((m.index ?? 0) > 0 && /^\p{Lu}/u.test(palavra)) return false;
  }
  return true;
}

export type SituacaoDoAluno = "certo" | "duvida" | "turma";

/**
 * "certo": um aluno só com esse nome, vai direto para a ficha dele.
 * "duvida": dois alunos com o nome, ou um nome que não está cadastrado.
 * "turma": não cita ninguém; é anotação da turma e também vai direto.
 */
export function situacaoDoAluno(
  texto: string,
  achado: { aluno_id: string | null; aluno_nome: string | null },
  alunos: Array<{ nome: string }> = [],
): SituacaoDoAluno {
  // Dois alunos na mesma mensagem: a professora diz na ficha de quem fica.
  if (quantosAlunosCitados(texto, alunos) > 1) return "duvida";
  if (achado.aluno_id) return nomeIncerto(texto, achado.aluno_nome) ? "duvida" : "certo";
  if (achado.aluno_nome) return "duvida";
  return pareceCitarAlguem(texto) ? "duvida" : "turma";
}

const FALA_DE_LEITURA =
  /\b(leu|le|lendo|leitura|escreveu|escrita|silaba|silabas|silabic[oa]|alfabetic[oa]|pre[- ]?silabic[oa]|vogais|vogal|letras?|alfabeto|ditado|soletr\w*)\b/;

/** A anotação é sobre leitura e escrita? Aparece também em Criança alfabetizada. */
export function falaDeLeituraEEscrita(texto: string): boolean {
  return FALA_DE_LEITURA.test(semAcento(texto));
}

/** Confere a assinatura da Meta (X-Hub-Signature-256) sobre o corpo cru. */
export async function assinaturaConfere(
  corpo: string,
  assinatura: string | null,
  segredo: string,
): Promise<boolean> {
  if (!assinatura?.startsWith("sha256=") || !segredo) return false;
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey(
    "raw",
    enc.encode(segredo),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(corpo)));
  const esperado = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  const recebido = assinatura.slice(7).toLowerCase();
  if (esperado.length !== recebido.length) return false;
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ recebido.charCodeAt(i);
  return dif === 0;
}

// ---------------------------------------------------------------------------
// Pedidos: a professora adianta pelo celular o que quer encontrar no app.

export type TipoDeMensagem = "anotacao" | "atividade" | "aula";

const VERBO_DE_PEDIDO =
  /\b(quero|queria|preciso|precisava|crie|criar|cria|monte|montar|monta|prepare|preparar|prepara|faca|fazer|faz|gere|gerar|separe|separar|separa|sugira|sugerir|sugestao|sugestoes|me (manda|mande|envia|envie|arruma|arrume))\b/;
const PEDE_ATIVIDADE =
  /\b(atividades?|exercicios?|fichas?|folh(a|inha)s?|tarefas?|licao de casa)\b/;
const PEDE_AULA = /\b(aulas?|plano de aula|planejamento|sequencia didatica)\b/;

function semAcento(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Anotação ("o Bento fez a atividade") ou pedido ("quero uma atividade de
 * frações")? Só é pedido quando tem um verbo de pedir junto.
 */
export function tipoDaMensagem(texto: string): TipoDeMensagem {
  const t = semAcento(texto);
  if (!VERBO_DE_PEDIDO.test(t)) return "anotacao";
  if (PEDE_ATIVIDADE.test(t)) return "atividade";
  if (PEDE_AULA.test(t)) return "aula";
  return "anotacao";
}

const ORDINAIS_ANO: Record<string, string> = {
  primeiro: "1",
  segundo: "2",
  terceiro: "3",
  quarto: "4",
  quinto: "5",
};

function anoDoPedido(t: string): string | null {
  if (/\b(educacao infantil|creche|maternal|pre[- ]?escola|pre\s*(i{1,2}|[12]))\b/.test(t))
    return "Educação Infantil";
  const n = /\b([1-5])\s*[ºo°]?\s*ano\b/.exec(t);
  if (n) return `${n[1]}º ano`;
  const o = /\b(primeiro|segundo|terceiro|quarto|quinto)\s+ano\b/.exec(t);
  return o ? `${ORDINAIS_ANO[o[1]]}º ano` : null;
}

const SEM_PESO = new Set(
  (
    "para com uma uns umas que por sobre como mais dos das nos nas aos pelo pela quero queria preciso " +
    "precisava crie criar cria monte montar monta prepare preparar prepara faca fazer gere gerar separe " +
    "separar separa sugira sugerir sugestao sugestoes manda mande envia envie atividade atividades " +
    "exercicio exercicios ficha fichas folha folhas folhinha tarefa tarefas licao casa aula aulas plano " +
    "turma alunos aluno ano anos primeiro segundo terceiro quarto quinto imprimir pronta prontas " +
    "amanha hoje semana minha meus minhas sala favor"
  ).split(" "),
);

function raizDe(p: string): string {
  if (p.length <= 4) return p;
  return p
    .replace(/(oes|aes)$/, "ao")
    .replace(/ais$/, "al")
    .replace(/(es|s)$/, "");
}

function raizesDe(texto: string): string[] {
  return semAcento(texto)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length > 3 && !SEM_PESO.has(p))
    .map(raizDe);
}

export type FichaPronta = [string, number, number] | null;
export type AtividadePronta = [string, string, string, string, FichaPronta, FichaPronta];

/** Atividades prontas que falam do assunto pedido, as mais próximas primeiro. Sem IA. */
export function prontasDoPedido(texto: string, atividades: AtividadePronta[]): AtividadePronta[] {
  const t = semAcento(texto);
  const termos = [...new Set(raizesDe(texto))];
  if (!termos.length) return [];
  const ano = anoDoPedido(t);
  const achadas: Array<{ a: AtividadePronta; pontos: number }> = [];
  for (const a of atividades) {
    if (ano && a[0] !== ano) continue;
    const noTitulo = new Set(raizesDe(a[2]));
    const noTema = new Set(raizesDe(a[3]));
    // O título vale mais que o tema da unidade.
    const pontos = termos.reduce((n, x) => n + (noTitulo.has(x) ? 2 : noTema.has(x) ? 1 : 0), 0);
    if (pontos > 0) achadas.push({ a, pontos });
  }
  return achadas.sort((x, y) => y.pontos - x.pontos).map((x) => x.a);
}

/**
 * Quantas atividades prontas dos Cadernos falam do assunto pedido. Quando a
 * mensagem diz o ano, só contam as daquele ano.
 */
export function prontasParaPedido(texto: string, atividades: AtividadePronta[]): number {
  return prontasDoPedido(texto, atividades).length;
}

// ---------------------------------------------------------------------------
// Envio do PDF pelo WhatsApp: limite por professora.

export const LIMITE_PDF_DIA = 5;
export const LIMITE_PDF_MES = 20;

/** Começo do dia e do mês no horário de Brasília (UTC-3, sem horário de verão). */
export function inicioDoDiaEDoMes(agora: Date): { dia: string; mes: string } {
  const local = new Date(agora.getTime() - 3 * 3600_000);
  const dia =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + 3 * 3600_000;
  const mes = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) + 3 * 3600_000;
  return { dia: new Date(dia).toISOString(), mes: new Date(mes).toISOString() };
}

export function limiteDePdf(enviadosHoje: number, enviadosNoMes: number): "ok" | "dia" | "mes" {
  if (enviadosNoMes >= LIMITE_PDF_MES) return "mes";
  if (enviadosHoje >= LIMITE_PDF_DIA) return "dia";
  return "ok";
}

// ---------------------------------------------------------------------------
// As frases de volta: várias formas de dizer a mesma coisa, para a conversa
// não ficar repetida. `vez` é um número tirado da própria mensagem recebida.

/** Número estável a partir do id da mensagem, para escolher a variação. */
export function variacaoDe(id: string): number {
  let h = 0;
  for (let i = 0; i < (id || "").length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

function escolhe<T>(lista: T[], vez: number, divisor: number): T {
  return lista[Math.floor(Math.max(0, vez) / divisor) % lista.length];
}

function primeiroNome(nomeCompleto: string | null | undefined): string {
  const primeiro = (nomeCompleto || "").trim().split(/\s+/)[0] || "";
  // E-mail ou apelido estranho no lugar do nome: melhor não chamar por ele.
  if (!primeiro || primeiro.length > 20 || /[@\d]/.test(primeiro)) return "";
  return `${primeiro.charAt(0).toUpperCase()}${primeiro.slice(1)}`;
}

const ABERTURAS = ["Ok", "Pronto", "Combinado", "Tudo certo", "Pode deixar", "Certinho"];
const FECHOS = [
  "Bom trabalho por aí! 💛",
  "Conte comigo sempre. 💛",
  "Um abraço e boa aula! 🌻",
  "Seus alunos têm sorte de ter você. 💛",
  "Estou por aqui quando precisar. 🌻",
  "Que o seu dia seja leve. 💛",
];

/** "Ok, Ana. " com o primeiro nome da professora; sem nome no cadastro, só "Ok. ". */
export function saudacao(nomeCompleto: string | null | undefined, vez = 0): string {
  const abertura = escolhe(ABERTURAS, vez, 1);
  const nome = primeiroNome(nomeCompleto);
  return nome ? `${abertura}, ${nome}. ` : `${abertura}. `;
}

function fecho(vez: number): string {
  return ` ${escolhe(FECHOS, vez, ABERTURAS.length * 4)}`;
}

/** Qual das formas do miolo da frase usar (0 a 3). */
function forma(vez: number): number {
  return Math.floor(Math.max(0, vez) / ABERTURAS.length) % 4;
}

const PALAVRA_DE_OBRIGADO =
  /^(obrigad[oa]s?|brigad[oa]s?|obg|obgd[oa]?|valeu|vlw|agradec\w*|gratidao|grat[oa])$/;
const ENFEITE_DE_OBRIGADO = new Set(
  (
    "muito muita mesmo viu tudo pela pelo por ajuda demais coracao voce voces amor linda lindo " +
    "querida querido deus abencoe boa bom noite dia tarde beijo beijos abraco abracos ate mais " +
    "sofia agilizaprof certo otimo otima perfeito maravilha show legal tchau"
  ).split(" "),
);

/** "Obrigada!", "Valeu, muito obrigado" e parecidos: é só um agradecimento. */
export function ehAgradecimento(texto: string): boolean {
  const ditas = semAcento(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (!ditas.some((p) => PALAVRA_DE_OBRIGADO.test(p))) return false;
  const sobra = ditas.filter(
    (p) => p.length > 2 && !PALAVRA_DE_OBRIGADO.test(p) && !ENFEITE_DE_OBRIGADO.has(p),
  );
  return sobra.length <= 1;
}

/** Resposta carinhosa para quem agradeceu. */
export function respostaDoAgradecimento(nomeCompleto: string | null | undefined, vez = 0): string {
  const nome = primeiroNome(nomeCompleto);
  const n = nome ? `, ${nome}` : "";
  return escolhe(
    [
      `Por nada${n}! Estou sempre por aqui quando você precisar. 💛`,
      `Imagina${n}! É um prazer te ajudar. Boa aula! 🌻`,
      `Eu que agradeço${n}. Conte comigo sempre. 💛`,
      `De nada${n}! O seu trabalho faz diferença na vida dos seus alunos. 💛`,
      `Disponha${n}! Qualquer coisa, é só me chamar. 🌻`,
      `Fico feliz em ajudar${n}. Um abraço carinhoso! 💛`,
    ],
    vez,
    1,
  );
}

/** Frase que acompanha (ou substitui) o PDF. */
export function respostaDoPdf(
  situacao: "enviado" | "dia" | "mes",
  dados: { titulo: string; outras: number; nome?: string | null },
  vez = 0,
): string {
  const ok = saudacao(dados.nome, vez);
  if (situacao === "enviado") {
    const resto =
      dados.outras === 1
        ? " Tenho mais 1 atividade pronta sobre isso no AgilizaProf."
        : dados.outras > 1
          ? ` Tenho mais ${dados.outras} atividades prontas sobre isso no AgilizaProf.`
          : "";
    const entrega = [
      `Aqui está: ${dados.titulo} (atividade e conceito).`,
      `Separei para você: ${dados.titulo} (atividade e conceito).`,
      `Segue com carinho: ${dados.titulo} (atividade e conceito).`,
      `Prontinho, aqui vai: ${dados.titulo} (atividade e conceito).`,
    ][forma(vez)];
    return `${ok}${entrega} A fixação, a versão adaptada e o caderno do professor estão no AgilizaProf.${resto}${fecho(vez)}`;
  }
  // Aviso de limite: primeiro a boa notícia (está guardado), depois o limite, sem bronca.
  const quanto =
    situacao === "dia" ? `${LIMITE_PDF_DIA} PDFs de hoje` : `${LIMITE_PDF_MES} PDFs deste mês`;
  const volta = situacao === "dia" ? "Amanhã" : "No mês que vem";
  const corpo = [
    `Pode ficar em paz, o seu pedido está guardado. Por aqui já foram os ${quanto}, mas a atividade "${dados.titulo}" está inteirinha te esperando no AgilizaProf. ${volta} eu volto a te mandar por aqui.`,
    `Seu pedido está bem guardado. Como já te enviei os ${quanto} por aqui, deixei a atividade "${dados.titulo}" separada para você no AgilizaProf. ${volta} eu envio de novo por aqui, com todo o prazer.`,
    `Já guardei o seu pedido com carinho. Os ${quanto} por aqui já foram, então a atividade "${dados.titulo}" ficou te esperando no AgilizaProf, é só abrir. ${volta} eu volto a enviar por aqui.`,
    `Não se preocupe, o pedido está guardado. Já enviei os ${quanto} por aqui, e a atividade "${dados.titulo}" continua disponível para você no AgilizaProf. ${volta} tem mais por aqui.`,
  ][forma(vez)];
  return `${ok}${corpo}${fecho(vez)}`;
}

/** A frase que a professora recebe de volta no WhatsApp. */
export function respostaPara(
  tipo: TipoDeMensagem,
  dados: {
    alunoNome?: string | null;
    prontas?: number;
    nome?: string | null;
    /** Como ficou o aluno da anotação. Sem isto, vale o texto antigo ("Para confirmar"). */
    situacao?: SituacaoDoAluno;
    /** Na dúvida: o aluno foi achado, mas falta a professora confirmar que é ele. */
    achouUm?: boolean;
  },
  vez = 0,
): string {
  const ok = saudacao(dados.nome, vez);
  const f = forma(vez);
  const fim = fecho(vez);
  if (tipo === "atividade" || tipo === "aula") {
    const guardado = [
      "O pedido foi guardado.",
      "Guardei o seu pedido com carinho.",
      "Seu pedido já está guardado.",
      "Recebi e guardei o seu pedido.",
    ][f];
    if (tipo === "aula")
      return `${ok}${guardado} Sua aula já estará separada te esperando no AgilizaProf.${fim}`;
    const n = dados.prontas ?? 0;
    if (n === 1)
      return `${ok}${guardado} Tenho 1 atividade pronta te esperando no AgilizaProf.${fim}`;
    if (n > 1)
      return `${ok}${guardado} Tenho ${n} atividades prontas te esperando no AgilizaProf.${fim}`;
    return `${ok}${guardado} Quando você abrir o AgilizaProf, a Sofia monta essa atividade com você.${fim}`;
  }
  const aluno = dados.alunoNome ? ` (${dados.alunoNome})` : "";
  if (dados.situacao === "certo" && dados.alunoNome) {
    const n = dados.alunoNome;
    const corpo = [
      `O registro foi guardado na ficha de ${n}. Ele já conta para o parecer e para o PEI.`,
      `Guardei com carinho na ficha de ${n}. Já vai contar para o parecer e para o PEI.`,
      `Está na ficha de ${n}. Quando você fizer o parecer ou o PEI, isso já entra.`,
      `Anotei na ficha de ${n}. O parecer e o PEI já passam a contar com isso.`,
    ][f];
    return `${ok}${corpo}${fim}`;
  }
  if (dados.situacao === "turma") {
    const corpo = [
      "O registro da turma foi guardado no AgilizaProf.",
      "Guardei com carinho o registro da turma no AgilizaProf.",
      "O registro da turma está bem guardado no AgilizaProf.",
      "Anotei o registro da turma no AgilizaProf.",
    ][f];
    return `${ok}${corpo}${fim}`;
  }
  if (dados.situacao === "duvida") {
    const quem = dados.achouUm
      ? "Só quero ter certeza de qual aluno é"
      : dados.alunoNome
        ? `Tenho mais de um aluno com o nome ${dados.alunoNome}`
        : "Não achei esse aluno na sua lista";
    const corpo = [
      `O registro foi guardado. ${quem}, então me diga de quem é no AgilizaProf, em "Para confirmar".`,
      `Guardei o seu registro com carinho. ${quem}. É só me dizer de quem é no AgilizaProf, em "Para confirmar".`,
      `O registro está bem guardado. ${quem}. Quando abrir o AgilizaProf, escolha o aluno em "Para confirmar".`,
      `Seu registro já está guardado. ${quem}, por isso ele te espera no AgilizaProf, em "Para confirmar".`,
    ][f];
    return `${ok}${corpo}${fim}`;
  }
  const corpo = [
    `O registro foi guardado${aluno}. Ele está te esperando no AgilizaProf, em "Para confirmar".`,
    `Guardei o seu registro${aluno} com carinho. Ele fica te esperando no AgilizaProf, em "Para confirmar".`,
    `O registro${aluno} está bem guardado. Quando você abrir o AgilizaProf, ele estará em "Para confirmar".`,
    `Seu registro${aluno} já está guardado no AgilizaProf, em "Para confirmar".`,
  ][f];
  return `${ok}${corpo}${fim}`;
}

/** Resposta para áudio, foto e outros: por aqui, só mensagem escrita. */
export function respostaSoTexto(nomeCompleto: string | null | undefined, vez = 0): string {
  const nome = primeiroNome(nomeCompleto);
  const n = nome ? `, ${nome}` : "";
  return escolhe(
    [
      `Oi${n}! Por aqui eu recebo só mensagem escrita, para não errar nenhuma palavra sua. Pode escrever o que você ia me contar? 💛`,
      `Oi${n}! Para guardar tudo certinho, eu preciso da mensagem escrita. Me conta por texto? 🌻`,
      `Oi${n}! Ainda não consigo ouvir áudio nem ver foto por aqui. Escreve para mim que eu guardo na hora. 💛`,
    ],
    vez,
    1,
  );
}
