import { NextResponse, type NextRequest } from "next/server";
import { supabaseAuth } from "@/lib/server/auth";
import { isAuthConfigured } from "@/lib/server/env";
import { getSesion } from "@/lib/server/miPlan";
import { rateLimited } from "@/lib/server/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Usuario conectado a la app "Mi plan" (o null). */
export async function GET() {
  if (!isAuthConfigured()) return NextResponse.json({ configured: false, user: null });
  return NextResponse.json({ configured: true, user: await getSesion() });
}

/** Inicia sesión con correo y contraseña (las cuentas las crea el entrenador). */
export async function POST(req: NextRequest) {
  if (!isAuthConfigured()) {
    return NextResponse.json({ ok: false, error: "La app aún no está configurada." }, { status: 503 });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited("mi-plan-login:" + ip, 10)) {
    return NextResponse.json({ ok: false, error: "Demasiados intentos. Espera unos minutos." }, { status: 429 });
  }
  const body = await req.json().catch(() => ({}));
  const email = String(body?.email ?? "").trim();
  const password = String(body?.password ?? "");
  if (!email || !password) return NextResponse.json({ ok: false, error: "Escribe tu correo y contraseña." }, { status: 400 });

  const { error } = await (await supabaseAuth()).auth.signInWithPassword({ email, password });
  if (error) return NextResponse.json({ ok: false, error: "Correo o contraseña incorrectos." }, { status: 401 });
  return NextResponse.json({ ok: true, user: await getSesion() });
}

/** Cierra la sesión. */
export async function DELETE() {
  if (isAuthConfigured()) await (await supabaseAuth()).auth.signOut();
  return NextResponse.json({ ok: true });
}
