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

// Primeiros nomes comuns no Brasil. Servem para perceber um nome de aluno
// escrito em minúscula ("a valentina chorou") que não está na lista da turma.
const NOMES_COMUNS = new Set(
  (
    "miguel arthur artur heitor theo davi gabriel bernardo samuel joao pedro lucas matheus mateus " +
    "enzo rafael lorenzo nicolas gustavo felipe murilo benjamin isaac henrique joaquim daniel " +
    "guilherme eduardo caio vitor victor leonardo bryan brian thiago tiago noah levi ravi gael " +
    "anthony antonio ryan cauan caua kaua emanuel emanuelle vinicius bruno diego rodrigo andre " +
    "carlos jose luiz luis paulo fernando ricardo igor yuri kaique kauan otavio augusto " +
    "benicio vicente francisco raul ian erick erik luan juan pietro davi lucca luca thomas tomas " +
    "nathan natan calebe isaque wesley wallace washington jefferson anderson alisson alison " +
    "helena alice laura maria valentina sophia sofia isabella isabela manuela julia heloisa " +
    "luiza luisa lorena livia giovanna giovana beatriz mariana cecilia eloa lara antonella " +
    "isadora emanuelly ana yasmin isis rafaela melissa esther ester sarah sara elisa agatha " +
    "nicole gabriela catarina leticia rebeca marina vitoria bianca larissa fernanda camila " +
    "amanda bruna carolina carol clarice eduarda duda milena stella lavinia alicia allana alana " +
    "ayla maya mirella pietra olivia eloah ayla kemilly kamilly thais tais jessica patricia " +
    "juliana natalia tatiane aline priscila raquel debora samara tainara taina emilly emily " +
    "evelyn evellyn hadassa maite malu mel pyetra ruth joana flavia paola paula renata simone"
  ).split(" "),
);

const ANTES_DE_QUEM_NAO_E_ALUNO = new Set(
  (
    "sao santa santo ave virgem escola colegio creche rua avenida professor professora prof " +
    "profa tia tio dona seu diretor diretora coordenador coordenadora mae pai doutor doutora dr dra"
  ).split(" "),
);

/** Um nome próprio comum aparece na frase, e não é de nenhum aluno da turma? */
export function nomeForaDaLista(texto: string, alunos: Array<{ nome: string }> = []): boolean {
  const daTurma = new Set(alunos.map((a) => palavras(a.nome)[0]).filter(Boolean));
  const ditas = palavras(texto);
  return ditas.some(
    (p, i) =>
      NOMES_COMUNS.has(p) &&
      !daTurma.has(p) &&
      !NOME_QUE_E_PALAVRA.has(p) &&
      // "escola São José", "professora Paula", "tia Carol": não é aluno.
      !ANTES_DE_QUEM_NAO_E_ALUNO.has(ditas[i - 1] ?? ""),
  );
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
  return pareceCitarAlguem(texto) || nomeForaDaLista(texto, alunos) ? "duvida" : "turma";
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

function pontuadas(
  texto: string,
  atividades: AtividadePronta[],
): Array<{ a: AtividadePronta; pontos: number }> {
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
  return achadas.sort((x, y) => y.pontos - x.pontos);
}

/** Atividades prontas que falam do assunto pedido, as mais próximas primeiro. Sem IA. */
export function prontasDoPedido(texto: string, atividades: AtividadePronta[]): AtividadePronta[] {
  return pontuadas(texto, atividades).map((x) => x.a);
}

/**
 * O pedido é vago? Vago = não diz o ano, ou mais de uma atividade pronta
 * empata como a mais próxima. Nesse caso o WhatsApp pergunta antes de mandar o
 * PDF, para não gastar um envio do limite com a atividade errada.
 */
export function pedidoVago(texto: string, atividades: AtividadePronta[]): boolean {
  if (!anoDoPedido(semAcento(texto))) return true;
  const comFicha = pontuadas(texto, atividades).filter((x) => x.a[4] || x.a[5]);
  return comFicha.length > 1 && comFicha[0].pontos === comFicha[1].pontos;
}

const SIM_PURO =
  /^(sim+|s|ss|pode|quero|manda|mande|envia|envie|isso|claro|ok|okay|blz|beleza|por favor|pfv|pf|uhum|aham|bora|positivo|com certeza)\b/;
const NAO_PURO = /^(nao|n|nn|agora nao|deixa|depois|negativo|nem precisa|dispensa)\b/;

/** Resposta curta à pergunta "quer que eu mande o PDF?". null = não é resposta. */
export function simOuNao(texto: string): "sim" | "nao" | null {
  const t = semAcento(texto)
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!t || t.split(" ").length > 5) return null;
  if (NAO_PURO.test(t)) return "nao";
  if (SIM_PURO.test(t)) return "sim";
  return null;
}

/** Pergunta antes de mandar o PDF de um pedido vago. */
export function respostaDaOferta(
  dados: { titulo: string; ano: string; outras: number; nome?: string | null },
  vez = 0,
): string {
  const ok = saudacao(dados.nome, vez);
  const resto =
    dados.outras === 1
      ? " Tenho mais 1 parecida no AgilizaProf."
      : dados.outras > 1
        ? ` Tenho mais ${dados.outras} parecidas no AgilizaProf.`
        : "";
  const pergunta = [
    "Quer que eu mande o PDF por aqui? É só responder sim.",
    "Posso te enviar o PDF por aqui? Responda sim que eu mando.",
    "Mando o PDF por aqui? É só me responder sim.",
    "Quer receber o PDF aqui na conversa? Basta responder sim.",
  ][forma(vez)];
  return `${ok}Seu pedido está guardado. Achei a atividade "${dados.titulo}" (${dados.ano}).${resto} ${pergunta}`;
}

/** Quando a professora responde que não quer o PDF agora. */
export function respostaDaRecusa(nomeCompleto: string | null | undefined, vez = 0): string {
  return `${saudacao(nomeCompleto, vez)}Sem problema. A atividade continua te esperando no AgilizaProf, é só abrir quando quiser.`;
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
// De qual turma é a anotação da turma?

const ORDINAIS_TURMA: Record<string, string> = {
  primeiro: "1",
  segundo: "2",
  terceiro: "3",
  quarto: "4",
  quinto: "5",
  sexto: "6",
  setimo: "7",
  oitavo: "8",
  nono: "9",
};
const SEM_PESO_NA_TURMA = new Set(
  "ano anos serie series turma turmas ensino fundamental ef do da de".split(" "),
);

function pedacosDaTurma(texto: string): string[] {
  return semAcento(texto)
    .replace(/[º°ª]/g, "")
    .replace(/(\d)\s*o\b/g, "$1")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((p) => ORDINAIS_TURMA[p] ?? p)
    .filter((p) => !SEM_PESO_NA_TURMA.has(p));
}

/** Turmas citadas na mensagem ("o 5º ano A foi bem", "quinto ano b", "maternal 2"). */
export function turmasCitadas<T extends { nome: string }>(texto: string, turmas: T[]): T[] {
  const ditas = pedacosDaTurma(texto);
  return turmas.filter((t) => {
    const chave = pedacosDaTurma(t.nome);
    // Nome curto demais ("A", "B") não dá para achar com segurança no meio da frase.
    if (!chave.length || chave.join("").length < 2) return false;
    for (let i = 0; i + chave.length <= ditas.length; i++)
      if (chave.every((p, j) => ditas[i + j] === p)) return true;
    return false;
  });
}

export type TurmaDaAnotacao = { situacao: "certa"; turma: string | null } | { situacao: "duvida" };

/**
 * Sem turma cadastrada ou com uma só: vai direto. Com mais de uma, só vai
 * direto se a mensagem disser qual é; senão a professora confirma no app.
 */
export function turmaDaAnotacao(texto: string, turmas: Array<{ nome: string }>): TurmaDaAnotacao {
  const nomes = [...new Set(turmas.map((t) => (t.nome || "").trim()).filter(Boolean))];
  if (nomes.length === 0) return { situacao: "certa", turma: null };
  if (nomes.length === 1) return { situacao: "certa", turma: nomes[0] };
  const citadas = turmasCitadas(
    texto,
    nomes.map((nome) => ({ nome })),
  );
  // "5º ano" bate com "5º ano A" e "5º ano B"? Não: cada nome inteiro tem de aparecer.
  // Se mesmo assim duas aparecem ("5º ano A e 5º ano B"), fica a dúvida.
  return citadas.length === 1
    ? { situacao: "certa", turma: citadas[0].nome }
    : { situacao: "duvida" };
}

// ---------------------------------------------------------------------------
// Lembretes: "reunião de pais sexta às 10h" entra direto na Agenda.

export type Lembrete = { data: string; hora: string | null };

const MESES: Record<string, number> = {
  janeiro: 1,
  fevereiro: 2,
  marco: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12,
};
const DIAS_DA_SEMANA: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
};

const doisDigitos = (n: number) => String(n).padStart(2, "0");

function chaveDoDia(d: Date): string {
  return `${d.getUTCFullYear()}-${doisDigitos(d.getUTCMonth() + 1)}-${doisDigitos(d.getUTCDate())}`;
}

function horaDoLembrete(t: string): string | null {
  const m =
    /\b(?:as|a partir das?|das)\s+(\d{1,2})(?:\s*(?:h|:|hs|horas?)\s*(\d{2})?)?\b/.exec(t) ??
    /\b(\d{1,2})\s*(?:h|hs|horas?)\s*(\d{2})?\b/.exec(t) ??
    /\b(\d{1,2}):(\d{2})\b/.exec(t);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return `${doisDigitos(h)}:${doisDigitos(min)}`;
}

/**
 * Data e hora ditas na mensagem, no horário de Brasília. Entende "hoje",
 * "amanhã", "depois de amanhã", "sexta", "dia 12", "12/03", "dia 12 de março"
 * e "às 10h", "14h30", "10:30". Só hora, sem dia: vale para hoje.
 * null quando a mensagem não diz nem dia nem hora.
 */
export function dataDoLembrete(texto: string, agora: Date): Lembrete | null {
  const t = semAcento(texto);
  // "Hoje" em Brasília, guardado como data UTC para fazer contas de dia.
  const local = new Date(agora.getTime() - 3 * 3600_000);
  const hoje = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
  const mais = (dias: number) => new Date(hoje.getTime() + dias * 86_400_000);
  const valida = (ano: number, mes: number, dia: number): Date | null => {
    const d = new Date(Date.UTC(ano, mes - 1, dia));
    return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? d : null;
  };
  let dia: Date | null = null;

  const barra = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(t);
  const porExtenso = new RegExp(
    `\\b(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${Object.keys(MESES).join("|")})\\b`,
  ).exec(t);
  const soDia = /\bdia\s+(\d{1,2})\b/.exec(t);
  const semana = new RegExp(`\\b(${Object.keys(DIAS_DA_SEMANA).join("|")})(?:[- ]feira)?\\b`).exec(
    t,
  );

  if (/\bdepois de amanha\b/.test(t)) dia = mais(2);
  else if (/\bamanha\b/.test(t)) dia = mais(1);
  else if (barra || porExtenso) {
    const d = Number((barra ?? porExtenso)![1]);
    const m = barra ? Number(barra[2]) : MESES[porExtenso![2]];
    let ano = hoje.getUTCFullYear();
    if (barra?.[3]) ano = Number(barra[3].length === 2 ? `20${barra[3]}` : barra[3]);
    dia = valida(ano, m, d);
    // Sem ano e a data já passou: é do ano que vem.
    if (dia && !barra?.[3] && dia.getTime() < hoje.getTime()) dia = valida(ano + 1, m, d);
  } else if (soDia) {
    const d = Number(soDia[1]);
    dia = valida(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, d);
    // O dia já passou neste mês: é do mês que vem.
    if (!dia || dia.getTime() < hoje.getTime()) {
      const prox = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 1));
      dia = valida(prox.getUTCFullYear(), prox.getUTCMonth() + 1, d);
    }
  } else if (semana) {
    const alvo = DIAS_DA_SEMANA[semana[1]];
    const falta = (alvo - hoje.getUTCDay() + 7) % 7 || 7;
    dia = mais(falta);
  } else if (/\bhoje\b/.test(t)) dia = hoje;

  const hora = horaDoLembrete(t);
  if (!dia && !hora) return null;
  return { data: chaveDoDia(dia ?? hoje), hora };
}

/** É um compromisso para a Agenda (e não uma anotação do que já aconteceu)? */
export function ehLembrete(texto: string): boolean {
  const t = semAcento(texto);
  return /\b(reuniao|lembr(ar|ete|e|a)|agenda(r)?|marcar|marcad[oa]|prazo|entregar|entrega|prova|avaliacao|conselho de classe|formacao|evento|festa|passeio|consulta|compromisso|nao esquecer)\b/.test(
    t,
  );
}

/** Tipo do evento na Agenda do app. */
export function tipoDoLembrete(texto: string): "meeting" | "eval" | "report" | "plan" | "personal" {
  const t = semAcento(texto);
  if (/\b(reuniao|conselho de classe|formacao)\b/.test(t)) return "meeting";
  if (/\b(prova|avaliacao|simulado|teste)\b/.test(t)) return "eval";
  if (/\b(parecer|relatorio|notas|diario de classe)\b/.test(t)) return "report";
  if (/\b(planej|plano de aula)\b/.test(t)) return "plan";
  return "personal";
}

/** Título curto para a Agenda, sem o "lembrar de" do começo. */
export function tituloDoLembrete(texto: string): string {
  const limpo = (texto || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      /^(me\s+)?(lembr(ar|ete|e|a)|agendar?|marcar|n[aã]o esquecer)\s*(:|-|de|da|do|que)?\s*/i,
      "",
    )
    .replace(/[.!]+$/, "");
  const titulo = limpo.charAt(0).toUpperCase() + limpo.slice(1);
  return titulo.length > 80 ? `${titulo.slice(0, 77).trimEnd()}…` : titulo || "Lembrete";
}

const NOME_DO_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "sexta, 18/12, às 10:00" */
export function quandoDoLembrete(l: Lembrete): string {
  const [ano, mes, dia] = l.data.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  const base = `${NOME_DO_DIA[d.getUTCDay()]}, ${doisDigitos(dia)}/${doisDigitos(mes)}`;
  return l.hora ? `${base}, às ${l.hora}` : base;
}

/** Resposta quando o lembrete entrou na Agenda. */
export function respostaDaAgenda(
  l: Lembrete,
  nomeCompleto: string | null | undefined,
  vez = 0,
  primeiraDoDia = true,
): string {
  const q = quandoDoLembrete(l);
  const corpo = [
    `Coloquei na sua Agenda: ${q}.`,
    `Já está na sua Agenda do AgilizaProf: ${q}.`,
    `Anotei na sua Agenda: ${q}. Pode ficar em paz que eu guardo.`,
    `Marquei na sua Agenda: ${q}.`,
  ][forma(vez)];
  return `${saudacao(nomeCompleto, vez)}${corpo}${fecho(vez, primeiraDoDia)}`;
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

/**
 * O fecho carinhoso não vai em toda mensagem, para não cansar: sempre na
 * primeira do dia e em cerca de 1 a cada 4 das seguintes.
 */
export function temFecho(vez: number, primeiraDoDia: boolean): boolean {
  return primeiraDoDia || Math.floor(Math.max(0, vez) / 7) % 4 === 0;
}

function fecho(vez: number, primeiraDoDia = true): string {
  if (!temFecho(vez, primeiraDoDia)) return "";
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
  primeiraDoDia = true,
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
    return `${ok}${entrega} A fixação, a versão adaptada e o caderno do professor estão no AgilizaProf.${resto}${fecho(vez, primeiraDoDia)}`;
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
    /** Anotação da turma: nome da turma, ou "duvida" quando falta dizer qual é. */
    turma?: string | null;
    faltaTurma?: boolean;
  },
  vez = 0,
  primeiraDoDia = true,
): string {
  const ok = saudacao(dados.nome, vez);
  const f = forma(vez);
  const fim = fecho(vez, primeiraDoDia);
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
    // "Já conta para o parecer e o PEI" só na primeira do dia; depois, direto ao ponto.
    const corpo = primeiraDoDia
      ? [
          `O registro foi guardado na ficha de ${n}. Ele já conta para o parecer e para o PEI.`,
          `Guardei com carinho na ficha de ${n}. Já vai contar para o parecer e para o PEI.`,
          `Está na ficha de ${n}. Quando você fizer o parecer ou o PEI, isso já entra.`,
          `Anotei na ficha de ${n}. O parecer e o PEI já passam a contar com isso.`,
        ][f]
      : [
          `O registro foi guardado na ficha de ${n}.`,
          `Guardei na ficha de ${n}.`,
          `Está na ficha de ${n}.`,
          `Anotei na ficha de ${n}.`,
        ][f];
    return `${ok}${corpo}${fim}`;
  }
  if (dados.situacao === "turma" && dados.faltaTurma) {
    const corpo = [
      `O registro da turma foi guardado. Só me diga de qual turma é no AgilizaProf, em "Para confirmar".`,
      `Guardei o registro da turma com carinho. Falta só você me dizer de qual turma é, no AgilizaProf, em "Para confirmar".`,
      `O registro da turma está bem guardado. Quando abrir o AgilizaProf, escolha a turma em "Para confirmar".`,
      `Seu registro da turma já está guardado. Como você tem mais de uma turma, ele te espera no AgilizaProf, em "Para confirmar".`,
    ][f];
    return `${ok}${corpo}${fim}`;
  }
  if (dados.situacao === "turma" && dados.turma) {
    const t = dados.turma;
    const corpo = [
      `O registro da turma ${t} foi guardado no seu Diário de bordo.`,
      `Guardei com carinho o registro da turma ${t} no seu Diário de bordo.`,
      `O registro da turma ${t} está bem guardado no Diário de bordo do AgilizaProf.`,
      `Anotei o registro da turma ${t} no seu Diário de bordo.`,
    ][f];
    return `${ok}${corpo}${fim}`;
  }
  if (dados.situacao === "turma") {
    const corpo = [
      "O registro da turma foi guardado no seu Diário de bordo.",
      "Guardei com carinho o registro da turma no seu Diário de bordo.",
      "O registro da turma está bem guardado no Diário de bordo do AgilizaProf.",
      "Anotei o registro da turma no seu Diário de bordo.",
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

// ---------------------------------------------------------------------------
// Vídeos pelo WhatsApp: a professora pede ("me manda o vídeo de frações") e
// recebe um link para assistir que expira em algumas horas. O arquivo não vai
// para o celular: depois do prazo o link para de abrir. Só para o PRO pago.
// A leitura do caminho no R2 segue src/lib/videos/catalogo.ts (lerChave).

const PEDE_VIDEO = /\b(videos?|documentarios?|videoaulas?|video aulas?|aulas? no quadro)\b/;

/** A mensagem pede vídeo? ("tem vídeo de frações?", "me manda o documentário do ciclo da água") */
export function pedeVideo(texto: string): boolean {
  return PEDE_VIDEO.test(semAcento(texto));
}

export type VideoDoWhatsapp = { chave: string; titulo: string; ano: string; disciplina: string };

function tituloDoArquivo(arquivo: string): string {
  const t = arquivo
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/^[a-z]+_\d{1,2}ano_/i, "")
    .replace(/^\s*\d{1,3}\s*[-.–)_]\s*/, "")
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "4º ano/Matemática/Aulas no quadro/Frações.mp4" -> título, ano e disciplina. */
export function videoDaChave(chave: string): VideoDoWhatsapp {
  const partes = chave.split("/").filter(Boolean);
  const arquivo = partes[partes.length - 1] ?? chave;
  const pastas = partes.slice(0, -1);
  const iAno = pastas.findIndex((p) => /\bano\b|infantil/i.test(p));
  const ano = iAno >= 0 ? pastas[iAno] : (pastas[0] ?? "");
  const resto = pastas.filter((_, i) => i !== (iAno >= 0 ? iAno : 0));
  const disciplina = resto.find((p) => !/document|aula|quadro|lousa|v[ií]deos?$/i.test(p)) ?? "";
  return {
    chave,
    titulo: tituloDoArquivo(arquivo),
    ano: ano.trim(),
    disciplina: disciplina.trim(),
  };
}

const VAZIAS_VIDEO = new Set(
  (
    "a o as os um uma uns umas de da do das dos e em no na nos nas para pra por com sem sobre que " +
    "quero queria preciso gostaria faz faca fazer me manda mande envia envie mandar enviar tem " +
    "minha meu turma alunos aluno aula aulas quadro video videos videoaula documentario documentarios " +
    "sofia ola oi bom dia tarde noite ano anos serie como qual quais ser sua seu mais algum alguma voce " +
    "pode poderia link assistir passar"
  ).split(" "),
);

function palavrasDoVideo(texto: string): string[] {
  return [
    ...new Set(
      semAcento(texto)
        .split(/[^a-z0-9]+/)
        .filter((p) => p.length > 2 && !VAZIAS_VIDEO.has(p) && !/^\d+$/.test(p))
        .map((p) => (p.length > 4 ? p.replace(/(oes|aes|ais|eis|es|s)$/, "") : p)),
    ),
  ];
}

/**
 * Os vídeos que combinam com o pedido (pelo assunto no título), os melhores
 * primeiro. O ano citado ("do 4º ano") desempata. O vídeo de apresentação
 * do app fica de fora.
 */
export function videosDoPedido(chaves: string[], texto: string, max = 3): VideoDoWhatsapp[] {
  const ps = palavrasDoVideo(texto);
  if (!ps.length) return [];
  const n = /\b([1-5])\s*[ºo°]?\s*ano\b/.exec(semAcento(texto))?.[1] ?? null;
  const achados: Array<{ v: VideoDoWhatsapp; nota: number }> = [];
  for (const chave of chaves) {
    if (/^apresenta/i.test(chave)) continue;
    const v = videoDaChave(chave);
    const tit = palavrasDoVideo(v.titulo);
    let nota = 0;
    for (const p of ps)
      if (tit.some((t) => t === p || (p.length >= 5 && (t.startsWith(p) || p.startsWith(t)))))
        nota += 3;
    if (!nota) continue;
    if (n && v.ano.startsWith(n)) nota += 2;
    achados.push({ v, nota });
  }
  return achados
    .sort((a, b) => b.nota - a.nota || a.v.titulo.localeCompare(b.v.titulo, "pt-BR"))
    .slice(0, max)
    .map((x) => x.v);
}

/** Resposta com os links (que expiram em `horas`). */
export function respostaDosVideos(
  videos: Array<{ titulo: string; ano: string; url: string }>,
  horas: number,
  nome?: string | null,
  vez = 0,
  primeiraDoDia = true,
): string {
  const ok = saudacao(nome, vez);
  const abre =
    videos.length === 1
      ? [
          "Aqui está o vídeo:",
          "Separei o vídeo para você:",
          "Segue o vídeo:",
          "Prontinho, aqui vai o vídeo:",
        ][forma(vez)]
      : [
          "Aqui estão os vídeos:",
          "Separei estes vídeos para você:",
          "Seguem os vídeos:",
          "Prontinho, aqui vão os vídeos:",
        ][forma(vez)];
  const lista = videos.map((v) => `▶️ ${v.titulo} (${v.ano})\n${v.url}`).join("\n\n");
  const prazo = `O link funciona por ${horas} ${horas === 1 ? "hora" : "horas"}. Depois disso, é só me pedir de novo ou assistir no app, em Vídeos.`;
  return `${ok}${abre}\n\n${lista}\n\n${prazo}${fecho(vez, primeiraDoDia)}`;
}

/** Pediu vídeo, mas não tem o PRO pago. */
export function respostaVideoSemPro(nome?: string | null, vez = 0): string {
  return `${saudacao(nome, vez)}Os vídeos (documentários e aulas no quadro) fazem parte do plano PRO. Quando você assinar, é só me pedir aqui que eu mando o link para assistir. Para assinar, abra o AgilizaProf e toque em "Assine o PRO", na página inicial.`;
}

/** Pediu vídeo, mas nenhum título combina. */
export function respostaVideoNaoAchei(nome?: string | null, vez = 0): string {
  return `${saudacao(nome, vez)}Não achei um vídeo sobre esse assunto. Me diga o tema com outras palavras (por exemplo: "vídeo de frações" ou "vídeo do ciclo da água") ou veja todos no app, em Vídeos, por ano e disciplina.`;
}

// ── Parecer pelo WhatsApp ──────────────────────────────────────────────────
// "Sofia, manda o parecer do João": junta o que a professora registrou sobre o
// aluno (anotações do WhatsApp, registros da ficha e Diário de bordo), gera o
// parecer com a mesma função e a mesma cobrança do app e manda em PDF. Com
// menos de MINIMO_DE_REGISTROS, não gera: pede mais informações (para a Sofia
// não inventar).

export const MINIMO_DE_REGISTROS = 5;

/** A mensagem pede um parecer ou relatório de aluno? */
export function pedeParecer(texto: string): boolean {
  const t = semAcento(texto);
  if (!/\b(parecer|pareceres|relatorio|relatorios)\b/.test(t)) return false;
  return /\b(mand[ae]r?|me (envia|envie|manda)|envi[ae]r?|ger[ae]r?|faz|faca|fazer|quero|queria|preciso|pode|poderia|prepar[ae]r?|pdf)\b/.test(
    t,
  );
}

export type RegistroDoAluno = { when: string; cat: string; body: string };

/** Tira repetidos (mesmo texto) e vazios; mais recentes primeiro. */
export function registrosUnicos(lista: RegistroDoAluno[]): RegistroDoAluno[] {
  const vistos = new Set<string>();
  const saida: RegistroDoAluno[] = [];
  for (const r of [...lista].sort((a, b) => (b.when || "").localeCompare(a.when || ""))) {
    const corpo = (r.body || "").replace(/\s+/g, " ").trim();
    const chave = semAcento(corpo);
    if (chave.length < 3 || vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push({ ...r, body: corpo });
  }
  return saida;
}

const doAluno = (nome: string) => primeiroNome(nome) || nome;

/** Pediu parecer sem dizer de qual aluno (ou com um nome que não está na lista). */
export function respostaParecerSemAluno(nome?: string | null, vez = 0): string {
  return `${saudacao(nome, vez)}De qual aluno é o parecer? Me mande o nome como está no app, por exemplo: "parecer do João Silva".`;
}

/** Dois alunos com o mesmo primeiro nome. */
export function respostaParecerQualAluno(alunoNome: string, nome?: string | null, vez = 0): string {
  return `${saudacao(nome, vez)}Tenho mais de um aluno com o nome ${doAluno(alunoNome)}. Me mande o nome e o sobrenome, por exemplo: "parecer do ${doAluno(alunoNome)} Silva".`;
}

/** Menos registros que o mínimo: não gera, pede mais informações. */
export function respostaParecerPoucosRegistros(
  alunoNome: string,
  quantos: number,
  nome?: string | null,
  vez = 0,
): string {
  const tem =
    quantos === 0
      ? `ainda não tenho nenhuma informação registrada sobre ${doAluno(alunoNome)}`
      : `tenho só ${quantos} ${quantos === 1 ? "informação registrada" : "informações registradas"} sobre ${doAluno(alunoNome)}`;
  const faltam = MINIMO_DE_REGISTROS - quantos;
  return `${saudacao(nome, vez)}Para fazer o parecer, preciso de pelo menos ${MINIMO_DE_REGISTROS} informações sobre o aluno, e ${tem}. Me mande mais ${faltam} ${faltam === 1 ? "anotação" : "anotações"} sobre ${doAluno(alunoNome)} (como participa, o que já consegue, como se relaciona, a família) e depois me peça o parecer de novo. Assim eu não invento nada.`;
}

/** Aviso enquanto o parecer é escrito (leva alguns segundos). */
export function respostaParecerPreparando(
  alunoNome: string,
  nome?: string | null,
  vez = 0,
): string {
  return `${saudacao(nome, vez)}Estou escrevendo o parecer de ${doAluno(alunoNome)} com o que você registrou. Em instantes o PDF chega aqui.`;
}

/** Legenda do PDF. */
export function legendaDoParecer(alunoNome: string, quantos: number, custo: number): string {
  return `Parecer de ${alunoNome}, feito com ${quantos} ${quantos === 1 ? "informação registrada" : "informações registradas"}. Usou ${custo} créditos, como no app. Revise antes de entregar à família.`;
}

export function respostaParecerSemCredito(nome?: string | null, vez = 0): string {
  return `${saudacao(nome, vez)}Seus créditos não são suficientes para um parecer agora. Veja o seu saldo no app e depois me peça de novo.`;
}

export function respostaParecerFalhou(alunoNome: string, nome?: string | null, vez = 0): string {
  return `${saudacao(nome, vez)}Não consegui fazer o parecer de ${doAluno(alunoNome)} agora e nenhum crédito foi usado. Tente de novo em alguns minutos ou faça pelo app, em Pareceres.`;
}

/** Troca o que a fonte do PDF não escreve (aspas curvas, travessão, emoji). */
export function textoParaPdf(s: string): string {
  return (s || "")
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\u00a0/g, " ")
    .replace(/[^\n\x20-\x7e\xa1-\xff]/g, "")
    .replace(/[ \t]+/g, " ");
}

/** Quebra um parágrafo em linhas que cabem na largura (medida pela função). */
export function quebrarLinhas(paragrafo: string, cabe: (linha: string) => boolean): string[] {
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of paragrafo.split(/\s+/).filter(Boolean)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (cabe(tentativa) || !atual) atual = tentativa;
    else {
      linhas.push(atual);
      atual = palavra;
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}
