/*
 * Conexión de la app "Mi plan" con el sitio de Tritotal Team.
 * Reemplaza las capacidades del artifact de Claude (claude.use('db') y claude.use('user'))
 * por la API del sitio (/api/mi-plan), que guarda en Supabase y valida permisos en el servidor.
 */
(() => {
  const api = async (url, opt = {}) => {
    const r = await fetch(url, { credentials: "same-origin", headers: { "content-type": "application/json" }, ...opt });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) { const e = new Error(j.error || "No se pudo conectar"); e.status = r.status; throw e; }
    return j;
  };
  const call = (b) => api("/api/mi-plan/datos", { method: "POST", body: JSON.stringify(b) });
  const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));

  let sesion = null, configured = true;
  const cache = {};            // coleccion -> { id: data }
  const docL = new Map();      // "col/id" -> Set(fn)
  const colL = new Map();      // col -> Set(fn)
  const snap = (id, data) => ({ id, exists: data != null, data: () => clone(data) });
  const put = (col, id, data) => { (cache[col] ||= {}); if (data == null) delete cache[col][id]; else cache[col][id] = data; };
  const emitCol = (col) => {
    const s = { docs: Object.entries(cache[col] || {}).map(([i, v]) => snap(i, v)) };
    (colL.get(col) || []).forEach((f) => f(s));
  };
  const emit = (col, id) => {
    const d = cache[col]?.[id] ?? null;
    (docL.get(col + "/" + id) || []).forEach((f) => f(snap(id, d)));
    emitCol(col);
  };
  const add = (m, k, f) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(f); return () => m.get(k).delete(f); };

  async function loadDoc(col, id) { const r = await call({ op: "get", col, id }); put(col, id, r.exists ? r.data : null); return r.exists ? r.data : null; }
  async function loadCol(col) { const r = await call({ op: "list", col }); cache[col] = {}; for (const d of r.docs) cache[col][d.id] = d.data; }

  const db = {
    doc(path) {
      const [col, id] = path.split("/");
      return {
        async get() { return snap(id, await loadDoc(col, id)); },
        async set(data) { const d = clone(data); await call({ op: "set", col, id, data: d }); put(col, id, d); emit(col, id); },
        async delete() { await call({ op: "delete", col, id }); put(col, id, null); emit(col, id); },
        onSnapshot(cb, err) {
          const off = add(docL, col + "/" + id, cb);
          loadDoc(col, id).then((d) => cb(snap(id, d)), (e) => err && err(e));
          return off;
        },
      };
    },
    collection(col) {
      return {
        onSnapshot(cb, err) {
          const off = add(colL, col, cb);
          loadCol(col).then(() => emitCol(col), (e) => err && err(e));
          return off;
        },
      };
    },
  };

  // Al volver a la pestaña, se recargan los datos (lo que cambió el entrenador o el alumno).
  let last = Date.now();
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || !sesion || Date.now() - last < 30000) return;
    last = Date.now();
    if (document.activeElement && document.activeElement.matches("input,textarea,select")) return;
    try {
      for (const col of colL.keys()) if (colL.get(col).size) { await loadCol(col); emitCol(col); }
      for (const k of docL.keys()) if (docL.get(k).size) { const [c, i] = k.split("/"); await loadDoc(c, i); emit(c, i); }
    } catch { /* sin conexión: se reintenta en la próxima visita */ }
  });

  const user = {
    isOwner: async () => Boolean(sesion?.entrenador),
    id: async () => sesion?.id ?? null,
    profiles: async () => ({}),
    search: async () => [],
    info: () => sesion,
    crearAlumno: (nombre, email, password) => call({ op: "crearAlumno", nombre, email, password }),
    claveAlumno: (id, password) => call({ op: "claveAlumno", id, password }),
    async salir() { await api("/api/mi-plan/sesion", { method: "DELETE" }).catch(() => {}); location.reload(); },
  };

  window.claude = {
    async use(what) {
      if (!sesion && configured) {
        try { const r = await api("/api/mi-plan/sesion"); sesion = r.user; configured = r.configured !== false; } catch { sesion = null; }
      }
      if (what === "db") return sesion ? db : null;
      if (what === "user") return user;
      return null;
    },
  };

  /** Formulario de ingreso (las cuentas de alumno las crea el entrenador). */
  window.TTLogin = function (app) {
    if (!configured) {
      app.innerHTML = '<div class="state"><h2>Muy pronto</h2><p class="mut">La app de planificación aún no está activada en el sitio.</p></div>';
      return;
    }
    app.innerHTML = `<form class="form login" id="loginForm" style="max-width:420px;margin:48px auto 64px">
      <h2>Mi plan</h2><p class="mut">Ingresa con el correo y la contraseña que te dio tu entrenador para ver tu planificación, llenar tu ficha y subir tus entrenamientos.</p>
      <div style="margin:14px 0"><label for="lEmail">Correo</label><input id="lEmail" name="email" type="email" autocomplete="username" required></div>
      <div style="margin:14px 0"><label for="lPass">Contraseña</label><input id="lPass" name="password" type="password" autocomplete="current-password" required></div>
      <div class="save" style="position:static"><button class="pri" type="submit">Ingresar</button><span class="msg" id="lMsg" role="status"></span></div>
      <p class="mut sm">¿Aún no tienes cuenta o olvidaste tu contraseña? Escríbele a tu entrenador. ¿Quieres entrenar con nosotros? <a href="/inscripcion">Únete a Tritotal Team</a>.</p></form>`;
    app.querySelector("#loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = new FormData(e.target), m = app.querySelector("#lMsg"), b = e.target.querySelector("button");
      b.disabled = true; m.textContent = "Ingresando…";
      try { await api("/api/mi-plan/sesion", { method: "POST", body: JSON.stringify({ email: f.get("email"), password: f.get("password") }) }); location.reload(); }
      catch (err) { m.textContent = err.message; b.disabled = false; }
    });
  };
})();
