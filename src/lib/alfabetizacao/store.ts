// Onde ficam as avaliações de leitura e de escrita: na conta da professora
// (app_snapshots, chave "alfa_dados"), como as outras telas do app.
import { useCallback, useMemo } from "react";
import { usePersistentState } from "@/lib/persist/usePersistentState";
import {
  ALFA_VAZIO,
  type AlfaDados,
  type AvaliacaoEscrita,
  type AvaliacaoLeitura,
  type FolhaGuardada,
} from "./tipos";

export const CHAVE_ALFA = "alfa_dados";

export {
  sanear,
  novoId,
  leiturasDoAluno,
  escritasDoAluno,
  dataCurta,
  resumoDoAluno,
} from "./resumo";
import { sanear, resumoDoAluno } from "./resumo";

/** Resumo de vários alunos, um por linha, para o contexto da Sofia. */
export function resumoParaSofia(
  d: AlfaDados,
  alunos: Array<{ id: string; nome: string; turma?: string }>,
  limite = 2800,
): string {
  const linhas: string[] = [];
  let total = 0;
  for (const a of alunos) {
    const r = resumoDoAluno(d, a.id, a.nome);
    if (!r) continue;
    const linha = `- ${a.nome}${a.turma ? ` (${a.turma})` : ""}: ${r}`;
    if (total + linha.length > limite) break;
    linhas.push(linha);
    total += linha.length + 1;
  }
  return linhas.join("\n");
}

export function useAlfaDados() {
  const [bruto, setBruto] = usePersistentState<AlfaDados>(CHAVE_ALFA, ALFA_VAZIO);
  const dados = useMemo(() => sanear(bruto), [bruto]);

  const salvarLeitura = useCallback(
    (l: AvaliacaoLeitura) =>
      setBruto((d) => ({ ...sanear(d), leituras: [...sanear(d).leituras, l] })),
    [setBruto],
  );
  const salvarEscrita = useCallback(
    (e: AvaliacaoEscrita) =>
      setBruto((d) => {
        const s = sanear(d);
        const outras = s.escritas.filter((x) => x.id !== e.id);
        return { ...s, escritas: [...outras, e] };
      }),
    [setBruto],
  );
  const apagarLeitura = useCallback(
    (id: string) =>
      setBruto((d) => ({ ...sanear(d), leituras: sanear(d).leituras.filter((x) => x.id !== id) })),
    [setBruto],
  );
  const apagarEscrita = useCallback(
    (id: string) =>
      setBruto((d) => ({ ...sanear(d), escritas: sanear(d).escritas.filter((x) => x.id !== id) })),
    [setBruto],
  );
  const salvarMetas = useCallback(
    (metas: Record<string, number>) => setBruto((d) => ({ ...sanear(d), metas })),
    [setBruto],
  );

  /** Guarda a folha impressa (ficam as 40 mais novas). */
  const salvarFolha = useCallback(
    (f: FolhaGuardada) =>
      setBruto((d) => {
        const s = sanear(d);
        const outras = (s.folhas || []).filter((x) => x.cod !== f.cod);
        return { ...s, folhas: [...outras, f].slice(-40) };
      }),
    [setBruto],
  );
  /**
   * Grava os níveis marcados em uma folha. Se a mesma folha for enviada de
   * novo, troca o que tinha sido gravado dela para estes alunos (não duplica).
   */
  const salvarLeiturasDaFolha = useCallback(
    (cod: number, novas: AvaliacaoLeitura[]) =>
      setBruto((d) => {
        const s = sanear(d);
        const ids = new Set(novas.map((n) => n.alunoId));
        const resto = s.leituras.filter((l) => !(l.folha === cod && ids.has(l.alunoId)));
        return { ...s, leituras: [...resto, ...novas] };
      }),
    [setBruto],
  );

  return {
    dados,
    salvarLeitura,
    salvarEscrita,
    apagarLeitura,
    apagarEscrita,
    salvarMetas,
    salvarFolha,
    salvarLeiturasDaFolha,
  };
}

/** Quem já tem leitura ou escrita registrada (pelo que foi salvo nas avaliações). */
export function alunosAvaliados(d: AlfaDados): Array<{ id: string; nome: string; turma?: string }> {
  const mapa = new Map<string, { id: string; nome: string; turma?: string }>();
  for (const x of [...d.leituras, ...d.escritas])
    mapa.set(x.alunoId, { id: x.alunoId, nome: x.alunoNome, turma: x.turma || undefined });
  return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
