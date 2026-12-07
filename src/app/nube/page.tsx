"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Cloud,
  Copy,
  FolderSync,
  LogOut,
  RefreshCw,
  Share2,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";

export default function NubePage() {
  const {
    storageMode,
    driveConfig,
    setDriveConfig,
    driveUser,
    driveConnected,
    driveSyncMeta,
    connectDrive,
    disconnectDrive,
    syncNowFromDrive,
    pushCurrentStateToDrive,
    saving,
  } = useAppState();

  const [clientId, setClientId] = useState(driveConfig.clientId);
  const [folderId, setFolderId] = useState(driveConfig.folderId);
  const [folderName, setFolderName] = useState(
    driveConfig.folderName || "CBRE Centro Costanera - Datos"
  );
  const [copied, setCopied] = useState(false);

  const inviteUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    const activeClient = clientId.trim() || driveConfig.clientId;
    const activeFolder = folderId.trim() || driveConfig.folderId;
    if (!activeClient) return "";
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("driveClientId", activeClient);
    if (activeFolder) url.searchParams.set("driveFolderId", activeFolder);
    return url.toString();
  }, [clientId, folderId, driveConfig]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextCfg = {
      clientId: clientId.trim(),
      folderId: folderId.trim(),
      folderName: folderName.trim() || "CBRE Centro Costanera - Datos",
    };
    setDriveConfig(nextCfg);
    await connectDrive(nextCfg);
  };

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Sincronización Google Drive & Equipo (CBRE)
          </h1>
          <p className="text-sm text-slate-500">
            Comparte los datos en una carpeta privada de tu Google Drive con Rodrigo (Operaciones) y Sebastián (Administración) a $0/mes.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
            driveConnected
              ? "bg-emerald-100 text-[#003F2D]"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          <Cloud className="h-4 w-4 text-[#00A651]" />
          Modo actual: {storageMode}
        </span>
      </div>

      {/* Estado de Conexión y Archivos */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleConnect}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 text-xs"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ShieldCheck className="h-5 w-5 text-[#00A651]" />
            <h2 className="text-base font-bold text-slate-900">
              Conexión OAuth Google Drive (Cuentas @gmail.com)
            </h2>
          </div>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700">
              Google OAuth Client ID (Web Application en Google Cloud)
            </span>
            <input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="1234567890-abcdefg.apps.googleusercontent.com"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">
                ID Carpeta Compartida Drive (opcional al crear por primera vez)
              </span>
              <input
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                placeholder="Se crea/detecta automáticamente si lo dejas vacío"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">Nombre de Carpeta en Drive</span>
              <input
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {!driveConnected ? (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#00A651] px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-[#003F2D]"
              >
                <Cloud className="h-4 w-4" />
                {saving ? "Conectando..." : "Conectar con Google Drive"}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void syncNowFromDrive()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#003F2D] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#012A2D]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sincronizar ahora
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void pushCurrentStateToDrive()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#003F2D] hover:bg-emerald-100"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  Subir datos actuales a Drive
                </button>
                <button
                  type="button"
                  onClick={() => disconnectDrive()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Desconectar
                </button>
              </>
            )}
          </div>

          {driveConnected && driveUser && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-[#003F2D]">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4 text-[#00A651]" />
                Conectado como {driveUser.name} ({driveUser.email})
              </div>
              <div className="mt-1 text-[11px] text-slate-600">
                Carpeta activa: <strong>{driveConfig.folderName}</strong> · ID:{" "}
                <code>{driveConfig.folderId}</code>
              </div>
            </div>
          )}
        </form>

        {/* Archivos separados y enlace de invitación */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <FolderSync className="h-4 w-4 text-[#00A651]" />
              Archivos Paralelos en Drive (Anti-conflictos)
            </div>
            <p className="mt-1 text-slate-500">
              Sebastián y Rodrigo pueden trabajar al mismo tiempo sin pisarse porque Finanzas y Operaciones se guardan en archivos separados:
            </p>
            <div className="mt-3 space-y-2">
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                <div className="font-bold text-[#003F2D]">finanzas.json (Administración)</div>
                <div className="text-[11px] text-slate-500">
                  Último cambio:{" "}
                  {driveSyncMeta.financeModifiedTime
                    ? `${new Date(driveSyncMeta.financeModifiedTime).toLocaleString("es-CL")} (${driveSyncMeta.financeUpdatedBy || "CBRE"})`
                    : "Pendiente de sincronizar"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                <div className="font-bold text-[#003F2D]">operaciones.json (Terreno & Comité)</div>
                <div className="text-[11px] text-slate-500">
                  Último cambio:{" "}
                  {driveSyncMeta.operationsModifiedTime
                    ? `${new Date(driveSyncMeta.operationsModifiedTime).toLocaleString("es-CL")} (${driveSyncMeta.operationsUpdatedBy || "CBRE"})`
                    : "Pendiente de sincronizar"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                <div className="font-bold text-slate-700">backups/YYYY-MM-DD-completo.json</div>
                <div className="text-[11px] text-slate-500">
                  Respaldo diario automático + carpeta privada <code>uploads/</code> para fotos y PDFs.
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Share2 className="h-4 w-4 text-[#00A651]" />
              Enlace de Invitación 1-Clic (Rodrigo y Sebastián)
            </div>
            <p className="mt-1 text-slate-500">
              1) Comparte la carpeta <strong>{driveConfig.folderName}</strong> en Google Drive como <em>Editor</em> con sus correos <code>@gmail.com</code>.{" "}
              2) Envíales este enlace para que entren ya configurados:
            </p>
            <div className="mt-2 flex gap-2">
              <input
                readOnly
                value={inviteUrl || "Configura tu Client ID arriba para generar el enlace..."}
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px]"
              />
              <button
                type="button"
                disabled={!inviteUrl}
                onClick={() => void handleCopyInvite()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#003F2D] px-3 py-1.5 font-bold text-white disabled:bg-slate-300"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "¡Copiado!" : "Copiar"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Guía rápida */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs">
        <h3 className="text-sm font-bold text-slate-900">
          Resumen rápido para cuentas @gmail.com ($0/mes)
        </h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-600">
          <li>
            En Google Cloud Console (gratis, sin tarjeta), crea un proyecto y habilita{" "}
            <strong>Google Drive API</strong>.
          </li>
          <li>
            En <em>Pantalla de consentimiento OAuth</em> elige <strong>Externo</strong> (en modo{" "}
            <em>Testing</em>) y agrega los 3 correos <code>@gmail.com</code> (tuyo, Rodrigo y Sebastián) en{" "}
            <strong>Usuarios de prueba</strong>.
          </li>
          <li>
            Crea una credencial <strong>ID de cliente OAuth → Aplicación web</strong> agregando en{" "}
            <em>Orígenes autorizados de JavaScript</em>: <code>http://localhost:3100</code> y tu URL de GitHub Pages (ej.{" "}
            <code>https://tu-usuario.github.io</code>).
          </li>
          <li>
            Pega ese <strong>Client ID</strong> arriba, conecta con tu Gmail, comparte la carpeta creada en Drive con Rodrigo y Sebastián, y envíales el enlace 1-clic.
          </li>
        </ol>
      </div>
    </div>
  );
}
