-- App "Mi plan": planificación de entrenamiento por alumno (entrenador ↔ alumno).
-- Ejecutar en Supabase → SQL Editor DESPUÉS de 0009.
--
-- Guarda documentos JSON por colección, igual que la app original:
--   athletes/<id>  alta del alumno (alias, correo)
--   plans/<id>     planificación que arma el entrenador
--   profiles/<id>  ficha del alumno (datos, tests, salud, objetivos)
--   progress/<id>  sesiones marcadas como hechas
--   acts/<id>      actividades subidas (archivos Garmin analizados)
--   races/<id>     carreras de referencia marcadas por el entrenador
-- <id> es el id del usuario en Supabase Auth, o "borrador-…" para alumnos aún sin cuenta.
--
-- Seguridad: RLS activado y sin políticas públicas. Solo el servidor (/api/mi-plan)
-- lee y escribe, y verifica que cada alumno toque únicamente sus propios documentos.

create table public.mi_plan_docs (
  coleccion   text not null check (coleccion in ('athletes','plans','profiles','progress','acts','races')),
  id          text not null,
  data        jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (coleccion, id)
);

alter table public.mi_plan_docs enable row level security;
