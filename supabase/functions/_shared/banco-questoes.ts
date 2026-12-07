// Entrega uma parte do banco de questões (52 mil questões, com gabarito) só
// para quem está logado.
//
// O banco (~6,4 MB) não cabe em uma única função publicada, então ele vai
// dividido em partes, uma por função (banco-questoes-1, -2, -3). A tela de
// Questões pede as partes em paralelo e junta os pedaços na ordem.
// Os arquivos _gerado/parte.ts são criados por scripts/empacotar-banco-questoes.mjs.
import { userIdFromAuthHeader } from "./ai-budget.ts";
import { corsHeaders } from "./sofia-router.ts";

const cors = {
  ...corsHeaders,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "x-banco-versao, x-banco-parte",
};

export function servirParteDoBanco(base64: string, versao: string, parte: string) {
  // Decodifica uma vez por instância da função.
  let bytes: Uint8Array | null = null;
  const pedaco = () => {
    if (!bytes) {
      const bin = atob(base64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  };

  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });

    const userId = await userIdFromAuthHeader(req.headers.get("Authorization"));
    if (!userId) {
      return new Response(
        JSON.stringify({ ok: false, error: "Sua sessão expirou. Entre de novo para abrir as Questões." }),
        { status: 401, headers: { ...cors, "Content-Type": "application/json" } },
      );
    }

    return new Response(pedaco(), {
      headers: {
        ...cors,
        "Content-Type": "application/octet-stream",
        "x-banco-versao": versao,
        "x-banco-parte": parte,
        // Só o navegador da própria professora guarda (nunca um cache compartilhado).
        "Cache-Control": "private, max-age=3600",
      },
    });
  });
}
