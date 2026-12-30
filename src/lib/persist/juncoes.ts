import { JUNCOES_DA_INCLUSAO } from "@/lib/inclusao/juntarAparelhos";
import type { Juntar } from "./juntar";

// As chaves que sabem juntar o aparelho com a conta quando os dois mudaram sem
// terem se falado. Nas outras, continua valendo um lado só (veja sincronia.ts).
const JUNCOES: Record<string, Juntar> = { ...JUNCOES_DA_INCLUSAO };

/** A regra para juntar os dois lados desta chave, se ela tiver uma. */
export function juncaoDaChave(key: string): Juntar | undefined {
  return Object.prototype.hasOwnProperty.call(JUNCOES, key) ? JUNCOES[key] : undefined;
}
