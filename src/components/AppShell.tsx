"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FolderLock,
  Landmark,
  LayoutDashboard,
  Menu,
  QrCode,
  Receipt,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { RoleProfile, useAppState } from "@/context/AppStateContext";
import { PwaInstallControl } from "@/components/PwaInstallControl";
import { formatClp, normalizeText, periodLabel, todayIso } from "@/lib/format";
import { createInitialState } from "@/lib/demo-data";
import { AppState } from "@/types/domain";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

interface NavSection {
  title: string;
  roles: RoleProfile[];
  items: { href: string; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Finanzas & Conciliación",
    roles: ["DIRECCION", "ADMINISTRACION"],
    items: [
      { href: "/", label: "Centro de Comando", icon: LayoutDashboard },
      { href: "/importar", label: "Importar Excel / CSV", icon: FileSpreadsheet },
      { href: "/conciliacion", label: "Conciliación 1-Clic", icon: Landmark },
      { href: "/unidades", label: "Unidades & Mapa 360°", icon: Building2 },
      { href: "/morosidad", label: "Morosidad Legal", icon: Scale },
      { href: "/egresos", label: "Egresos & Facturas", icon: Receipt },
      { href: "/directorio", label: "Directorio Art. 5°", icon: Users },
    ],
  },
  {
    title: "Operaciones en Terreno",
    roles: ["DIRECCION", "OPERACIONES"],
    items: [
      { href: "/edificio", label: "Ficha Edificio", icon: ShieldCheck },
      { href: "/equipos", label: "Equipos, Gantt & QR", icon: QrCode },
      { href: "/rondas", label: "Rondas en Terreno", icon: ClipboardCheck },
      { href: "/operaciones", label: "Tickets, OT & Bodega", icon: Wrench },
      { href: "/documentos", label: "Repositorio Documental", icon: FolderLock },
    ],
  },
  {
    title: "Gobierno, Comité & Nube",
    roles: ["DIRECCION", "ADMINISTRACION", "OPERACIONES"],
    items: [
      { href: "/comite", label: "Comité, MINVU & PDF", icon: FileText },
      { href: "/nube", label: "Google Drive & Equipo", icon: Cloud },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    state,
    loading,
    saving,
    error,
    storageMode,
    roleProfile,
    setRoleProfile,
    driveConnected,
    driveUser,
    driveConfig,
    driveConflict,
    hasUnsyncedDriveChanges,
    lastDriveSavedAt,
    connectDrive,
    syncNowFromDrive,
    pushCurrentStateToDrive,
    resolveConflictOverwrite,
    resolveConflictReload,
    updateState,
    replaceState,
    loadDemo,
    clearDemo,
  } = useAppState();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllModules, setShowAllModules] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cbre-centro-costanera-backup-${todayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Respaldo .json descargado.");
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const incoming = JSON.parse(text) as Partial<AppState>;
      if (!incoming || typeof incoming !== "object" || !incoming.buildingProfile) {
        throw new Error("Archivo .json no corresponde a un respaldo válido de Centro Costanera");
      }
      const base = createInitialState();
      const merged: AppState = {
        ...base,
        ...incoming,
        buildingProfile: { ...base.buildingProfile, ...incoming.buildingProfile },
        minvu: { ...base.minvu, ...(incoming.minvu || {}) },
        resolvedSignatures: incoming.resolvedSignatures || {},
      };
      await replaceState(merged);
      showToast("Respaldo .json restaurado correctamente.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Archivo inválido");
    } finally {
      e.target.value = "";
    }
  };

  const visibleSections = useMemo(() => {
    if (showAllModules || roleProfile === "DIRECCION") return NAV_SECTIONS;
    return NAV_SECTIONS.filter((sec) => sec.roles.includes(roleProfile));
  }, [showAllModules, roleProfile]);

  const searchResults = useMemo(() => {
    const q = normalizeText(searchQuery);
    if (!q || q.length < 2) return [];
    const results: { type: string; title: string; subtitle: string; href: string }[] = [];

    for (const u of state.units) {
      const hay = normalizeText(
        `${u.codigo} ${u.propietarioNombre} ${u.propietarioRut} ${u.arrendatarioNombre} ${u.saldoPendiente}`
      );
      if (hay.includes(q)) {
        results.push({
          type: "Unidad",
          title: u.codigo,
          subtitle: `${u.propietarioNombre || "Sin titular"} · Saldo ${formatClp(u.saldoPendiente)}`,
          href: `/unidades?unit=${encodeURIComponent(u.id)}`,
        });
      }
      if (results.length >= 25) break;
    }

    for (const eq of state.equipment) {
      if (normalizeText(`${eq.nombre} ${eq.codigoQr} ${eq.ubicacion}`).includes(q)) {
        results.push({
          type: "Equipo QR",
          title: `${eq.nombre} (${eq.codigoQr})`,
          subtitle: eq.ubicacion,
          href: `/equipos?equipo=${encodeURIComponent(eq.id)}`,
        });
      }
    }

    for (const t of state.tickets) {
      if (normalizeText(`${t.titulo} ${t.ubicacion} ${t.descripcion}`).includes(q)) {
        results.push({
          type: "Ticket",
          title: t.titulo,
          subtitle: `${t.estado} · ${t.ubicacion}`,
          href: "/operaciones",
        });
      }
    }

    for (const d of state.documents) {
      if (normalizeText(`${d.titulo} ${d.emisor} ${d.numeroDocumento}`).includes(q)) {
        results.push({
          type: "Documento",
          title: d.titulo,
          subtitle: d.fechaVencimiento ? `Vence ${d.fechaVencimiento}` : d.categoria,
          href: "/documentos",
        });
      }
    }

    for (const m of state.bankMovements) {
      if (normalizeText(`${m.descripcion} ${m.rutDetectado} ${m.abono}`).includes(q)) {
        results.push({
          type: "Cartola",
          title: `${m.nombreDetectado || m.descripcion.slice(0, 45)}`,
          subtitle: `${m.fecha} · ${formatClp(m.abono || m.cargo)} · ${m.status}`,
          href: "/conciliacion",
        });
      }
      if (results.length >= 40) break;
    }

    return results.slice(0, 18);
  }, [searchQuery, state]);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#012A2D] text-slate-100">
      <div className="border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          {!logoFailed ? (
            <div className="flex shrink-0 items-center justify-center rounded-md bg-white px-2.5 py-1.5 shadow-xs">
              <img
                src={`${BASE_PATH}/logo-cbre.png`}
                alt="CBRE"
                className="h-5 w-auto object-contain"
                onError={() => setLogoFailed(true)}
              />
            </div>
          ) : (
            <div className="flex h-8 w-20 items-center justify-center rounded bg-[#003F2D] px-2 font-black tracking-[0.22em] text-[#17E88F] ring-1 ring-[#17E88F]/30">
              CBRE
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-white">Centro Costanera</div>
            <div className="truncate text-[11px] text-emerald-200/80">
              RUT {state.buildingProfile.rutComunidad}
            </div>
          </div>
        </div>

        {/* Selector rápido de perfil */}
        <div className="mt-3">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300/70">
            Vista por Perfil
          </div>
          <select
            value={roleProfile}
            onChange={(e) => setRoleProfile(e.target.value as RoleProfile)}
            className="w-full rounded-lg border border-white/15 bg-[#003F2D] px-2.5 py-1.5 text-xs font-semibold text-white outline-none"
          >
            <option value="DIRECCION">Dirección (Todos)</option>
            <option value="ADMINISTRACION">Administración (Sebastián)</option>
            <option value="OPERACIONES">Operaciones (Rodrigo)</option>
          </select>
          {roleProfile !== "DIRECCION" && (
            <button
              type="button"
              onClick={() => setShowAllModules((p) => !p)}
              className="mt-1.5 text-[11px] font-medium text-[#17E88F] hover:underline"
            >
              {showAllModules ? "Filtrar solo mi perfil" : "Ver todos los módulos"}
            </button>
          )}
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {visibleSections.map((sec) => (
          <div key={sec.title}>
            <div className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-emerald-300/60">
              {sec.title}
            </div>
            <div className="space-y-0.5">
              {sec.items.map((item) => {
                const Icon = item.icon;
                const normalizedPath = pathname.replace(/\/$/, "") || "/";
                const active = normalizedPath === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition ${
                      active
                        ? "bg-[#00A651] font-semibold text-white shadow-sm"
                        : "text-slate-200/85 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3 text-xs">
        <Link
          href="/nube"
          className="block rounded-lg bg-black/25 p-2.5 text-emerald-100/90 hover:bg-black/40"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-medium">
              {driveConnected ? (
                <Cloud className="h-3.5 w-3.5 text-[#17E88F]" />
              ) : (
                <Database className="h-3.5 w-3.5 text-[#17E88F]" />
              )}
              {storageMode === "GOOGLE_DRIVE"
                ? "Google Drive ($0/mes)"
                : storageMode === "LOCAL_SQLITE"
                ? "SQLite Local ($0/mes)"
                : "Modo Navegador"}
            </span>
            <span className="h-2 w-2 rounded-full bg-[#17E88F]" />
          </div>
          <div className="mt-1 truncate text-[11px] text-slate-300">
            {driveConnected && driveUser
              ? `${driveUser.name}`
              : `${state.buildingProfile.banco} ${state.buildingProfile.cuentaCorriente}`}
          </div>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      <aside className="no-print hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-68 max-w-[85vw]">{SidebarContent}</div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
                aria-label="Abrir menú"
              >
                <Menu className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-600 hover:border-[#003F2D]/40 hover:bg-white"
              >
                <Search className="h-4 w-4 text-slate-400" />
                <span className="hidden sm:inline">Buscar unidad, RUT, equipo, ticket...</span>
                <span className="sm:hidden">Buscar...</span>
                <kbd className="hidden rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 md:inline">
                  Ctrl+K
                </kbd>
              </button>

              <div className="flex items-center gap-1.5">
                <label className="hidden text-xs font-medium text-slate-500 sm:inline">
                  Período:
                </label>
                <input
                  type="month"
                  value={state.activePeriod}
                  onChange={(e) => {
                    if (e.target.value) {
                      void updateState((prev) => ({ ...prev, activePeriod: e.target.value }));
                    }
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#003F2D] tabular-nums"
                />
                <span className="hidden text-xs text-slate-500 xl:inline">
                  ({periodLabel(state.activePeriod)})
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PwaInstallControl />
              {saving ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                  Guardando en Drive...
                </span>
              ) : driveConnected && !hasUnsyncedDriveChanges ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-[#003F2D]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#00A651]" />
                  <span className="hidden sm:inline">
                    Drive respaldado{" "}
                    {lastDriveSavedAt
                      ? new Date(lastDriveSavedAt).toLocaleTimeString("es-CL", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : ""}
                  </span>
                </span>
              ) : hasUnsyncedDriveChanges ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span className="hidden sm:inline">Sin subir a Drive</span>
                </span>
              ) : storageMode === "LOCAL_SQLITE" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-[#003F2D]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#00A651]" />
                  <span className="hidden sm:inline">SQLite Local</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Drive desconectado</span>
                </span>
              )}

              {driveConnected && hasUnsyncedDriveChanges ? (
                <button
                  type="button"
                  onClick={() => void pushCurrentStateToDrive()}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Subir pendientes
                </button>
              ) : driveConnected ? (
                <button
                  type="button"
                  onClick={() => void syncNowFromDrive()}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#003F2D] hover:bg-emerald-100"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-[#00A651]" />
                  <span className="hidden sm:inline">Sincronizar</span>
                </button>
              ) : driveConfig.clientId ? (
                <button
                  type="button"
                  onClick={() => void connectDrive()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#00A651] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#003F2D]"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Conectar Drive</span>
                </button>
              ) : (
                <Link
                  href="/nube"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Cloud className="h-3.5 w-3.5 text-[#00A651]" />
                  <span className="hidden sm:inline">Conectar Drive</span>
                </Link>
              )}

              {state.isDemoData ? (
                <button
                  type="button"
                  onClick={() => void clearDemo()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Limpiar demo
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void loadDemo()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#003F2D] hover:bg-emerald-100"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#00A651]" />
                  <span className="hidden md:inline">Cargar demo Centro Costanera</span>
                  <span className="md:hidden">Demo</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                title="Descargar respaldo completo .json"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Respaldo .json</span>
              </button>

              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                title="Restaurar respaldo .json"
              >
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Restaurar</span>
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="hidden"
              />
            </div>
          </div>

          {!driveConnected && storageMode === "BROWSER_OFFLINE" && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  {hasUnsyncedDriveChanges
                    ? "Tienes datos guardados solo en este navegador que aún NO están respaldados en Google Drive."
                    : "Google Drive desconectado: conecta tu cuenta para cargar y respaldar los datos compartidos con Rodrigo y Sebastián."}
                </span>
              </div>
              {driveConfig.clientId ? (
                <button
                  type="button"
                  onClick={() => void connectDrive()}
                  className="rounded bg-[#00A651] px-3 py-1 font-bold text-white hover:bg-[#003F2D]"
                >
                  Conectar y Respaldar ahora
                </button>
              ) : (
                <Link
                  href="/nube"
                  className="rounded bg-[#003F2D] px-3 py-1 font-bold text-white"
                >
                  Configurar Drive
                </Link>
              )}
            </div>
          )}

          {driveConflict && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                {driveConflict.message}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void resolveConflictReload()}
                  className="rounded bg-[#003F2D] px-2.5 py-1 font-bold text-white"
                >
                  Recargar desde Drive
                </button>
                <button
                  type="button"
                  onClick={() => void resolveConflictOverwrite()}
                  className="rounded border border-amber-400 bg-white px-2.5 py-1 font-semibold text-amber-900"
                >
                  Guardar mis cambios igual
                </button>
              </div>
            </div>
          )}

          {error && !driveConflict && (
            <div className="mt-2 rounded bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
        </header>

        <main className="flex-1 p-4 md:p-6">
          {loading ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              Cargando sistema CBRE Centro Costanera...
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {searchOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por unidad (1001A), residente, RUT, monto, equipo QR, ticket o documento..."
                className="flex-1 text-sm outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-2">
              {searchQuery.trim().length < 2 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Escribe al menos 2 caracteres para buscar en toda la aplicación.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Sin coincidencias para &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <div className="space-y-1">
                  {searchResults.map((r, i) => (
                    <button
                      key={`${r.type}-${i}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery("");
                        router.push(r.href);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-emerald-50"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {r.title}
                        </div>
                        <div className="truncate text-xs text-slate-500">{r.subtitle}</div>
                      </div>
                      <span className="ml-3 shrink-0 rounded bg-[#003F2D]/10 px-2 py-0.5 text-[11px] font-semibold text-[#003F2D]">
                        {r.type}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="no-print fixed bottom-4 right-4 z-50 rounded-lg bg-[#012A2D] px-4 py-2.5 text-sm font-medium text-white shadow-lg ring-1 ring-[#17E88F]/30">
          {toast}
        </div>
      )}
    </div>
  );
}
