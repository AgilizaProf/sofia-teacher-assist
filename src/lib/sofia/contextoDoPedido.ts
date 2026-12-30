// O que o próprio pedido já diz (ano, etapa, assunto) vira um bloco de contexto
// para a Sofia: ela não pergunta de novo o nível de ensino e recebe as
// habilidades oficiais da BNCC daquele ano, para não inventar códigos.

import {
  carregarBncc,
  COMPONENTES,
  itensBncc,
  type ItemBncc,
  type NivelBncc,
} from "@/lib/pei/bncc";

function norm(v: string): string {
  return (v || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

const ORDINAIS: Record<string, number> = {
  primeiro: 1,
  segundo: 2,
  terceiro: 3,
  quarto: 4,
  quinto: 5,
  sexto: 6,
  setimo: 7,
  oitavo: 8,
  nono: 9,
};

/**
 * Nível que a mensagem diz com todas as letras. Mais rígido que o leitor do
 * campo "ano" da turma: "crianças de 5 anos" ou "2 atividades" não contam.
 */
export function nivelDoPedido(texto: string): NivelBncc | null {
  // A página inicial acrescenta "[Contexto: Turma: PRÉ 2 …]" depois do pedido.
  // O que a professora escreveu vale mais: "Frações para o quarto ano" é 4º ano,
  // mesmo que a turma selecionada seja outra. O contexto só decide se ela não disse.
  const corte = texto.search(/\n*\[Contexto:/);
  if (corte >= 0) {
    return nivelSoDoTexto(texto.slice(0, corte)) ?? nivelSoDoTexto(texto.slice(corte));
  }
  return nivelSoDoTexto(texto);
}

function nivelSoDoTexto(texto: string): NivelBncc | null {
  const t = norm(texto);
  if (!t.trim()) return null;
  if (/\b(bercario|bebes)\b/.test(t)) return { etapa: "ei", grupo: 1 };
  if (/\b(maternal|creche)\b/.test(t)) return { etapa: "ei", grupo: 2 };
  if (/\bpre[- ]?escola\b|\bpre\s*(i{1,2}|[12])\b|\beducacao infantil\b/.test(t))
    return { etapa: "ei", grupo: 3 };
  if (/\bensino medio\b|\b[1-3]\s*[aª]\s*serie\b/.test(t)) return { etapa: "em" };
  const n = /\b([1-9])\s*[ºo°]?\s*ano\b/.exec(t);
  if (n) return { etapa: "ef", ano: parseInt(n[1], 10) };
  const o = /\b(primeiro|segundo|terceiro|quarto|quinto|sexto|setimo|oitavo|nono)\s+ano\b/.exec(t);
  if (o) return { etapa: "ef", ano: ORDINAIS[o[1]] };
  return null;
}

export function nomeCompletoDoNivel(n: NivelBncc): string {
  if (n.etapa === "ei") return "Educação Infantil";
  if (n.etapa === "em") return "Ensino Médio";
  return `${n.ano}º ano do Ensino Fundamental — ${n.ano <= 5 ? "Anos Iniciais" : "Anos Finais"}`;
}

const VAZIAS = new Set(
  (
    "para com uma uns umas que por sobre como mais dos das nos nas aos pelo pela esse essa isso este esta " +
    "quero queria preciso crie criar faca fazer gere gerar monte montar atividade atividades exercicio " +
    "exercicios aula aulas plano turma alunos aluno ano anos ensino fundamental iniciais finais infantil " +
    "medio imprimir gabarito sofia favor pode poderia tema assunto trabalhar ensinar primeiro segundo " +
    "terceiro quarto quinto sexto setimo oitavo nono problemas"
  ).split(" "),
);

function raiz(p: string): string {
  if (p.length <= 4) return p;
  return p
    .replace(/(oes|aes)$/, "ao")
    .replace(/ais$/, "al")
    .replace(/(es|s)$/, "");
}

function termos(texto: string): string[] {
  return [
    ...new Set(
      norm(texto)
        .split(/[^a-z0-9]+/)
        .filter((p) => p.length > 3 && !VAZIAS.has(p))
        .map(raiz),
    ),
  ];
}

/** Habilidades do nível que falam do assunto pedido, as mais próximas primeiro. */
export function habilidadesDoAssunto(
  porComponente: Array<{ nome: string; itens: ItemBncc[] }>,
  texto: string,
  max = 10,
): Array<ItemBncc & { componente: string }> {
  const ts = termos(texto);
  if (!ts.length) return [];
  const achados: Array<ItemBncc & { componente: string; pontos: number }> = [];
  for (const c of porComponente) {
    for (const it of c.itens) {
      const palavras = new Set(
        norm(it.t)
          .split(/[^a-z0-9]+/)
          .map(raiz),
      );
      const pontos = ts.filter((t) => palavras.has(t)).length;
      if (pontos > 0) achados.push({ ...it, componente: c.nome, pontos });
    }
  }
  return achados
    .sort((a, b) => b.pontos - a.pontos || a.cod.localeCompare(b.cod))
    .slice(0, max)
    .map(({ pontos: _pontos, ...resto }) => resto);
}

/**
 * Bloco para o contexto da Sofia, a partir das mensagens da professora (a mais
 * recente por último). Vazio quando nenhuma mensagem diz o ano ou a etapa.
 */
export async function contextoDoPedido(mensagens: string[]): Promise<string> {
  let nivel: NivelBncc | null = null;
  for (let i = mensagens.length - 1; i >= 0 && !nivel; i--) nivel = nivelDoPedido(mensagens[i]);
  if (!nivel) return "";
  const linhas = [
    "===== PEDIDO ATUAL =====",
    `Nível de ensino deste pedido: ${nomeCompletoDoNivel(nivel)}. A própria mensagem do(a) educador(a) já informou isso: NÃO pergunte o nível de ensino nem o ano. Esse nível vale para este pedido mesmo que a turma cadastrada seja de outro ano.`,
    "Se o pedido já diz o ano e o assunto, entregue o material nesta resposta, no formato das regras, sem fazer perguntas antes. No máximo, ofereça ajustes ao final.",
    "Comece direto pela resposta: nunca escreva o seu raciocínio, os seus passos internos nem frases como 'o usuário pediu'.",
  ];
  try {
    const dados = await carregarBncc();
    const porComponente = COMPONENTES[nivel.etapa].map((c) => ({
      nome: c.nome,
      itens: itensBncc(dados, nivel as NivelBncc, c.k),
    }));
    const assunto = mensagens.slice(-3).join(" ");
    const habs = habilidadesDoAssunto(porComponente, assunto);
    if (habs.length) {
      linhas.push(
        "Habilidades oficiais da BNCC para este nível, ligadas ao assunto (texto oficial):",
        ...habs.map((h) => `- ${h.cod} (${h.componente}): ${h.t}`),
      );
    }
  } catch {
    /* sem a lista, valem as regras abaixo */
  }
  linhas.push(
    "Regras para códigos de habilidade: cite somente códigos que estejam na lista acima ou no currículo municipal fornecido neste contexto, com o texto oficial, sem mudar o sentido e sem escrever '(Adaptado)'. Nunca invente código nem descrição. Só diga que uma habilidade é do currículo municipal se ela estiver escrita neste contexto; caso contrário, chame de BNCC. Se nenhuma habilidade servir, não cite código.",
    "===== FIM DO PEDIDO ATUAL =====",
  );
  return linhas.join("\n");
}
