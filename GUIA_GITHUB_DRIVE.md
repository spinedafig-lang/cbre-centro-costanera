# Guía Rápida: GitHub Pages + Google Drive ($0/mes) para Equipo CBRE

Esta guía explica cómo publicar la interfaz web gratis en **GitHub Pages** y almacenar **100% de los datos, cartolas, fotos y PDFs en una carpeta privada de tu Google Drive**, compartida únicamente con tu correo, **Rodrigo (Operaciones)** y **Sebastián (Administración)**.

> **Privacidad garantizada:** El `.gitignore` bloquea `data/`, `*.xls`, `*.xlsx` y `*.csv`. En GitHub solo vive el código vacío de la interfaz; sin acceso a tu carpeta de Google Drive nadie puede ver ningún dato del Edificio Centro Costanera.

---

## Paso 1 — Crear el Google OAuth Client ID ($0/mes, sin tarjeta)
1. Entra a [Google Cloud Console](https://console.cloud.google.com/) con tu cuenta `@gmail.com`.
2. Crea un proyecto nuevo (ej. `CBRE Centro Costanera`).
3. Ve a **APIs y servicios → Biblioteca**, busca **Google Drive API** y haz clic en **Habilitar**.
4. Ve a **APIs y servicios → Pantalla de consentimiento de OAuth**:
   - Tipo de usuario: **Externo** (déjalo en estado **Testing / Pruebas**; no requiere verificación de Google y es $0/mes).
   - En **Usuarios de prueba (Test users)**, agrega exactamente los **3 correos `@gmail.com`**:
     - Tu correo `@gmail.com`
     - El correo `@gmail.com` de Rodrigo (Operaciones)
     - El correo `@gmail.com` de Sebastián (Administración)
5. Ve a **APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth**:
   - Tipo de aplicación: **Aplicación web**.
   - En **Orígenes autorizados de JavaScript**, agrega:
     - `http://localhost:3100` (para probar en tu PC)
     - `https://TU-USUARIO-GITHUB.github.io` (sin barra al final)
   - Copia el **ID de cliente** generado (`...apps.googleusercontent.com`).

---

## Paso 2 — Subir el código a GitHub Pages (gratis)
1. Crea un repositorio en GitHub (ej. `cbre-centro-costanera`). *(Con cuenta GitHub gratuita, GitHub Pages usa repositorio público; verifica con `git status` que no existan carpetas `data/` ni archivos `.xls`/`.xlsx` antes de subir).*
2. Sube el código del proyecto a la rama `main`:
   ```bash
   git init
   git add .
   git commit -m "CBRE Centro Costanera - App web y Google Drive"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO-GITHUB/cbre-centro-costanera.git
   git push -u origin main
   ```
3. En GitHub, abre **Settings → Pages**:
   - En **Build and deployment → Source**, elige **GitHub Actions**.
   - El flujo `.github/workflows/deploy-pages.yml` compilará automáticamente y te dará la URL pública:
     `https://TU-USUARIO-GITHUB.github.io/cbre-centro-costanera/`
4. *(Opcional)* En **Settings → Secrets and variables → Actions → Variables**, puedes guardar `NEXT_PUBLIC_GOOGLE_CLIENT_ID` para que venga prellenado automáticamente.

---

## Paso 3 — Primera Conexión y Compartir con Rodrigo y Sebastián
1. Abre la web (local o GitHub Pages) y entra a **Google Drive & Equipo** (`/nube`).
2. Pega tu **Google OAuth Client ID** y presiona **Conectar con Google Drive**.
   - Si ya tenías datos cargados en tu PC local, presiona **Subir datos actuales a Drive**.
   - El sistema creará automáticamente la carpeta **`CBRE Centro Costanera - Datos`** con:
     - `finanzas.json` (Administración / Conciliación / Morosidad / Egresos)
     - `operaciones.json` (Terreno / Equipos QR / Rondas / Tickets / Documentos / Comité)
     - `uploads/` (fotos de rondas/tickets y PDFs privados)
     - `backups/YYYY-MM-DD-completo.json` (respaldo diario automático)
3. Abre **Google Drive**, busca la carpeta **`CBRE Centro Costanera - Datos`**, haz clic derecho → **Compartir** y agrega como **Editor** a Rodrigo y Sebastián (`@gmail.com`).
4. En la pantalla **Google Drive & Equipo** (`/nube`), copia el **Enlace de Invitación 1-Clic** y envíaselo a Rodrigo y Sebastián por WhatsApp o correo:
   - **Sebastián** puede elegir el perfil **Administración (Sebastián)** en el menú lateral.
   - **Rodrigo** puede elegir el perfil **Operaciones (Rodrigo)** desde su computador o celular en terreno.
   - Si ambos guardan justo al mismo segundo sobre el mismo módulo, la app avisa antes de sobrescribir para elegir **Recargar desde Drive** o **Guardar mis cambios igual**.


---

## Paso 4 — Dominio Gratuito Permanente (Sin Riesgo de Perderlo)
- **Usa el subdominio oficial de GitHub Pages (`https://TU-USUARIO.github.io/cbre-centro-costanera/`):**
  - Es **$0/mes para siempre**, incluye certificado **HTTPS** automático y **no vence ni requiere renovación anual** mientras tu cuenta y repositorio sigan en GitHub (infraestructura de GitHub / Microsoft).
  - **Evita "dominios gratis" externos** como `.tk`, `.ml`, `.ga`, `.cf` (Freenom) o subdominios de terceros: suelen revocarse, expirar o mostrar publicidad/bloqueos con el tiempo.
  - Además, al instalar la app en el PC o celular (Paso 5), el equipo abre el ícono directo sin depender de recordar ni escribir la URL.

---

## Paso 5 — Instalar como Aplicación en tu PC (Windows) y Celular (PWA)
La aplicación está configurada como **PWA (Progressive Web App)** con ícono corporativo CBRE y caché offline:

1. **En PC Windows (Google Chrome o Microsoft Edge):**
   - Abre la URL de GitHub Pages (o `http://localhost:3100`).
   - Haz clic en el botón **"Instalar en PC"** de la barra superior (o en el ícono **⊕ / Instalar** en la barra de direcciones del navegador).
   - Se abrirá en una ventana independiente sin pestañas del navegador y creará un acceso directo en el **Escritorio** y **Menú Inicio** de Windows.
2. **En Celular (Rodrigo en Terreno):**
   - Abre el enlace en Chrome (Android) o Safari (iPhone) y selecciona **Instalar aplicación / Agregar a pantalla de inicio**.
   - Aunque pierdas señal momentáneamente en el subterráneo al hacer una ronda, la interfaz seguirá cargando y podrás sincronizar al recuperar señal.
