// Vídeos no Cloudflare R2 (bucket privado): listar e gerar link temporário.
// Usado pelo WhatsApp da Sofia. A função abrir-video tem a mesma lógica.
//
// Segredos (Supabase > Edge Functions > Secrets):
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
import { AwsClient } from "https://esm.sh/aws4fetch@1.0.20";

// Colados à mão no painel: tira espaços e caracteres invisíveis.
const segredo = (nome: string) => (Deno.env.get(nome) ?? "").replace(/[^\x21-\x7e]/g, "");

const CONTA = segredo("R2_ACCOUNT_ID");
const BUCKET = segredo("R2_BUCKET");
const CHAVE_ID = segredo("R2_ACCESS_KEY_ID");
const CHAVE_SECRETA = segredo("R2_SECRET_ACCESS_KEY");
const r2 =
  CONTA && BUCKET && CHAVE_ID && CHAVE_SECRETA
    ? new AwsClient({
        accessKeyId: CHAVE_ID,
        secretAccessKey: CHAVE_SECRETA,
        service: "s3",
        region: "auto",
      })
    : null;
const BASE = `https://${CONTA}.r2.cloudflarestorage.com/${encodeURIComponent(BUCKET)}`;
const EXTENSOES = /\.(mp4|m4v|webm|mov)$/i;

export const videosConfigurados = (): boolean => r2 !== null;

function decodificarXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

let cache: { em: number; chaves: string[] } | null = null;

/** Caminhos dos vídeos no bucket (guardado por 5 minutos). */
export async function listarChavesDeVideo(): Promise<string[]> {
  if (!r2) return [];
  if (cache && Date.now() - cache.em < 5 * 60 * 1000) return cache.chaves;
  const chaves: string[] = [];
  let token: string | null = null;
  for (let i = 0; i < 20; i++) {
    const url = new URL(BASE);
    url.searchParams.set("list-type", "2");
    url.searchParams.set("max-keys", "1000");
    if (token) url.searchParams.set("continuation-token", token);
    const r = await r2.fetch(url.toString());
    if (!r.ok) throw new Error(`R2 list ${r.status}`);
    const xml = await r.text();
    for (const m of xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)) {
      const chave = decodificarXml(m[1]);
      if (EXTENSOES.test(chave)) chaves.push(chave);
    }
    const prox = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1];
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml) || !prox) break;
    token = decodificarXml(prox);
  }
  cache = { em: Date.now(), chaves };
  return chaves;
}

/** Link para assistir que para de abrir depois de `segundos` (máximo do R2: 7 dias). */
export async function linkTemporarioDoVideo(chave: string, segundos: number): Promise<string> {
  if (!r2) throw new Error("R2 sem segredos");
  const validade = Math.max(60, Math.min(7 * 24 * 3600, Math.round(segundos)));
  const caminho = chave.split("/").map(encodeURIComponent).join("/");
  const url = new URL(`${BASE}/${caminho}`);
  url.searchParams.set("X-Amz-Expires", String(validade));
  const assinado = await r2.sign(url.toString(), { method: "GET", aws: { signQuery: true } });
  return assinado.url;
}
