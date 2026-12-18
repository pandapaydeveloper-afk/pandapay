const ARS_TIMEZONE = "America/Argentina/Buenos_Aires";

function getArsParts(isoOrDate: string | Date) {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return null;

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: ARS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const byType = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  const rawHour = byType("hour");
  const hour = rawHour === "24" ? "00" : rawHour;

  return {
    day: byType("day"),
    month: byType("month"),
    year: byType("year"),
    hour,
    minute: byType("minute"),
  };
}

/**
 * Formato determinístico 24h ("22:30") idéntico en SSR y navegador.
 */
export function formatTimeArs(isoOrDate: string | Date): string {
  const p = getArsParts(isoOrDate);
  return p ? `${p.hour}:${p.minute}` : "";
}

/**
 * Formato determinístico DD/MM/YYYY idéntico en SSR y navegador.
 */
export function formatDateArs(isoOrDate: string | Date): string {
  const p = getArsParts(isoOrDate);
  return p ? `${p.day}/${p.month}/${p.year}` : "";
}

/**
 * Formato determinístico DD/MM/YYYY HH:mm idéntico en SSR y navegador.
 */
export function formatDateTimeArs(isoOrDate: string | Date): string {
  const p = getArsParts(isoOrDate);
  return p ? `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}` : "";
}

/**
 * Formato corto DD/MM HH:mm idéntico en SSR y navegador.
 */
export function formatShortDateTimeArs(isoOrDate: string | Date): string {
  const p = getArsParts(isoOrDate);
  return p ? `${p.day}/${p.month} ${p.hour}:${p.minute}` : "";
}
