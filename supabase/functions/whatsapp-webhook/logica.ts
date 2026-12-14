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
