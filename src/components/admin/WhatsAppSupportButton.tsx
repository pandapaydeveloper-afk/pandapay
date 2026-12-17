import { buildCommercialWhatsappHref } from "@/modules/payments/modalities";

interface WhatsAppSupportButtonProps {
  configuredNumber: string | null;
  venueName: string;
  venueCode?: string;
}

/**
 * Botón de contacto comercial por WhatsApp para el panel del dueño.
 * Nunca inventa un número: utiliza únicamente el configurado en global_settings o entorno.
 */
export function WhatsAppSupportButton({
  configuredNumber,
  venueName,
  venueCode,
}: WhatsAppSupportButtonProps) {
  const href = buildCommercialWhatsappHref(
    configuredNumber,
    venueName,
    venueCode,
  );

  if (!href) {
    return (
      <div
        className="glass-pill inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs text-zinc-400"
        title="Número comercial pendiente de configuración por Superadmin"
      >
        <span className="h-2 w-2 rounded-full bg-zinc-500" />
        WhatsApp comercial pendiente de configuración
      </div>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
    >
      <span>Consultar por WhatsApp comercial</span>
    </a>
  );
}
