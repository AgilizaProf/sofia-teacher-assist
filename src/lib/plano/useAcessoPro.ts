import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { temProPago } from "@/lib/plano/acessoPro";

export type AcessoPro = {
  /** Já sabemos a resposta (antes disso, não mostre nem cadeado nem conteúdo). */
  ready: boolean;
  isAdmin: boolean;
  /** Plano PRO pago (ou dado por um admin). */
  pro: boolean;
  /** Abre cadernos e vídeos: PRO ou admin. */
  aberto: boolean;
};

const FECHADO: AcessoPro = { ready: true, isAdmin: false, pro: false, aberto: false };

/** Diz se a conta abre o conteúdo do plano PRO (cadernos e vídeos). */
export function useAcessoPro(): AcessoPro {
  const [estado, setEstado] = useState<AcessoPro>({ ...FECHADO, ready: false });

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          if (!cancel) setEstado(FECHADO);
          return;
        }
        const [papel, assinatura] = await Promise.all([
          supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", user.id)
            .eq("role", "admin")
            .maybeSingle(),
          supabase
            .from("subscriptions")
            .select("plano, source, status, current_period_end, granted_by")
            .eq("user_id", user.id)
            .maybeSingle(),
        ]);
        if (cancel) return;
        const isAdmin = !!papel.data;
        const pro = temProPago(assinatura.data);
        setEstado({ ready: true, isAdmin, pro, aberto: isAdmin || pro });
      } catch {
        if (!cancel) setEstado(FECHADO);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  return estado;
}
