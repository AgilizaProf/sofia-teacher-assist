// Partes puras do store de alfabetização (sem React nem banco): usadas também
// fora do navegador, na montagem do parecer pelo WhatsApp.
import {
  METAS_PADRAO,
  nomeNivelEscrita,
  nomeNivelLeitura,
  type AlfaDados,
  type AvaliacaoEscrita,
  type AvaliacaoLeitura,
} from "./tipos";
import { errosPorCategoria } from "./erros";

export function sanear(d: Partial<AlfaDados> | null | undefined): AlfaDados {
  return {
    leituras: Array.isArray(d?.leituras) ? d!.leituras : [],
    escritas: Array.isArray(d?.escritas) ? d!.escritas : [],
    metas: { ...METAS_PADRAO, ...(d?.metas && typeof d.metas === "object" ? d.metas : {}) },
    folhas: Array.isArray(d?.folhas) ? d!.folhas : [],
  };
}

export function novoId(prefixo: string): string {
  return `${prefixo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const porData = <T extends { data: string }>(a: T, b: T) => (a.data < b.data ? -1 : 1);

export function leiturasDoAluno(d: AlfaDados, alunoId: string): AvaliacaoLeitura[] {
  return d.leituras.filter((l) => l.alunoId === alunoId).sort(porData);
}

export function escritasDoAluno(d: AlfaDados, alunoId: string): AvaliacaoEscrita[] {
  return d.escritas.filter((e) => e.alunoId === alunoId).sort(porData);
}

export function dataCurta(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/**
 * Resumo em texto do que a professora confirmou sobre a leitura e a escrita
 * de um aluno. É o que vai para a Sofia e para o parecer.
 * Procura pelo id; se não achar, pelo nome (ex.: aluno recadastrado).
 */
export function resumoDoAluno(d: AlfaDados, alunoId: string, nome?: string): string {
  const igual = (x: { alunoId: string; alunoNome: string }) =>
    x.alunoId === alunoId ||
    (!!nome && x.alunoNome.trim().toLowerCase() === nome.trim().toLowerCase());
  const ls = d.leituras.filter(igual).sort(porData);
  const es = d.escritas.filter(igual).sort(porData);
  const partes: string[] = [];
  if (ls.length) {
    const u = ls[ls.length - 1];
    let t = `Leitura (${dataCurta(u.data)}): ${nomeNivelLeitura(u.nivel)}`;
    if (u.tipo === "texto" || u.tipo === "frases")
      t += `, ${u.pcpm} palavras certas por minuto, ${Math.round(u.precisao * 100)}% de acerto`;
    if (ls.length > 1) {
      const p = ls[0];
      t +=
        p.nivel === u.nivel
          ? `. Na primeira avaliação (${dataCurta(p.data)}) estava no mesmo nível`
          : `. Na primeira avaliação (${dataCurta(p.data)}) era ${nomeNivelLeitura(p.nivel)}`;
    }
    if (u.obs) t += `. Observação: ${u.obs}`;
    partes.push(t + ".");
  }
  if (es.length) {
    const u = es[es.length - 1];
    let t = `Escrita (${dataCurta(u.data)}): nível ${nomeNivelEscrita(u.nivel)}`;
    const cats = errosPorCategoria(u.erros)
      .filter((g) => g.cat.id !== "outro")
      .slice(0, 3)
      .map((g) => g.cat.nome);
    if (cats.length) t += `; ainda precisa de apoio em: ${cats.join(", ")}`;
    if (es.length > 1 && es[0].nivel !== u.nivel)
      t += `. Na primeira produção (${dataCurta(es[0].data)}) era ${nomeNivelEscrita(es[0].nivel)}`;
    if (u.pontosFortes) t += `. Pontos fortes: ${u.pontosFortes}`;
    partes.push(t.replace(/\.+$/, "") + ".");
  }
  return partes.join(" ");
}
