import "server-only";
import { getPerfil, supabaseAuth } from "./auth";
import { isAuthConfigured } from "./env";
import { supabaseAdmin } from "./supabase";

/** Colecciones de la app "Mi plan" (ver supabase/migrations/0010_mi_plan.sql). */
export const COLECCIONES = ["athletes", "plans", "profiles", "progress", "acts", "races"] as const;
export type Coleccion = (typeof COLECCIONES)[number];

/** Lo que un alumno puede escribir en su propio documento. El plan y las carreras solo los edita el entrenador. */
export const ESCRIBE_ALUMNO: Coleccion[] = ["athletes", "profiles", "progress", "acts"];

export type Sesion = { id: string; email: string; nombre: string | null; entrenador: boolean };

/** Usuario actual de la app: entrenador = usuario del panel (admin o entrenador); cualquier otro usuario es alumno. */
export async function getSesion(): Promise<Sesion | null> {
  if (!isAuthConfigured()) return null;
  const { data } = await (await supabaseAuth()).auth.getUser();
  const u = data.user;
  if (!u?.email) return null;
  const perfil = await getPerfil();
  const nombre = perfil?.nombre ?? (typeof u.user_metadata?.nombre === "string" ? u.user_metadata.nombre : null);
  return { id: u.id, email: u.email, nombre, entrenador: Boolean(perfil) };
}

export function miPlanDb() {
  const c = supabaseAdmin();
  if (!c) throw new Error("Supabase no está configurado.");
  return c.from("mi_plan_docs");
}
