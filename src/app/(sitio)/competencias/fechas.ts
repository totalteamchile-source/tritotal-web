const fmt = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" });

/** "07 nov 2026" o "07–08 nov 2026" si dura más de un día. Sirve en servidor y cliente. */
export const fmtRange = (from: string, to?: string) => {
  if (!to || to === from) return fmt(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${from.slice(8)}–${fmt(to)}`;
  return `${fmt(from)} – ${fmt(to)}`;
};
