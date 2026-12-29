// Perfil da professora em Educação Infantil (sem banco): usado pelo app e
// pelo parecer pedido no WhatsApp.
export function eiDoPerfil(
  p: { etapa_ensino?: string | null; nivel_ensino?: string | null } | null | undefined,
): boolean {
  return (
    p?.etapa_ensino === "ed_infantil" || (p?.nivel_ensino || "").toLowerCase().includes("infantil")
  );
}
