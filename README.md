# Tritotal Team – Sitio web oficial

Next.js 15 · React 19 · TypeScript · Tailwind CSS 4.

## Cómo ejecutarlo

Requisitos: Node.js 20 o superior.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start   # versión de producción
```

## Dónde se edita el contenido

| Qué | Archivo |
|---|---|
| WhatsApp, Instagram, correo, logos | `src/config/site.ts` |
| Historia, misión, visión, valores, entrenadores | `src/content/about.ts` |
| Disciplinas y preparación específica | `src/content/trainings.ts` |
| Planes y precios | `src/content/plans.ts` |
| Horarios, competencias y resultados | `src/content/events.ts` |
| Fotos, videos y noticias | `src/content/gallery.ts` (fotos en `public/fotos/`) |
| Términos / datos personales | `src/app/terminos`, `src/app/privacidad` |

Todo campo en `null` o lista vacía se muestra en el sitio como **"pendiente"**; no se inventa información.

### Logotipos
1. Copiar las versiones blancas (PNG/SVG transparente) a `public/brand/`.
2. En `src/config/site.ts → logos`, indicar `src`, `width` y `height` reales del archivo. El componente respeta la proporción original.

### Dominio
Dominio oficial: **https://www.tritotalteam.cl** (registrado en NIC Chile con DNS `ns1/ns2.vercel-dns.com`; `tritotalteam.cl` redirige a `www`). Se puede sobrescribir con `NEXT_PUBLIC_SITE_URL`.

## Identidad visual
- Fondo: negro `#05090b` y azul petróleo `#061519` → `#16444f`
- Acento: turquesa / celeste `#2ccfdc`
- Tipografías: Barlow Condensed (títulos) y Barlow (texto)
- Tokens en `src/app/globals.css`

## Inscripciones (Etapa 3)

El formulario `/inscripcion` valida los datos en el navegador y en el servidor (`src/lib/registration.ts`)
y los envía a `POST /api/inscripciones`, que:

1. Guarda la inscripción en Supabase (tabla `inscripciones`) con un folio (ej. `TT-7K3QX9`).
2. Avisa por correo al administrador (`ADMIN_EMAIL`) y envía la confirmación al deportista (opcional, vía Resend).
3. Muestra el folio en pantalla y ofrece continuar por WhatsApp.

Mientras Supabase no esté configurado, el formulario sigue funcionando: muestra la confirmación y deriva
la solicitud a WhatsApp, sin decir que se guardó.

### Configurar Supabase
1. Crear un proyecto en https://supabase.com (región São Paulo recomendada para Chile).
2. En **SQL Editor**, ejecutar `supabase/migrations/0001_inscripciones.sql`.
3. En **Project Settings → API**, copiar la URL y la clave `service_role` a `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (ver `.env.example`).
4. Las inscripciones se ven en **Table Editor → inscripciones** hasta que esté listo el panel (Etapa 5).

La tabla tiene RLS activado y sin políticas públicas: solo el servidor puede leer y escribir.

### Correos (opcional)
Crear cuenta en https://resend.com, verificar el dominio y completar `RESEND_API_KEY`, `MAIL_FROM` y `ADMIN_EMAIL`.
Sin esto, las inscripciones se guardan igual pero no se envían correos.

## Panel de administración (Etapa 5)

Ruta privada `/admin`. Inicio de sesión con Supabase Auth (correo y contraseña).

| Rol | Puede |
|---|---|
| **admin** | Todo: inscripciones, deportistas, planes y precios, horarios, competencias, resultados, entrenadores, fotos, videos, noticias, valores, textos del sitio y usuarios del panel |
| **entrenador** | Deportistas, horarios, competencias, resultados, fotos, videos y noticias |

Lo que se edita en el panel se publica al instante en el sitio. Si una tabla no existe o Supabase no está
configurado, el sitio usa como respaldo los archivos de `src/content`.

### Activarlo
1. Ejecutar `supabase/migrations/0002_panel.sql` en **SQL Editor** (después de `0001`).
2. Agregar en Vercel la variable `SUPABASE_ANON_KEY` (Supabase → Project Settings → API → clave `anon public`) y hacer **Redeploy**.
3. En Supabase → **Authentication → Users → Add user**, crear el usuario con el correo de `ADMIN_EMAIL`, marcando **Auto Confirm User**. Al ingresar por primera vez recibe rol admin automáticamente.
4. En Supabase → **Authentication → Sign In / Providers**, desactivar **Allow new users to sign up** (los usuarios se crean solo desde el panel).
5. Ingresar en `/admin/login`. Los entrenadores se agregan desde **Usuarios del panel**.

Las imágenes se suben al bucket público `medios` de Supabase Storage (máx. 4 MB por imagen).

## Tienda (Etapa 4)

`/tienda` muestra los productos activos; cada uno tiene tallas con stock. El carrito se guarda en el navegador.
Al pagar, `POST /api/pedidos` vuelve a calcular precios y stock **desde la base de datos**, crea el pedido
y redirige a **Mercado Pago Checkout Pro**. El sitio nunca recibe datos de tarjetas.

- Aviso de pago: `POST /api/pagos/mercadopago` (webhook). El pago se consulta a la API de Mercado Pago antes de
  marcar el pedido como pagado; se valida el monto y el stock se descuenta una sola vez.
- Al volver de Mercado Pago, `/tienda/pedido/[id]` también consulta el pago por si el aviso aún no llegó.
- Sin `MERCADOPAGO_ACCESS_TOKEN`, los pedidos se registran igual y el pago se coordina por WhatsApp.

### Activar Mercado Pago
1. Ejecutar `supabase/migrations/0003_tienda.sql` en Supabase.
2. En https://www.mercadopago.cl/developers/panel crear una aplicación (Checkout Pro) y copiar el
   **Access Token de producción** a `MERCADOPAGO_ACCESS_TOKEN` en Vercel.
3. En la aplicación → **Webhooks**: URL `https://www.tritotalteam.cl/api/pagos/mercadopago`, evento **Pagos**.
   Copiar la clave secreta a `MERCADOPAGO_WEBHOOK_SECRET`. Hacer **Redeploy**.

### Productos digitales (PDF)

- Marcar el producto como «Producto digital (PDF)» y subir el archivo en «Archivo PDF» (panel → Productos tienda).
- El PDF se guarda en el bucket **privado** `productos-digitales` (lo crea `0009_productos_digitales.sql`). Nunca poner PDFs en `public/` ni en el repositorio, que es público.
- Tras el pago confirmado, el comprador ve el botón de descarga en `/tienda/pedido/[id]` y recibe el enlace por correo. `/api/descargas/[pedido]/[producto]` verifica que el pedido esté pagado y redirige a un enlace firmado que vence en 2 minutos.
- Si el pedido se pagó por WhatsApp, al marcarlo «pagado» en el panel el enlace de descarga queda activo.
- Sin Supabase configurado, la ficha muestra «Comprar por WhatsApp» (productos de respaldo en `src/content/products.ts`).

## Nuestros deportistas

Página `/deportistas`. Se muestra un deportista cuando en el panel se marca **«Mostrar en Nuestros deportistas»**
(requiere su autorización). Solo se publican foto, nombre, especialidad y logros; nunca datos de contacto.
Requiere `supabase/migrations/0004_deportistas_publicos.sql` y `0007_deportistas_historia.sql` (año de ingreso, historia y distancia).
Mientras la base no tenga deportistas públicos se muestran los de `src/content/athletes.ts`.

La frase y el subtítulo de la portada se editan en el panel → **Textos del sitio**.

## Etapas
- [x] Etapa 1 – Diseño: identidad, portada, menú, versión móvil
- [x] Etapa 2 – Páginas: Inicio, Nosotros, Entrenamientos, Planes, Competencias/Resultados, Galería, Contacto
- [x] Etapa 3 – Inscripciones: formulario, registro en Supabase, folio de confirmación, aviso al administrador por correo y WhatsApp
- [x] Etapa 4a – Tienda con carrito y pago con Mercado Pago
- [ ] Etapa 4b – Cobro de mensualidades e historial de pagos de deportistas
- [x] Etapa 5 – Panel de administración (pagos se integran en la Etapa 4)
- [ ] Etapa 6 – Pruebas y publicación

## Calendario de competencias

Página `/competencias`, con pestañas **Triatlón** y **Running**. Trae cargado el calendario de triatlón en Chile tomado de
[trichile.cl/calendario_nacional](https://www.trichile.cl/calendario_nacional) y las carreras de running de Santiago de
[corre.cl/calendario](https://www.corre.cl/calendario) (ambos consultados el 2 de noviembre de 2026),
con fecha, lugar, distancias y enlace oficial de cada carrera. Las carreras pasadas se mueven solas a «Competencias anteriores».
Con la base de datos activa se edita en el panel → **Competencias** (campos «Tipo», «Fecha de término» y «Enlace oficial»).
Requiere `supabase/migrations/0005_calendario_competencias.sql`, que agrega esos campos y carga el calendario sin duplicar.

## Entrenadores

La ficha del fundador viene precargada en `src/content/about.ts`. Con la base de datos activa se administra en el panel → **Entrenadores**
(campos «Formación académica», un título por línea, y «Perfil profesional»). Requiere `supabase/migrations/0006_entrenadores_formacion.sql`.

## Auspiciadores

Panel → **Auspiciadores** (nombre, logo, enlace, orden). La franja «Nos auspician» aparece en la portada solo si hay al menos uno.
Sin base de datos se cargan en `src/content/sponsors.ts`. Requiere `supabase/migrations/0008_auspiciadores.sql`.

## Visitas

El sitio incluye Vercel Web Analytics (`<Analytics />` en `src/app/layout.tsx`, sin cookies). Para ver los datos:
Vercel → proyecto **tritotal-web** → pestaña **Analytics** → **Enable** (una sola vez).

## App "Mi plan" (planificación de alumnos)

Ruta `/mi-plan` (enlace "Mi plan" en el menú). Es la app de planificación que antes vivía como artifact de Claude:
el entrenador arma el plan semanal de cada alumno y el alumno ve su semana, marca sesiones, llena su ficha y
sube sus archivos de Garmin (.fit, .zip, .gpx, .tcx) para comparar lo planificado con lo realizado.

- Archivos: `public/mi-plan/` (`index.html` = la app, `fit.js` = lector de archivos Garmin, `datos.js` = conexión con el sitio).
- Datos: tabla `mi_plan_docs` en Supabase, a través de `POST /api/mi-plan/datos`, que valida permisos en el servidor.
- **Entrenador** = cualquier usuario del panel `/admin` (admin o entrenador). Ve a todos los alumnos.
- **Alumno** = cuenta creada por el entrenador desde la misma app ("Crear cuenta de alumno": nombre, correo y contraseña temporal). Solo ve y edita sus propios datos; el plan y las carreras solo los cambia el entrenador.

### Activarla
1. Ejecutar `supabase/migrations/0010_mi_plan.sql` en **SQL Editor**.
2. Requiere las mismas variables que el panel (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
