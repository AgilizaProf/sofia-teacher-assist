import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Confere no navegador se quem abriu é admin. O `beforeLoad` só roda no
 * navegador quando a navegação é feita dentro do app; quem digitava
 * /admin direto na barra recebia a página montada no servidor (onde o
 * `beforeLoad` não confere nada) e via o painel. Aqui nada aparece até a
 * confirmação.
 */
function AdminGate() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        window.location.replace("/auth");
        return;
      }
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (!data) {
        await supabase.from("activity_events").insert({
          event_type: "admin_acesso_negado",
          route: "/admin",
          user_id: user.id,
          metadata: { motivo: "sem_permissao" },
        });
        window.location.replace("/");
        return;
      }
      if (vivo) setOk(true);
    })().catch(() => window.location.replace("/"));
    return () => {
      vivo = false;
    };
  }, []);
  return ok ? <Outlet /> : null;
}

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ name: "robots", content: "noindex, nofollow" }],
  }),
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      await supabase.from("activity_events").insert({
        event_type: "admin_acesso_negado",
        route: "/admin",
        user_id: null,
        metadata: { motivo: "sem_sessao" },
      });
      throw redirect({ to: "/auth" });
    }
    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();
    if (!data) {
      await supabase.from("activity_events").insert({
        event_type: "admin_acesso_negado",
        route: "/admin",
        user_id: user.id,
        metadata: { motivo: "sem_permissao" },
      });
      throw redirect({ to: "/" });
    }
  },
  component: AdminGate,
});
