import type { Atividade } from "./catalogo";

// Passo a passo da tela Cadernos prontos (igual à de Vídeos): primeiro o ano,
// depois a disciplina (ou o tema, na Educação Infantil), depois as fichas.

export const ANOS = ["Educação Infantil", "1º ano", "2º ano", "3º ano", "4º ano", "5º ano"];
const COMPONENTES = [
  "Língua Portuguesa",
  "Matemática",
  "Ciências",
  "História",
  "Geografia",
  "Temas do ano",
];
export const JOGOS = "Jogos e passatempos";
export type OpcaoDoAno = {
  nome: string;
  n: number;
  desc?: string;
  filtro: (a: Atividade) => boolean;
};

/** Anos com fichas, na ordem da escola, e quantas fichas cada um tem. */
export function anosDoCatalogo(todas: readonly Atividade[]): [string, number][] {
  return ANOS.map((a): [string, number] => [
    a,
    a === "Educação Infantil"
      ? todas.filter((x) => x.etapa === "infantil").length
      : todas.filter((x) => !x.jogo && x.ano === a).length,
  ]).filter(([, n]) => n > 0);
}

/** O passo 2: disciplinas do ano (ou temas, na Educação Infantil). */
export function opcoesDoAno(todas: readonly Atividade[], ano: string): OpcaoDoAno[] {
  if (ano === "Educação Infantil") {
    const m = new Map<string, number>();
    for (const a of todas)
      if (a.etapa === "infantil" && a.tema) m.set(a.tema, (m.get(a.tema) ?? 0) + 1);
    return [...m.entries()]
      .sort((x, y) => x[0].localeCompare(y[0], "pt-BR"))
      .map(([tema, n]) => ({
        nome: tema,
        n,
        filtro: (a: Atividade) => a.etapa === "infantil" && a.tema === tema,
      }));
  }
  const m = new Map<string, number>();
  for (const a of todas)
    if (!a.jogo && a.ano === ano) m.set(a.componente, (m.get(a.componente) ?? 0) + 1);
  const ordem = (c: string) => {
    const i = COMPONENTES.indexOf(c);
    return i < 0 ? 99 : i;
  };
  const opcoes: OpcaoDoAno[] = [...m.entries()]
    .sort((x, y) => ordem(x[0]) - ordem(y[0]) || x[0].localeCompare(y[0], "pt-BR"))
    .map(([comp, n]) => ({
      nome: comp,
      n,
      filtro: (a: Atividade) => !a.jogo && a.ano === ano && a.componente === comp,
    }));
  const jogos = todas.filter((a) => a.jogo).length;
  if (opcoes.length > 0 && jogos > 0)
    opcoes.push({ nome: JOGOS, n: jogos, desc: "do 1º ao 5º ano", filtro: (a) => a.jogo });
  return opcoes;
}

/** Seção do cartão: o caderno (jogos) ou o tema; nada nas fichas comuns. */
export function secaoDe(a: Atividade): string {
  if (a.jogo) return a.caderno ?? "Caderno de Jogos";
  return a.tema ?? "";
}
