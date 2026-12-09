// Helpers para consumo de créditos.
// Use APÓS sucesso da operação — nunca antes.
import { supabase } from "@/integrations/supabase/client";

export type ConsumirResult =
  | { ok: true; saldo: number }
  | { ok: false; motivo: "no_user" | "insuficiente" | "erro"; saldoAtual?: number; mensagem?: string };

export async function consumirCreditos(
  quantidade: number,
  descricao: string,
): Promise<ConsumirResult> {
  if (quantidade <= 0) return { ok: true, saldo: -1 };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, motivo: "no_user" };
  const { data, error } = await supabase.rpc("consumir_creditos" as any, {
    _user_id: user.id,
    _quantidade: quantidade,
    _descricao: descricao,
  });
  if (error) {
    if ((error as any).message?.includes("creditos_insuficientes")) {
      return { ok: false, motivo: "insuficiente", mensagem: error.message };
    }
    console.error("[consumirCreditos] erro:", error);
    return { ok: false, motivo: "erro", mensagem: error.message };
  }
  const saldo = Number((data as any)?.saldo ?? 0);
  return { ok: true, saldo };
}

// Helper de descrição padronizada para uso em documentos
export function descricaoDoc(tipo: string, nomeAluno?: string | null): string {
  return nomeAluno && nomeAluno.trim() ? `${tipo} — ${nomeAluno.trim()}` : tipo;
}
