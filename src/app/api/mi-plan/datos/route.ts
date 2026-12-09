import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/server/supabase";
import { COLECCIONES, ESCRIBE_ALUMNO, getSesion, miPlanDb, type Coleccion } from "@/lib/server/miPlan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID_RE = /^[A-Za-z0-9-]{1,80}$/;
const MAX_DOC = 3_500_000; // bytes de JSON por documento (Vercel limita el cuerpo a ~4,5 MB)

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

/**
 * Datos de la app "Mi plan". Operaciones:
 *  get / set / delete de un documento, list de una colección (solo entrenador),
 *  crearAlumno y claveAlumno (solo entrenador).
 * Un alumno solo puede leer sus propios documentos y escribir su ficha, avance y actividades.
 */
export async function POST(req: NextRequest) {
  const yo = await getSesion();
  if (!yo) return fail("Inicia sesión para continuar.", 401);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Solicitud no válida.");
  const op = String(body.op ?? "");

  try {
    if (op === "crearAlumno" || op === "claveAlumno") {
      if (!yo.entrenador) return fail("Solo el entrenador puede gestionar cuentas.", 403);
      return op === "crearAlumno" ? crearAlumno(body) : claveAlumno(body);
    }

    const col = String(body.col ?? "") as Coleccion;
    if (!COLECCIONES.includes(col)) return fail("Colección no válida.");

    if (op === "list") {
      if (!yo.entrenador) return fail("Sin permiso.", 403);
      const { data, error } = await miPlanDb().select("id,data").eq("coleccion", col);
      if (error) throw error;
      return NextResponse.json({ ok: true, docs: data ?? [] });
    }

    const id = String(body.id ?? "");
    if (!ID_RE.test(id)) return fail("Documento no válido.");
    const propio = id === yo.id;

    if (op === "get") {
      if (!yo.entrenador && !propio) return fail("Sin permiso.", 403);
      const { data, error } = await miPlanDb().select("data").eq("coleccion", col).eq("id", id).maybeSingle();
      if (error) throw error;
      return NextResponse.json({ ok: true, exists: Boolean(data), data: data?.data ?? null });
    }

    if (op === "set") {
      if (!yo.entrenador && !(propio && ESCRIBE_ALUMNO.includes(col))) return fail("Sin permiso.", 403);
      const data = body.data;
      if (!data || typeof data !== "object" || Array.isArray(data)) return fail("Datos no válidos.");
      if (JSON.stringify(data).length > MAX_DOC) return fail("Los datos son demasiado grandes.", 413);
      const { error } = await miPlanDb().upsert({ coleccion: col, id, data, actualizado: new Date().toISOString() });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (op === "delete") {
      if (!yo.entrenador) return fail("Sin permiso.", 403);
      const { error } = await miPlanDb().delete().eq("coleccion", col).eq("id", id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    return fail("Operación no válida.");
  } catch (e) {
    console.error("mi-plan/datos", e);
    return fail("No se pudo completar la operación. ¿Ejecutaste la migración 0010_mi_plan.sql?", 500);
  }
}

/** Crea la cuenta de un alumno (correo + contraseña temporal) y lo agrega a la lista del entrenador. */
async function crearAlumno(body: Record<string, unknown>) {
  const nombre = String(body.nombre ?? "").trim().slice(0, 80);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!nombre) return fail("Escribe el nombre del alumno.");
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Correo no válido.");
  if (password.length < 8) return fail("La contraseña temporal debe tener al menos 8 caracteres.");

  const admin = supabaseAdmin()!;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nombre } });
  if (error || !data.user) {
    const existe = /already|registered|exists/i.test(error?.message ?? "");
    return fail(existe ? "Ya existe una cuenta con ese correo." : "No se pudo crear la cuenta: " + (error?.message ?? ""));
  }
  const id = data.user.id;
  const { error: e2 } = await miPlanDb().upsert({ coleccion: "athletes", id, data: { alias: nombre, email, joined: Date.now() } });
  if (e2) return fail("Cuenta creada, pero no se pudo agregar a la lista: " + e2.message, 500);
  return NextResponse.json({ ok: true, id, nombre });
}

/** Cambia la contraseña de un alumno. Nunca la de un usuario del panel. */
async function claveAlumno(body: Record<string, unknown>) {
  const id = String(body.id ?? "");
  const password = String(body.password ?? "");
  if (!ID_RE.test(id) || id.startsWith("borrador-")) return fail("Alumno no válido.");
  if (password.length < 8) return fail("La contraseña debe tener al menos 8 caracteres.");
  const admin = supabaseAdmin()!;
  const { data: perfil } = await admin.from("perfiles").select("id").eq("id", id).maybeSingle();
  if (perfil) return fail("Esa cuenta es del panel: cámbiala desde /admin.", 403);
  const { data: alumno } = await miPlanDb().select("id").eq("coleccion", "athletes").eq("id", id).maybeSingle();
  if (!alumno) return fail("Alumno no encontrado.", 404);
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) return fail("No se pudo cambiar la contraseña: " + error.message, 500);
  return NextResponse.json({ ok: true });
}
