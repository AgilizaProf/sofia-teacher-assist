// Junta o que está no aparelho com o que está na conta quando os dois mudaram
// sem terem se falado (um estava sem internet, ou a aba ficou aberta sem se
// atualizar). Em vez de ficar só com um lado, olha o que cada um mudou desde o
// que os dois tinham em comum (a base):
//   - o que só um lado mudou, vale;
//   - objetos são juntados campo a campo, e listas item a item, quando dá para
//     reconhecer os itens (pelo id, por exemplo);
//   - só quando os dois mudaram a mesma coisa de jeitos diferentes é que um lado
//     precisa vencer: o preferido.
// Sem a base (aparelhos que nunca se acertaram), fica tudo o que existe em
// qualquer lado.
import { mesmoConteudo } from "./sincronia";

/** Quem vence quando os dois lados mudaram a mesma coisa de jeitos diferentes. */
export type Preferir = "aparelho" | "conta";

export type OpcoesDeJuncao = {
  preferir: Preferir;
  /**
   * Como reconhecer o mesmo item nas duas listas. Por padrão, pelo `id` do
   * item; textos e números soltos são reconhecidos por eles mesmos.
   */
  idDe?: (item: unknown) => string | undefined;
};

/**
 * Junta as versões do aparelho e da conta de uma chave inteira. `base` é o que
 * as duas tinham em comum, quando o aparelho sabe.
 */
export type Juntar = (
  base: unknown,
  aparelho: unknown,
  conta: unknown,
  preferir: Preferir,
) => unknown;

type Objeto = Record<string, unknown>;

const ehObjeto = (v: unknown): v is Objeto =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Escolhe um valor olhando os três lados. Só chama `osDoisMudaram` quando o
 * aparelho e a conta mudaram o valor de jeitos diferentes.
 */
export function tresLados<T>(
  base: T | undefined,
  aparelho: T | undefined,
  conta: T | undefined,
  osDoisMudaram: (base: T | undefined, aparelho: T, conta: T) => T | undefined,
): T | undefined {
  if (mesmoConteudo(aparelho, conta)) return aparelho;
  if (mesmoConteudo(aparelho, base)) return conta;
  if (mesmoConteudo(conta, base)) return aparelho;
  // Apagado de um lado e mudado do outro: fica o que mudou, para não perder dado.
  if (aparelho === undefined) return conta;
  if (conta === undefined) return aparelho;
  return osDoisMudaram(base, aparelho, conta);
}

/** Junta as duas versões de um valor (veja o começo do arquivo). */
export function juntarValores(
  base: unknown,
  aparelho: unknown,
  conta: unknown,
  opcoes: OpcoesDeJuncao,
): unknown {
  return tresLados(base, aparelho, conta, (b, a, c) => {
    if (ehObjeto(a) && ehObjeto(c)) return juntarObjetos(ehObjeto(b) ? b : {}, a, c, opcoes);
    if (Array.isArray(a) && Array.isArray(c)) {
      const lista = juntarListas(Array.isArray(b) ? b : [], a, c, opcoes);
      if (lista) return lista;
    }
    return opcoes.preferir === "aparelho" ? a : c;
  });
}

function juntarObjetos(base: Objeto, aparelho: Objeto, conta: Objeto, opcoes: OpcoesDeJuncao) {
  const junto: Objeto = {};
  for (const campo of new Set([...Object.keys(aparelho), ...Object.keys(conta)])) {
    const valor = juntarValores(base[campo], aparelho[campo], conta[campo], opcoes);
    if (valor !== undefined) junto[campo] = valor;
  }
  return junto;
}

function idPadrao(item: unknown): string | undefined {
  if (typeof item === "string" || typeof item === "number") return `=${item}`;
  if (!ehObjeto(item)) return undefined;
  const id = item.id;
  return typeof id === "string" || typeof id === "number" ? `#${id}` : undefined;
}

/** Os itens da lista pelo que os identifica, ou nada se algum não tem identidade ou ela se repete. */
function porIdentidade(lista: unknown[], idDe: (item: unknown) => string | undefined) {
  const itens = new Map<string, unknown>();
  for (const item of lista) {
    const id = idDe(item);
    if (id === undefined || itens.has(id)) return null;
    itens.set(id, item);
  }
  return itens;
}

/**
 * Junta duas listas item a item. Devolve nada quando não dá para reconhecer os
 * itens (aí a lista vale inteira, do lado preferido).
 */
function juntarListas(
  base: unknown[],
  aparelho: unknown[],
  conta: unknown[],
  opcoes: OpcoesDeJuncao,
): unknown[] | null {
  const idDe = opcoes.idDe ?? idPadrao;
  const doAparelho = porIdentidade(aparelho, idDe);
  const daConta = porIdentidade(conta, idDe);
  if (!doAparelho || !daConta) return null;
  const daBase = porIdentidade(base, idDe) ?? new Map<string, unknown>();

  // A ordem é a do aparelho. O que só existe na conta entra antes do item que
  // vinha depois dele na conta (ou no fim, se não havia nenhum).
  const junto: unknown[] = [];
  const posicao = new Map<string, number>();
  for (const [id, item] of doAparelho) {
    const valor = juntarValores(daBase.get(id), item, daConta.get(id), opcoes);
    if (valor === undefined) continue;
    posicao.set(id, junto.length);
    junto.push(valor);
  }
  const entradas: Array<{ antesDe: number; itens: unknown[] }> = [];
  let soDaConta: unknown[] = [];
  for (const [id, item] of daConta) {
    if (doAparelho.has(id)) {
      const onde = posicao.get(id);
      if (onde !== undefined && soDaConta.length) {
        entradas.push({ antesDe: onde, itens: soDaConta });
        soDaConta = [];
      }
      continue;
    }
    const valor = juntarValores(daBase.get(id), undefined, item, opcoes);
    if (valor !== undefined) soDaConta.push(valor);
  }
  // De trás para a frente, para as posições anotadas continuarem valendo.
  for (const { antesDe, itens } of entradas.sort((x, y) => y.antesDe - x.antesDe)) {
    junto.splice(antesDe, 0, ...itens);
  }
  return [...junto, ...soDaConta];
}
