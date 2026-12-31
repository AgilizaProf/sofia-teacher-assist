// Como juntar os dados da Inclusão quando o celular e o computador mudaram sem
// terem se falado (um estava sem internet, por exemplo). Todas as chaves abaixo
// guardam os dados por aluno. As regras gerais estão em lib/persist/juntar.ts.
import { juntarValores, tresLados, type Juntar, type Preferir } from "@/lib/persist/juntar";

type Objeto = Record<string, unknown>;

const ehObjeto = (v: unknown): v is Objeto =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Registros, planos e textos: aluno por aluno, item por item (pelo id), campo por campo. */
const campoACampo: Juntar = (base, aparelho, conta, preferir) =>
  juntarValores(base, aparelho, conta, { preferir });

/** Na anamnese, o eixo é reconhecido pelo nome e o item pela descrição. */
const itemDaAnamnese = (item: unknown): string | undefined => {
  if (!ehObjeto(item)) return undefined;
  if (typeof item.l === "string") return `eixo:${item.l}`;
  if (typeof item.d === "string") return `item:${item.d}`;
  return undefined;
};
const anamnese: Juntar = (base, aparelho, conta, preferir) =>
  juntarValores(base, aparelho, conta, { preferir, idDe: itemDaAnamnese });

/** Junta aluno por aluno, com uma regra própria para quando os dois lados mudaram o mesmo aluno. */
function porAluno(
  doMesmoAluno: (base: unknown, aparelho: unknown, conta: unknown, preferir: Preferir) => unknown,
): Juntar {
  return (base, aparelho, conta, preferir) => {
    if (!ehObjeto(aparelho) || !ehObjeto(conta)) return preferir === "aparelho" ? aparelho : conta;
    const emComum = ehObjeto(base) ? base : {};
    const junto: Objeto = {};
    for (const aluno of new Set([...Object.keys(aparelho), ...Object.keys(conta)])) {
      const valor = tresLados(emComum[aluno], aparelho[aluno], conta[aluno], (b, a, c) =>
        doMesmoAluno(b, a, c, preferir),
      );
      if (valor !== undefined) junto[aluno] = valor;
    }
    return junto;
  };
}

/** Qual dos dois PEIs foi salvo por último, quando dá para saber. */
function salvoPorUltimo(aparelho: unknown, conta: unknown): Preferir | undefined {
  const quando = (pei: unknown) =>
    ehObjeto(pei) && typeof pei.atualizadoEm === "string" ? Date.parse(pei.atualizadoEm) : NaN;
  const noAparelho = quando(aparelho);
  const naConta = quando(conta);
  if (Number.isNaN(noAparelho) && Number.isNaN(naConta)) return undefined;
  if (Number.isNaN(naConta)) return "aparelho";
  if (Number.isNaN(noAparelho)) return "conta";
  if (noAparelho === naConta) return undefined;
  return noAparelho > naConta ? "aparelho" : "conta";
}

/**
 * PEI: as partes escritas em cada aparelho ficam todas. Se a mesma parte foi
 * escrita nos dois, vale a do PEI salvo por último.
 */
const pei = porAluno((base, aparelho, conta, preferir) =>
  juntarValores(base, aparelho, conta, { preferir: salvoPorUltimo(aparelho, conta) ?? preferir }),
);

/** Parecer: é um texto só, escrito de uma vez. Não mistura os dois. */
const parecer = porAluno((_base, aparelho, conta, preferir) =>
  preferir === "aparelho" ? aparelho : conta,
);

/** A regra de cada chave da Inclusão que guarda dados dos alunos. */
export const JUNCOES_DA_INCLUSAO: Record<string, Juntar> = {
  inc_reg: campoACampo,
  inc_plans: campoACampo,
  inc_anam: anamnese,
  inc_anam_obs_geral: campoACampo,
  inc_pei: pei,
  inc_parecer: parecer,
};
