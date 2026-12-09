# Lumora · Aplicación web de reservas e inventario

Aplicación web para apartar esponjas de luffa **Lumora** (líneas Body y Home) y recogerlas en un punto de encuentro de la **ESPE**. El pago es en persona. Proyecto de emprendimiento · Grupo B.

- **Cliente:** se registra, ve el catálogo con stock en tiempo real, reserva (cantidad, punto, día y hora), coordina por WhatsApp y puede cancelar.
- **Administrador (vendedor):** ve todas las reservas con los datos del cliente, marca ventas, cancela, edita stock y precios y gestiona los puntos de encuentro.

---

## 1. Tecnologías y por qué

| Capa | Tecnología | Por qué |
|---|---|---|
| Interfaz | HTML5, CSS3 y JavaScript (módulos ES) | Es estándar, no requiere instalar nada, funciona en cualquier celular y es lo que propone el documento del proyecto. |
| Backend y base de datos | **Supabase** (PostgreSQL + Auth + Row Level Security) | Base de datos relacional real, registro seguro con contraseñas cifradas y reglas de seguridad dentro de la base de datos. Plan gratuito. |
| Librería | `@supabase/supabase-js` 2.120.0 (desde CDN) | Cliente oficial. Se carga con la versión fija, así que no hace falta npm. |
| Hosting | **Netlify** (gratis) | Publica el sitio desde GitHub con un clic y le pone HTTPS automático. |
| Código | Git + GitHub | Control de versiones y conexión con Netlify. |

No usamos un servidor Node/Express propio. Supabase cumple ese papel: la **lógica del negocio vive en funciones SQL** (carpeta `supabase/`), que el navegador llama de forma segura.

---

## 2. Arquitectura

```
 Navegador (HTML/CSS/JS)              Supabase
 ┌────────────────────────┐          ┌───────────────────────────────┐
 │ pages/   (cada página) │          │ Auth      → usuarios/sesiones │
 │   ↓ usan               │  HTTPS   │ API REST  → tablas y funciones│
 │ services/ (datos)  ────┼─────────►│ PostgreSQL                    │
 │ components/ utils/     │          │  · RLS (quién ve qué)         │
 └────────────────────────┘          │  · funciones con las reglas   │
                                     └───────────────────────────────┘
```

**Separación de responsabilidades:**
- **Presentación** (`*.html`, `css/`, `js/pages/`, `js/components/`): solo muestra datos y captura acciones.
- **Acceso a datos** (`js/services/`): es el único lugar que habla con Supabase. Si cambia el proveedor, solo se reescribe esta carpeta.
- **Lógica de negocio** (`supabase/schema.sql`): las reglas (stock, límites, horarios, expiración) viven en la base de datos, donde **nadie puede saltárselas** editando el JavaScript del navegador.

### Árbol de archivos

```
lumora-reservas/
├── index.html            Inicio: portada, cómo funciona, catálogo y puntos
├── acceso.html           Ingresar / crear cuenta
├── reservar.html         Formulario de reserva (?producto=ID)
├── mis-reservas.html     Reservas del cliente (activas + historial)
├── admin.html            Panel del vendedor (solo admins)
├── 404.html              Página no encontrada
├── netlify.toml          Configuración de Netlify + cabeceras de seguridad
├── css/styles.css        Estilos (variables de diseño, mobile-first)
├── img/                  Ilustraciones SVG propias (sin derechos de terceros)
├── js/
│   ├── config.js         ← AQUÍ pegas la URL y la clave de Supabase
│   ├── supabaseClient.js Cliente único de Supabase
│   ├── pagina.js         Inicio común: sesión, protección y cabecera
│   ├── services/         Acceso a datos
│   │   ├── authService.js       registro, login, perfil
│   │   ├── catalogoService.js   catálogo y edición de productos
│   │   ├── reservasService.js   crear, listar, cancelar, vender
│   │   └── puntosService.js     puntos de encuentro
│   ├── components/       Piezas de interfaz reutilizables
│   │   ├── cabecera.js          menú y pie de página
│   │   └── tarjetas.js          tarjetas de producto, punto y reserva
│   ├── pages/            Lógica de cada página
│   └── utils/            Validaciones, horarios, formato, errores, DOM, iconos
└── supabase/
    ├── schema.sql        Tablas, seguridad, funciones y datos iniciales
    └── hacer-admin.sql   Convierte usuarios en administradores
```

### Modelo de datos

```
perfiles (1) ───< reservas >─── (1) productos
                     │
                     └──────── (1) puntos_encuentro
```

| Tabla | Campos clave |
|---|---|
| `perfiles` | id (= usuario de Auth), nombre, correo, telefono, **rol** (`cliente`/`admin`) |
| `productos` | linea (Body/Home), tamano (Pequeña/Estándar), precio, **stock_total**, activo |
| `puntos_encuentro` | nombre, descripcion, activo |
| `reservas` | usuario_id, producto_id, punto_id, cantidad, **fecha_cita**, **estado** |

**Estados de una reserva:** `reservada` → `vendida` (o `cancelada` / `expirada`).

**Cómo se calcula el stock**, igual que en su presentación (15 → 12/3 → 14):
- `stock_total` = esponjas físicas aún no vendidas.
- `reservadas` = suma de las reservas en estado `reservada` que no han vencido.
- `disponibles` = `stock_total − reservadas`. Se **calcula**, no se guarda, para que nunca quede desincronizado.
- Al marcar una reserva como vendida, `stock_total` baja definitivamente.

### Reglas del negocio (aplicadas en la base de datos)

| Regla | Valor |
|---|---|
| Puntos de encuentro | Biblioteca, Bar, Bloque C y Entrada principal (editables) |
| Horario | Lunes a viernes, 9:00–17:00, franjas de 30 min |
| Cuándo se puede agendar | Hoy o los próximos **2 días hábiles** (con al menos 15 min de anticipación) |
| Límite por cliente | Máximo **3 reservas activas** |
| Cantidad por reserva | 1 a 3 unidades |
| Expiración | 2 horas después de la hora de la cita, si no se marcó como vendida |
| Sobreventa | Imposible: se bloquea la fila del producto mientras se reserva |

> **Ajuste respecto a lo acordado:** "dentro de 48 horas" se implementó como **"hoy + 2 días hábiles"**. Con 48 horas exactas, nadie podría reservar desde el viernes en la tarde hasta el domingo, porque el lunes queda a más de 48 horas.

### Seguridad aplicada
- **Row Level Security:** un cliente solo puede leer su perfil y sus reservas. Nadie puede escribir directamente en las tablas: todo cambio pasa por funciones que validan permisos y reglas.
- **Roles:** el rol `admin` solo se asigna desde el SQL Editor de Supabase. Desde la web es imposible volverse administrador.
- **Contraseñas:** las cifra y guarda Supabase Auth. Nunca pasan por nuestras tablas.
- **XSS:** todo texto que viene de usuarios se escapa antes de mostrarse (`escapar()` en `utils/dom.js`).
- **Cabeceras HTTP** (`netlify.toml`): Content-Security-Policy, X-Frame-Options, nosniff, etc.
- **Claves:** en el frontend solo va la clave **pública** (anon/publishable). La clave `service_role`/`secret` **nunca** se usa en este proyecto.
- **Validación doble:** el navegador valida para dar respuesta rápida y la base de datos vuelve a validar todo.

---

## 3. Puesta en marcha paso a paso

### Paso 1 · Crear la base de datos en Supabase
1. Entra a [supabase.com](https://supabase.com) → **New project**.
   - Nombre: `lumora`
   - Database password: genera una y **guárdala** (no va en el código)
   - Región: *East US* o *South America (São Paulo)*
2. Espera a que el proyecto termine de crearse (1–2 min).
3. Menú izquierdo → **SQL Editor** → **New query**.
4. Abre `supabase/schema.sql` en VS Code, copia **todo** el contenido, pégalo y presiona **Run**.
   - Si Supabase advierte que la consulta tiene operaciones destructivas, confirma: es la sección que borra tablas viejas de Lumora.
   - Resultado esperado: *Success. No rows returned*.
5. Comprueba en **Table Editor** que existen `perfiles`, `productos` (4 filas), `puntos_encuentro` (4 filas) y `reservas`.

### Paso 2 · Desactivar la confirmación por correo
El servicio de correo gratuito de Supabase envía muy pocos correos por hora. Para la demo:
**Authentication** → **Sign In / Providers** → **Email** → desactiva **Confirm email** → **Save**.

### Paso 3 · Conectar la página con Supabase
1. En Supabase, pulsa **Connect** (arriba) o entra a **Project Settings → API Keys / Data API**.
2. Copia:
   - **Project URL** (`https://xxxx.supabase.co`)
   - La clave **anon / publishable** (empieza con `eyJ...` o con `sb_publishable_...`)
3. Abre `js/config.js` y reemplaza:
   ```js
   export const SUPABASE_URL = 'https://xxxx.supabase.co';
   export const SUPABASE_ANON_KEY = 'tu-clave-publica';
   ```
   ⚠️ **No uses** la clave `service_role` ni la `secret`.

### Paso 4 · Probar en tu computadora
Los módulos de JavaScript **no funcionan** abriendo el HTML con doble clic (`file://`). Necesitas un servidor local:
1. En VS Code instala la extensión gratuita **Live Server** (de Ritwick Dey).
2. Abre la carpeta `lumora-reservas` → clic derecho en `index.html` → **Open with Live Server**.
3. Crea tu cuenta y haz una reserva de prueba.

### Paso 5 · Crear los 6 administradores
1. Cada administrador **se registra** primero en la página, como cualquier cliente.
2. En Supabase → **SQL Editor** → **New query** → pega `supabase/hacer-admin.sql` con los **correos reales** → **Run**.
3. Al recargar la página aparece el enlace **Panel**.

### Paso 6 · Subir el código a GitHub
**Opción fácil (sin comandos):** en GitHub → **New repository** → nombre `lumora-reservas` → *Create* → enlace **uploading an existing file** → arrastra **el contenido** de la carpeta (no la carpeta misma) → **Commit changes**.

**Opción con Git (desde la terminal de VS Code):**
```bash
git init
git add .
git commit -m "Lumora: primera versión de reservas e inventario"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/lumora-reservas.git
git push -u origin main
```

### Paso 7 · Publicar en Netlify
1. [app.netlify.com](https://app.netlify.com) → **Add new site** → **Import an existing project** → **GitHub** → elige `lumora-reservas`.
2. Configuración:
   - Build command: *(vacío)*
   - Publish directory: `.`
3. **Deploy**. En ~1 minuto tendrás una URL como `https://algo-raro.netlify.app`.
4. Para cambiarla: **Site configuration → Change site name** → por ejemplo `lumora-espe` → `https://lumora-espe.netlify.app`.
5. En Supabase → **Authentication → URL Configuration** → **Site URL** = tu URL de Netlify → **Save**.

Cada vez que subas cambios a GitHub, Netlify vuelve a publicar solo.

### Paso 8 · Comprobar en internet (lista de verificación)
Desde **tu celular**, con la URL de Netlify:
- [ ] El inicio muestra 4 productos con stock y 4 puntos de entrega.
- [ ] "Reservar" sin sesión te lleva a crear cuenta y luego vuelve a la reserva.
- [ ] La reserva se confirma y el botón de WhatsApp abre un chat con el 099 410 0463 y los datos de la reserva.
- [ ] En el catálogo, el stock disponible bajó.
- [ ] Con 3 reservas activas no te deja hacer una cuarta.
- [ ] Cancelar una reserva la pasa al historial y devuelve el stock.
- [ ] Con una cuenta de administrador: el Panel muestra las reservas, "Vendida" baja el stock total e Inventario permite editar el stock.
- [ ] Con una cuenta de cliente, abrir `/admin.html` te devuelve al inicio.

---

## 4. Antes de compartir el enlace
- **Stock inicial:** los 15 por producto son un **valor de ejemplo**. Pongan el inventario real en **Panel → Inventario**.
- **Imágenes:** son ilustraciones propias en SVG. Cuando tengan fotos reales, guárdenlas en `img/` con el mismo nombre (o cambien la ruta en la tabla `productos`, columna `imagen`).
- **Plan gratuito de Supabase:** el proyecto se **pausa tras una semana sin actividad**. Se reactiva desde el panel de Supabase.

## 5. Mejoras futuras sugeridas
- Recuperación de contraseña por correo (Supabase lo soporta; requiere configurar un proveedor de correo).
- Notificaciones automáticas por WhatsApp o correo (modelo Canvas).
- Exportar el historial de ventas a Excel desde el panel.
- Paquetes de varias esponjas y pagos digitales.
- Tareas programadas (`pg_cron`) para expirar reservas sin depender de que alguien abra la página.

## 6. Cómo se probó
- **Base de datos:** el `schema.sql` se ejecutó en PostgreSQL 16 imitando el entorno de Supabase (roles `anon`/`authenticated`, `auth.uid()`). Se probaron registro, catálogo, límites de cantidad, horario, ventana de días y 3 reservas activas, sobreventa, permisos entre usuarios, roles, venta, cancelación, expiración y edición de stock.
- **Interfaz:** se recorrió en un navegador real (celular 390 px, tablet 820 px y escritorio 1366 px) con la librería oficial `supabase-js` y las cabeceras de seguridad activas. Pasaron 30 de 30 comprobaciones sin errores de consola.
- **Pendiente:** repetir la lista del Paso 8 sobre el Supabase y el Netlify reales.
