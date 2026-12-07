# CBRE — Edificio Centro Costanera (Aplicación Web 100% Local)

Aplicación web de gestión financiera, conciliación bancaria y operaciones en terreno para **Edificio Centro Costanera (Administración CBRE)**, operando **100% local en Windows (`$0/mes`)**, sin nube obligatoria, sin Supabase/Firebase y sin envío automático de correos.

## 1. Datos Base Configurados
- **Edificio:** Edificio Centro Costanera (CBRE)
- **RUT Comunidad:** `53.323.858-0`
- **Dirección:** Arturo Prat 199, Concepción
- **Banco y Cuenta:** Banco BICE — `03-02514-4`
- **Vencimiento GGCC:** Día `15` de cada mes
- **Plataforma Financiera:** Kastor
- **Puerto local:** `3100` (`http://localhost:3100`)

## 2. Arquitectura y Persistencia Dual (`data/` Local o Google Drive)
- **Stack:** Next.js (App Router) + TypeScript + Tailwind CSS + SheetJS (`xlsx`) + `qrcode`.
- **Modo Local (SQLite nativo):** `data/centro_costanera.db` mediante `node:sqlite` (`DatabaseSync`, incluido en Node.js v26 sin compilación externa) + respaldos automáticos diarios en `data/backups/`.
- **Modo Compartido GitHub Pages + Google Drive ($0/mes):** compilación estática (`npm run build:pages` → `out/`) y sincronización OAuth directa contra una carpeta privada en Google Drive separada en `finanzas.json` (Sebastián) y `operaciones.json` (Rodrigo) + caché offline en `IndexedDB` + respaldo diario `backups/YYYY-MM-DD-completo.json`. Ver guía completa en [GUIA_GITHUB_DRIVE.md](GUIA_GITHUB_DRIVE.md).
- **Tablas SQLite:**
  - `meta`, `building_profile`, `units`, `payments`, `bank_movements`, `resolved_signatures`, `payer_dictionary`, `expenses`, `monthly_closures`, `equipment`, `maintenances`, `rounds`, `tickets`, `work_orders`, `quotes`, `inventory_items`, `documents`, `minvu_compliance`, `committee_agreements`, `notices`, `notes_log`, `audit_log`, `settings`.
- **Respaldos automáticos diarios:** cada guardado genera/actualiza un respaldo rotativo (últimos 30 días) en `data/backups/YYYY-MM-DD.json` y copia diaria `.db`. También puedes exportar/restaurar `.json` en 1 clic desde la barra superior.
- **Archivos locales (`data/uploads/`):**
  - `data/uploads/mantenciones/`
  - `data/uploads/tickets/`
  - `data/uploads/rondas/YYYY-MM-DD/`
  - `data/uploads/cotizaciones/`
  - `data/uploads/documentos/`
  - `data/uploads/actas/`
  Servidos únicamente desde `/api/uploads/...` con validación estricta anti path-traversal.
- **Logo CBRE opcional:** coloca tu imagen en `public/logo-cbre.png` (si no existe, la interfaz muestra el distintivo tipográfico CBRE).

## 3. Arranque en 1 Clic (`Iniciar_CBRE_Costanera.bat`)
1. Haz doble clic en `Iniciar_CBRE_Costanera.bat`.
2. Compila si es la primera vez, detecta tu IP local de Wi-Fi y abre automáticamente `http://localhost:3100`.
3. Para usar desde el celular en terreno (rondas, fotos, tickets) en la misma red Wi-Fi, abre `http://<IP-LOCAL>:3100` (el `.bat` muestra la IP exacta en consola).

## 4. Guía de Uso Diario
1. **Explorar primero (opcional):** usa el botón **"Cargar demo Centro Costanera"** en la barra superior para probar todas las pantallas, y luego **"Limpiar demo"** antes de subir tus planillas reales.
2. **Importar planillas Kastor y Cartola Banco BICE (`/importar`):**
   - Arrastra `Cobranza_Gastos.xls`, `Informe_pagos_excel...xls`, `Reporte_Morosos.xls` y tu cartola móvil de ~45 días de Banco BICE (`.xls` o `.xlsx`).
   - El sistema reconoce `DD-MM` y filas `"-"` de Banco BICE, corrige `#sharp;` → `Ñ`, identifica pasarela `OtrosPagos` (`76.693.218-5`), y preserva en memoria FIFO (`resolved_signatures`) los abonos ya conciliados o digitados para que **nunca** vuelvan a aparecer como pendientes.
3. **Conciliación 1-Clic y Multipropiedad (`/conciliacion`):**
   - Aprueba en 1-Clic las coincidencias del Diccionario Maestro (aprende RUT, nombre y banco).
   - Para transferencias de **1 abono → N unidades** (ej. `507A501A`), usa **Dividir 1 → N** con cuadratura estricta (`$0` diferencia) y exporta la plantilla masiva de 7 columnas (`.xlsx` / `.csv`) marcando el lote como digitado.
4. **Operación en Terreno (`/equipos`, `/rondas`, `/operaciones`, `/documentos`):**
   - Imprime láminas QR nivel H con marca CBRE, realiza rondas táctiles con dictado por voz (`es-CL`) y fotos comprimidas, registra mantenciones y guarda pólizas/certificaciones locales.
5. **Comité y MINVU (`/comite`):**
   - Genera el **Informe Ejecutivo Mensual PDF** en 1 clic, controla vencimientos del Semáforo MINVU (Ley N° 21.442) con cruce de fechas desde tus PDFs, emite la nómina de hábiles para Asamblea y guarda cierres mensuales históricos.
