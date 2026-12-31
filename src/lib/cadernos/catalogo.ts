// Catálogo real dos Cadernos AgilizaProf (PDFs do Drive "Atividades
// AgilizaProf > Cadernos"). O índice ficha por ficha (título, habilidades da
// BNCC e página de cada PDF) está em catalogo.json, gerado lendo os próprios
// PDFs. Os arquivos ficam no Storage, no bucket privado "cadernos", com o
// mesmo nome do arquivo no Drive. Quem envia é o admin, em /admin/cadernos.
//
// O JSON é carregado sob demanda (import dinâmico) para não pesar nas outras
// telas. A busca roda no aparelho, sem IA e sem gastar créditos.

import { supabase } from "@/integrations/supabase/client";
import { codigosBncc, type EtapaFolha, type TipoFolha } from "@/lib/cadernos/folhas";

export const CADERNOS_BUCKET = "cadernos";

// Quem abre: plano PRO pago e admin. O período grátis (e o PRO concedido) não
// abre. Regra em lib/plano/acessoPro.ts (temProPago / useAcessoPro).

export type TipoCaderno = TipoFolha | "jogos";

export const NOME_TIPO: Record<TipoCaderno, string> = {
  atividades: "Atividades",
  conceito: "Conceitos",
  fixacao: "Fixação",
  aprofundamento: "Aprofundamento",
  pcd: "Adaptado (PCD)",
  caderno_professor: "Caderno do professor",
  jogos: "Jogos",
};

// Ordem das fichas na tela e na impressão (pedido do Pedro, 30/12): conceito,
// aprofundamento (quando houver), atividade, adaptado (PCD) e fixação. O
// caderno do professor fica por último.
export const ORDEM_TIPO: TipoCaderno[] = [
  "conceito",
  "aprofundamento",
  "atividades",
  "pcd",
  "fixacao",
  "caderno_professor",
  "jogos",
];

/** Uma ficha dentro de um PDF. Nomes curtos para o JSON ficar leve. */
export type FichaCatalogo = {
  /** Número da ficha (o mesmo em todos os cadernos do ano e disciplina). */
  n: number;
  /** Título. */
  t: string;
  /** Códigos da BNCC. */
  h: string[];
  /** Página do PDF onde a ficha começa (null quando não deu para ler). */
  p: number | null;
  /** Quantas páginas a ficha ocupa, quando é mais de uma. */
  np?: number;
  /** Tema (Temas do ano, Educação Infantil) ou seção do caderno de jogos. */
  tema?: string;
  /** Números das atividades no caderno de jogos ("001–003", "C01–C03"). */
  c?: string;
};

export type CadernoCatalogo = {
  arquivo: string;
  etapa: EtapaFolha;
  componente: string;
  ano: string;
  tipo: TipoCaderno;
  tema?: string;
  /** Nome do caderno de jogos ("Caderno de Caça-palavras"). */
  titulo?: string;
  paginas: number | null;
  tamanho: number;
  fichas: FichaCatalogo[];
};

export type Catalogo = {
  versao: string;
  cadernos: CadernoCatalogo[];
  /** Texto oficial de cada código da BNCC usado nos cadernos. */
  bncc: Record<string, string>;
};

let cache: Promise<Catalogo> | null = null;
export function carregarCatalogo(): Promise<Catalogo> {
  if (!cache) {
    cache = import("./catalogo.json").then((m) => (m.default ?? m) as unknown as Catalogo);
    cache.catch(() => {
      cache = null;
    });
  }
  return cache;
}

/** Nome do caderno para mostrar: "Matemática · 3º ano · Fixação". */
export function nomeCaderno(c: CadernoCatalogo): string {
  if (c.tipo === "jogos") return c.titulo ?? "Caderno de Jogos";
  if (c.etapa === "infantil")
    return c.tema ? `Educação Infantil · ${c.tema}` : "Educação Infantil · Atividades";
  return `${c.componente} · ${c.ano} · ${NOME_TIPO[c.tipo]}`;
}

export const norm = (s: string) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// ---------------------------------------------------------------------------
// Atividade = uma ficha (mesmo número, ano e disciplina) com todos os PDFs
// onde ela aparece: atividades, conceitos, fixação, aprofundamento, PCD e
// caderno do professor.

export type PdfDaFicha = {
  tipo: TipoCaderno;
  arquivo: string;
  pagina: number | null;
  paginas: number;
};

export type Atividade = {
  chave: string;
  etapa: EtapaFolha;
  ano: string;
  componente: string;
  n: number;
  titulo: string;
  tema?: string;
  habilidades: string[];
  pdfs: PdfDaFicha[];
  /** Vem de um caderno de jogos (vale para o 1º ao 5º ano). */
  jogo: boolean;
  /** Nome do caderno de jogos, para mostrar e para a busca. */
  caderno?: string;
  /** Números das atividades no caderno de jogos ("001–003"). */
  codigo?: string;
};

/** Cadernos de jogos e passatempos servem a todos os anos do 1º ao 5º. */
export const TODOS_OS_ANOS = "1º ao 5º ano";

function chaveGrupo(c: CadernoCatalogo): string {
  if (c.etapa === "infantil" || c.tipo === "jogos") return c.arquivo;
  return `${c.etapa}|${c.ano}|${c.componente}`;
}

const atividadesCache = new WeakMap<Catalogo, Atividade[]>();
export function atividadesDoCatalogo(cat: Catalogo): Atividade[] {
  const pronto = atividadesCache.get(cat);
  if (pronto) return pronto;
  const mapa = new Map<string, Atividade>();
  for (const c of cat.cadernos) {
    for (const f of c.fichas) {
      const chave = `${chaveGrupo(c)}#${f.n}`;
      let a = mapa.get(chave);
      if (!a) {
        a = {
          chave,
          etapa: c.etapa,
          ano: c.ano,
          componente: c.componente,
          n: f.n,
          titulo: f.t,
          tema: f.tema ?? c.tema,
          habilidades: [],
          pdfs: [],
          jogo: c.tipo === "jogos",
          caderno: c.tipo === "jogos" ? nomeCaderno(c) : undefined,
          codigo: f.c,
        };
        mapa.set(chave, a);
      }
      // O título do caderno de atividades manda; os outros só completam.
      if (c.tipo === "atividades" && f.t) a.titulo = f.t;
      if (!a.tema && f.tema) a.tema = f.tema;
      for (const h of f.h) if (!a.habilidades.includes(h)) a.habilidades.push(h);
      a.pdfs.push({ tipo: c.tipo, arquivo: c.arquivo, pagina: f.p, paginas: f.np ?? 1 });
    }
  }
  const lista = [...mapa.values()];
  for (const a of lista)
    a.pdfs.sort((x, y) => ORDEM_TIPO.indexOf(x.tipo) - ORDEM_TIPO.indexOf(y.tipo));
  atividadesCache.set(cat, lista);
  return lista;
}

// ---------------------------------------------------------------------------
// Busca

export type FiltrosBusca = {
  etapa?: EtapaFolha | null;
  /** "3º ano", "Educação Infantil"... */
  ano?: string;
  componente?: string;
};

const PALAVRAS_VAZIAS = new Set([
  "a",
  "o",
  "as",
  "os",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "um",
  "uma",
  "para",
  "com",
  "por",
  "que",
  "ano",
  "anos",
  "caderno",
  "cadernos",
  "atividade",
  "atividades",
  "ficha",
  "fichas",
  "pdf",
]);

const COMPONENTES_SINONIMOS: Record<string, string> = {
  matematica: "Matemática",
  mat: "Matemática",
  portugues: "Língua Portuguesa",
  "lingua portuguesa": "Língua Portuguesa",
  lp: "Língua Portuguesa",
  ciencias: "Ciências",
  historia: "História",
  geografia: "Geografia",
  jogos: "Jogos",
  jogo: "Jogos",
};

/** Lê "3º ano", "3 ano", "terceiro ano" e "educação infantil" de um texto. */
function anoDoTexto(q: string): string | null {
  const t = norm(q);
  if (/infantil|\bei\b|creche|pre-escola|\bpre\b/.test(t)) return "Educação Infantil";
  const m = /\b([1-5])\s*[ºo°]?\s*ano\b/.exec(t);
  if (m) return `${m[1]}º ano`;
  const ext: Record<string, string> = {
    primeiro: "1",
    segundo: "2",
    terceiro: "3",
    quarto: "4",
    quinto: "5",
  };
  const e = /\b(primeiro|segundo|terceiro|quarto|quinto)\s+ano\b/.exec(t);
  return e ? `${ext[e[1]]}º ano` : null;
}

function componenteDoTexto(q: string): string | null {
  const t = ` ${norm(q)} `;
  for (const [k, v] of Object.entries(COMPONENTES_SINONIMOS)) {
    if (t.includes(` ${k} `)) return v;
  }
  return null;
}

/** Singular simples: frações → fracao, animais → animal, sons → son. */
function raiz(p: string): string {
  if (p.length <= 3) return p;
  return p
    .replace(/(oes|aes)$/, "ao")
    .replace(/ais$/, "al")
    .replace(/eis$/, "el")
    .replace(/s$/, "");
}

const raizesCache = new Map<string, string[]>();
function raizes(texto: string): string[] {
  let r = raizesCache.get(texto);
  if (!r) {
    r = norm(texto)
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .map(raiz);
    raizesCache.set(texto, r);
  }
  return r;
}

/** A palavra buscada bate com o começo de alguma palavra do texto. */
const temTermo = (palavrasTexto: string[], termo: string) =>
  palavrasTexto.some((w) => w.startsWith(termo));

export type ResultadoBusca = {
  atividades: Atividade[];
  cadernos: CadernoCatalogo[];
  /** O que a busca entendeu do texto digitado. */
  entendido: {
    ano: string | null;
    componente: string | null;
    codigos: string[];
    palavras: string[];
  };
};

/**
 * Busca por disciplina, ano, código da BNCC ou assunto ("frações",
 * "EF03MA09", "matemática 4º ano", "ciclo da água"). Todas as palavras
 * precisam aparecer (no título, no tema ou no texto oficial da habilidade).
 */
export function buscarNoCatalogo(
  cat: Catalogo,
  texto: string,
  filtros: FiltrosBusca = {},
): ResultadoBusca {
  const codigos = codigosBncc(texto);
  const ano = filtros.ano || anoDoTexto(texto);
  const componente = filtros.componente || componenteDoTexto(texto);

  let resto = norm(texto)
    .replace(/\b(?:ef|ei)\d{2}[a-z]{2}\d{2}\b/g, " ")
    .replace(/\b[1-5]\s*[ºo°]?\s*ano\b|\b(primeiro|segundo|terceiro|quarto|quinto)\s+ano\b/g, " ")
    .replace(/educacao infantil/g, " ");
  if (componente) {
    for (const [k, v] of Object.entries(COMPONENTES_SINONIMOS)) {
      if (v === componente) resto = ` ${resto} `.replace(new RegExp(` ${k} `, "g"), " ");
    }
  }
  const palavras = resto.split(/[^a-z0-9]+/).filter((p) => p.length > 1 && !PALAVRAS_VAZIAS.has(p));

  const passaFiltro = (etapa: EtapaFolha, a: string, comp: string, jogo: boolean) => {
    if (filtros.etapa && etapa !== filtros.etapa) return false;
    if (ano && a !== ano && !(ano !== "Educação Infantil" && a === TODOS_OS_ANOS)) return false;
    if (componente && comp !== componente && !(componente === "Jogos" && jogo)) return false;
    return true;
  };

  const termos = palavras.map(raiz);

  const atividades: Array<{ a: Atividade; pontos: number }> = [];
  for (const a of atividadesDoCatalogo(cat)) {
    if (!passaFiltro(a.etapa, a.ano, a.componente, a.jogo)) continue;
    let pontos = 0;
    if (codigos.length) {
      const bate = a.habilidades.filter((h) => codigos.includes(h)).length;
      if (!bate) continue;
      pontos += 10 * bate;
    }
    if (termos.length) {
      const tit = raizes(a.titulo);
      const tema = raizes(a.tema ?? "");
      const desc = raizes(a.habilidades.map((h) => cat.bncc[h] ?? "").join(" "));
      const cad = raizes(a.caderno ?? "");
      let todas = true;
      for (const t of termos) {
        if (temTermo(tit, t)) pontos += 5;
        else if (temTermo(tema, t)) pontos += 3;
        else if (temTermo(cad, t)) pontos += 2;
        else if (temTermo(desc, t)) pontos += 1;
        else {
          todas = false;
          break;
        }
      }
      if (!todas) continue;
    }
    if (!codigos.length && !termos.length && !ano && !componente) continue;
    atividades.push({ a, pontos });
  }
  atividades.sort(
    (x, y) =>
      y.pontos - x.pontos ||
      Number(x.a.jogo) - Number(y.a.jogo) ||
      x.a.ano.localeCompare(y.a.ano) ||
      x.a.componente.localeCompare(y.a.componente) ||
      (x.a.caderno ?? "").localeCompare(y.a.caderno ?? "") ||
      x.a.n - y.a.n,
  );

  // Cadernos inteiros: quando a busca é por disciplina/ano/tema, ou quando
  // algum caderno tem fichas encontradas.
  const comFicha = new Set(atividades.flatMap((x) => x.a.pdfs.map((p) => p.arquivo)));
  const cadernos = cat.cadernos.filter((c) => {
    if (!passaFiltro(c.etapa, c.ano, c.componente, c.tipo === "jogos")) return false;
    if (comFicha.has(c.arquivo)) return true;
    if (!codigos.length && !termos.length) return !!(ano || componente);
    if (c.tema && termos.length && termos.every((t) => temTermo(raizes(c.tema ?? ""), t)))
      return true;
    if (c.titulo && termos.length && termos.every((t) => temTermo(raizes(c.titulo ?? ""), t)))
      return true;
    return false;
  });

  return {
    atividades: atividades.map((x) => x.a),
    cadernos,
    entendido: { ano, componente, codigos, palavras },
  };
}

// ---------------------------------------------------------------------------
// Sugestão dentro da conversa com a Sofia: a professora escreve do jeito dela
// ("crie uma atividade de frações para o 4º ano") e daqui saem as fichas
// prontas que combinam. Não usa IA.

const PEDE_ATIVIDADE =
  /atividade|exerc[ií]cio|ficha|folh(a|inha)|tarefa|imprim|caderno|li[çc][ãa]o de casa|ca[çc]a[- ]?palavras?|cruzadinha|palavras? embaralhada|complete a palavra|banco de s[ií]labas|c[óo]digo secreto|labirinto de palavras|ligue e escreva|sudoku|ca[çc]a[- ]?n[úu]meros|pir[âa]mide de n[úu]meros|passatempo/i;

const PALAVRAS_DE_PEDIDO = new Set([
  "crie",
  "criar",
  "cria",
  "faca",
  "fazer",
  "faz",
  "quero",
  "queria",
  "preciso",
  "gere",
  "gerar",
  "monte",
  "montar",
  "sugira",
  "sugerir",
  "sugestao",
  "sugestoes",
  "manda",
  "mande",
  "pode",
  "poderia",
  "sobre",
  "minha",
  "meu",
  "meus",
  "minhas",
  "turma",
  "turmas",
  "aluno",
  "alunos",
  "aula",
  "aulas",
  "pronta",
  "pronto",
  "prontas",
  "imprimir",
  "impressao",
  "favor",
  "pra",
  "tema",
  "assunto",
  "exercicio",
  "exercicios",
  "tarefa",
  "tarefas",
  "folha",
  "folhas",
  "licao",
  "casa",
  "sala",
  "trabalhar",
  "ensinar",
  "ola",
  "oi",
  "sofia",
  "ajuda",
  "ajudar",
  "voce",
  "tem",
  "algum",
  "alguma",
  "bem",
  "legal",
  "simples",
  "facil",
  "dificil",
  "hoje",
  "amanha",
  "semana",
  "criancas",
  "crianca",
]);

// Pedidos que são de outra parte do app: não oferecem ficha pronta.
const PEDE_OUTRA_COISA =
  /parecer|\bpei\b|\bpdi\b|relat[oó]rio|planej|plano de aula|\bprovas?\b|simulado|\bjogos?\b|reuni[aã]o|agenda|bilhete|recado/i;
const VERBO_DE_PEDIR =
  /\b(quero|queria|preciso|precisava|crie|criar|cria|monte|montar|monta|fa[çc]a|gere|gerar|sugira|sugest[aã]o|sugest[oõ]es|me d[aáê]|me manda|me mande|tem algo|tem alguma)\b/i;

/**
 * A mensagem parece um pedido de atividade? Vale com a palavra ("atividade",
 * "exercício", "ficha"…), com um código da BNCC, com um verbo de pedir ("quero
 * algo sobre frações") ou quando é só o assunto e o ano ("frações 5º ano").
 */
export function pedeAtividade(texto: string): boolean {
  if (PEDE_ATIVIDADE.test(texto) || codigosBncc(texto).length > 0) return true;
  if (PEDE_OUTRA_COISA.test(texto)) return false;
  if (VERBO_DE_PEDIR.test(texto)) return true;
  const palavras = texto.trim().split(/\s+/).filter(Boolean);
  return palavras.length <= 8 && !/[?]/.test(texto) && anoDoTexto(texto) !== null;
}

/** Fichas prontas que combinam com o que a professora escreveu para a Sofia. */
export function sugerirParaConversa(cat: Catalogo, texto: string, max = 4): Atividade[] {
  if (!pedeAtividade(texto)) return [];
  const codigos = codigosBncc(texto);
  const ano = anoDoTexto(texto);
  const componente = componenteDoTexto(texto);
  let resto = norm(texto)
    .replace(/\b(?:ef|ei)\d{2}[a-z]{2}\d{2}\b/g, " ")
    .replace(/\b[1-5]\s*[ºo°]?\s*ano\b|\b(primeiro|segundo|terceiro|quarto|quinto)\s+ano\b/g, " ")
    .replace(/educacao infantil/g, " ");
  if (componente) {
    for (const [k, v] of Object.entries(COMPONENTES_SINONIMOS)) {
      if (v === componente) resto = ` ${resto} `.replace(new RegExp(` ${k} `, "g"), " ");
    }
  }
  const termos = [
    ...new Set(
      resto
        .split(/[^a-z0-9]+/)
        .filter((p) => p.length > 2 && !PALAVRAS_VAZIAS.has(p) && !PALAVRAS_DE_PEDIDO.has(p))
        .map(raiz),
    ),
  ];
  if (!codigos.length && !termos.length) return [];

  const achadas: Array<{ a: Atividade; pontos: number }> = [];
  for (const a of atividadesDoCatalogo(cat)) {
    // Os cadernos de jogos valem para qualquer ano do 1º ao 5º.
    // Com o ano no pedido, o jogo só entra quando a professora pede o jogo (abaixo).
    const jogoDeTodos = ano !== "Educação Infantil" && a.ano === TODOS_OS_ANOS;
    if (ano && a.ano !== ano && !jogoDeTodos) continue;
    if (componente && a.componente !== componente) continue;
    let pontos = 0;
    pontos += 10 * a.habilidades.filter((h) => codigos.includes(h)).length;
    const tit = raizes(a.titulo);
    const tema = raizes(a.tema ?? "");
    // "caça-palavras", "cruzadinha", "sudoku": o nome do caderno de jogos conta.
    const cad = a.jogo ? raizes((a.caderno ?? "").replace(/^Caderno de /i, "")) : [];
    let pediuOJogo = false;
    for (const t of termos) {
      if (temTermo(tit, t)) pontos += 5;
      else if (temTermo(cad, t)) {
        pontos += 4;
        pediuOJogo = true;
      } else if (temTermo(tema, t)) pontos += 3;
    }
    if (ano && a.ano !== ano && !pediuOJogo) continue;
    if (pontos > 0) achadas.push({ a, pontos });
  }
  achadas.sort(
    (x, y) =>
      y.pontos - x.pontos ||
      Number(x.a.jogo) - Number(y.a.jogo) ||
      x.a.ano.localeCompare(y.a.ano) ||
      x.a.n - y.a.n,
  );
  return achadas.slice(0, max).map((x) => x.a);
}

/**
 * Para a conversa: as fichas que batem com o pedido e, separadas, as parecidas
 * (mesma habilidade da BNCC, ou do mesmo ano e disciplina com o assunto no
 * texto oficial da habilidade). As parecidas aparecem sinalizadas na tela.
 */
export function sugestoesDaConversa(
  cat: Catalogo,
  texto: string,
): { prontas: Atividade[]; parecidas: Atividade[] } {
  const prontas = sugerirParaConversa(cat, texto, 4);
  if (!prontas.length) return { prontas, parecidas: [] };
  const jaTem = new Set(prontas.map((a) => a.chave));
  const codigos = new Set(prontas.flatMap((a) => a.habilidades));
  const grupos = new Set(prontas.map((a) => `${a.ano}|${a.componente}`));
  const termos = raizes(prontas[0].titulo).filter((t) => t.length > 3 && !PALAVRAS_VAZIAS.has(t));
  const achadas: Array<{ a: Atividade; pontos: number }> = [];
  for (const a of atividadesDoCatalogo(cat)) {
    if (jaTem.has(a.chave) || a.jogo) continue;
    let pontos = 10 * a.habilidades.filter((h) => codigos.has(h)).length;
    if (grupos.has(`${a.ano}|${a.componente}`)) {
      const desc = raizes(a.habilidades.map((h) => cat.bncc[h] ?? "").join(" "));
      const tit = raizes(a.titulo);
      for (const t of termos) {
        if (temTermo(tit, t)) pontos += 4;
        else if (temTermo(desc, t)) pontos += 2;
      }
    }
    // Só entra quem divide a habilidade ou tem o assunto no título (4 pontos ou mais).
    if (pontos >= 4) achadas.push({ a, pontos });
  }
  achadas.sort((x, y) => y.pontos - x.pontos || x.a.ano.localeCompare(y.a.ano) || x.a.n - y.a.n);
  return { prontas, parecidas: achadas.slice(0, 4).map((x) => x.a) };
}

// ---------------------------------------------------------------------------
// Sugestão para o Planejamento (bloco "Atividades em folha")

const CAMPOS_EI: Array<[string, string]> = [
  ["o eu", "EO"],
  ["corpo", "CG"],
  ["tracos", "TS"],
  ["escuta", "EF"],
  ["espacos", "ET"],
];

export function atividadesParaPlano(
  cat: Catalogo,
  busca: { etapa: EtapaFolha | null; ano?: string; componentes?: string[]; habilidades?: string[] },
): Atividade[] {
  if (!busca.etapa) return [];
  const anoNum = /\b([1-5])\b/.exec(norm(busca.ano ?? "").replace(/[ºo°]/g, " "))?.[1];
  const comps = (busca.componentes ?? []).map((c) => COMPONENTES_SINONIMOS[norm(c)] ?? c).map(norm);
  const habs = (busca.habilidades ?? []).map((h) => h.toUpperCase().trim()).filter(Boolean);
  if (busca.etapa === "infantil") {
    // Na Educação Infantil o filtro é o campo de experiência (EO, CG, TS, EF, ET).
    const siglas = comps.map((c) => CAMPOS_EI.find(([k]) => c.startsWith(k))?.[1]).filter(Boolean);
    return atividadesDoCatalogo(cat).filter((a) => {
      if (a.etapa !== "infantil") return false;
      if (habs.length) return a.habilidades.some((h) => habs.includes(h));
      if (siglas.length) return a.habilidades.some((h) => siglas.includes(h.slice(4, 6)));
      return true;
    });
  }
  return atividadesDoCatalogo(cat).filter((a) => {
    if (a.etapa !== busca.etapa || a.jogo) return false;
    if (busca.etapa === "fund1" && anoNum && !a.ano.startsWith(`${anoNum}º`)) return false;
    if (habs.length) return a.habilidades.some((h) => habs.includes(h));
    if (comps.length && !comps.includes(norm(a.componente))) return false;
    return true;
  });
}

// ---------------------------------------------------------------------------
// Abrir o PDF.
// Ficha: a função abrir-ficha devolve um PDF só com as páginas daquela ficha.
// Caderno inteiro (sem página): link temporário do Storage.

export async function urlDoPdf(arquivo: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(CADERNOS_BUCKET)
    .createSignedUrl(arquivo, 60 * 60);
  if (error || !data?.signedUrl) throw new Error(error?.message || "Não foi possível abrir o PDF.");
  return data.signedUrl;
}

/** Endereço (só neste aparelho) de um PDF com apenas as páginas da ficha. */
export async function urlDaFicha(arquivo: string, pagina: number): Promise<string> {
  const { data, error } = await supabase.functions.invoke("abrir-ficha", {
    body: { arquivo, pagina },
  });
  if (error) throw error;
  if (!(data instanceof Blob)) throw new Error("Não foi possível abrir a ficha.");
  const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
  // Libera a memória depois; a aba já carregou o PDF bem antes disso.
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
  return url;
}

/**
 * Abre numa aba nova: com página, só a ficha; sem página, o caderno inteiro.
 * A aba abre antes do pedido para o navegador não bloquear.
 */
export async function abrirPdf(arquivo: string, pagina?: number | null): Promise<void> {
  const aba = typeof window !== "undefined" ? window.open("", "_blank") : null;
  try {
    const url = pagina ? await urlDaFicha(arquivo, pagina) : await urlDoPdf(arquivo);
    if (aba) aba.location.href = url;
    else window.location.href = url;
  } catch (e) {
    aba?.close();
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Várias fichas em um PDF só (conceito, atividade, fixação, adaptado, caderno
// do professor e aprofundamento da mesma atividade, ou várias atividades):
// a professora manda imprimir tudo de uma vez.

export type FichaParaJuntar = { arquivo: string; pagina: number };

async function bytesDaFicha(f: FichaParaJuntar): Promise<ArrayBuffer> {
  const { data, error } = await supabase.functions.invoke("abrir-ficha", {
    body: { arquivo: f.arquivo, pagina: f.pagina },
  });
  if (error) throw error;
  if (!(data instanceof Blob)) throw new Error("Não foi possível abrir a ficha.");
  return data.arrayBuffer();
}

/** Baixa as fichas (3 por vez), junta na ordem dada e devolve o endereço do PDF. */
export async function urlDeVariasFichas(
  fichas: FichaParaJuntar[],
  aoAvancar?: (prontas: number, total: number) => void,
): Promise<string> {
  const unicas = fichas.filter(
    (f, i) => fichas.findIndex((g) => g.arquivo === f.arquivo && g.pagina === f.pagina) === i,
  );
  if (!unicas.length) throw new Error("Nenhuma ficha escolhida.");
  const partes: ArrayBuffer[] = new Array(unicas.length);
  let proxima = 0;
  let prontas = 0;
  const trabalhar = async () => {
    while (proxima < unicas.length) {
      const i = proxima++;
      partes[i] = await bytesDaFicha(unicas[i]);
      aoAvancar?.(++prontas, unicas.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, unicas.length) }, trabalhar));

  const { PDFDocument } = await import("pdf-lib");
  const tudo = await PDFDocument.create();
  for (const parte of partes) {
    const doc = await PDFDocument.load(parte, { updateMetadata: false });
    for (const pg of await tudo.copyPages(doc, doc.getPageIndices())) tudo.addPage(pg);
  }
  tudo.setTitle("Atividades AgilizaProf");
  const bytes = await tudo.save();
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
  return url;
}

/**
 * Abre as fichas juntas num PDF só, numa aba nova. A professora imprime pelo
 * botão de imprimir do próprio PDF. Não chamamos a impressão sozinhos: o
 * navegador ainda estava carregando o PDF e imprimia só parte das folhas
 * (a de conceito, por exemplo, ficava de fora).
 */
export async function imprimirVariasFichas(
  fichas: FichaParaJuntar[],
  aoAvancar?: (prontas: number, total: number) => void,
): Promise<void> {
  const aba = typeof window !== "undefined" ? window.open("", "_blank") : null;
  try {
    if (aba) {
      aba.document.title = "Preparando as fichas…";
      aba.document.body.innerHTML =
        '<p style="font-family:sans-serif;font-size:18px;padding:32px">Preparando as fichas para imprimir. Aguarde um instante…</p>';
    }
    const url = await urlDeVariasFichas(fichas, aoAvancar);
    if (aba) aba.location.href = url;
    else window.location.href = url;
  } catch (e) {
    aba?.close();
    throw e;
  }
}

/** Todas as fichas (de todos os tipos) de uma lista de atividades, na ordem. */
export function fichasDasAtividades(atividades: Atividade[]): FichaParaJuntar[] {
  return atividades.flatMap((a) =>
    a.pdfs.filter((p) => p.pagina).map((p) => ({ arquivo: p.arquivo, pagina: p.pagina as number })),
  );
}
