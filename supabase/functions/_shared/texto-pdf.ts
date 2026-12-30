// Texto para PDFs montados no servidor (fonte padrão Helvetica).

/** Troca o que a fonte do PDF não escreve (aspas curvas, travessão, emoji). */
export function textoParaPdf(s: string): string {
  return (s || "")
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\u00a0/g, " ")
    .replace(/[^\n\x20-\x7e\xa1-\xff]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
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
