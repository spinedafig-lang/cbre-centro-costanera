"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarRange,
  CheckCircle2,
  Database,
  FileText,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import {
  addDaysIso,
  formatClp,
  formatDateCl,
  makeId,
  normalizeText,
  todayIso,
} from "@/lib/format";
import { getEquipmentSemaphore } from "@/lib/legal";
import {
  createCostaneraEquipmentCatalog,
  formatFrequencyLabel,
} from "@/lib/costanera-equipment";
import { uploadLocalFile } from "@/lib/upload-client";
import { DriveFileLink } from "@/components/DriveMedia";
import { EquipmentItem, EquipmentStatus, MaintenanceRecord } from "@/types/domain";
import { QrSheetModal } from "@/components/QrSheetModal";

const SEMAPHORE_BADGE: Record<EquipmentStatus, string> = {
  OPERATIVO: "bg-emerald-100 text-[#003F2D]",
  POR_VENCER: "bg-amber-100 text-amber-800",
  VENCIDA: "bg-rose-100 text-rose-700",
  POR_PROGRAMAR: "bg-slate-100 text-slate-600",
};

export default function EquiposPage() {
  const { state, updateState } = useAppState();
  const [view, setView] = useState<"LISTA" | "GANTT">("LISTA");
  const [searchQuery, setSearchQuery] = useState("");
  const [catFilter, setCatFilter] = useState("TODAS");
  const [catalogMsg, setCatalogMsg] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [qrItems, setQrItems] = useState<EquipmentItem[] | null>(null);
  const [maintTarget, setMaintTarget] = useState<EquipmentItem | null>(null);
  const [receiptRecord, setReceiptRecord] = useState<MaintenanceRecord | null>(null);

  // New Equipment Form
  const [eqName, setEqName] = useState("");
  const [eqCat, setEqCat] = useState("Ascensores");
  const [eqLoc, setEqLoc] = useState("");
  const [eqBrand, setEqBrand] = useState("");
  const [eqModel, setEqModel] = useState("");
  const [eqSerial, setEqSerial] = useState("");
  const [eqVendor, setEqVendor] = useState("");
  const [eqFreq, setEqFreq] = useState(30);

  // Maintenance Form
  const [mDate, setMDate] = useState(todayIso());
  const [mTech, setMTech] = useState("");
  const [mCost, setMCost] = useState("");
  const [mResult, setMResult] = useState<EquipmentItem["estadoOperativo"]>("OPERATIVO");
  const [mObs, setMObs] = useState("");
  const [mFile, setMFile] = useState<File | null>(null);

  const today = todayIso();
  const todayRound = useMemo(
    () => state.rounds.find((r) => r.fecha === today),
    [state.rounds, today]
  );

  const todayRoundMap = useMemo(() => {
    const map = new Map<string, string>();
    if (todayRound) {
      for (const it of todayRound.items) {
        map.set(it.equipmentId, it.status);
      }
    }
    return map;
  }, [todayRound]);

  const categories = useMemo(() => {
    const set = new Set(state.equipment.map((e) => e.categoria).filter(Boolean));
    return ["TODAS", ...Array.from(set).sort()];
  }, [state.equipment]);

  const filteredEquipment = useMemo(() => {
    const q = normalizeText(searchQuery);
    return state.equipment.filter((eq) => {
      if (catFilter !== "TODAS" && eq.categoria !== catFilter) return false;
      if (!q) return true;
      return normalizeText(
        `${eq.nombre} ${eq.codigoQr} ${eq.categoria} ${eq.ubicacion} ${eq.empresaMantenedora}`
      ).includes(q);
    });
  }, [state.equipment, searchQuery, catFilter]);

  const handleLoadCatalog = async () => {
    const catalog = createCostaneraEquipmentCatalog();
    const byQr = new Map(catalog.map((c) => [c.codigoQr, c]));
    const byName = new Map(catalog.map((c) => [normalizeText(c.nombre), c]));

    let updatedFreqs = 0;
    const updatedExisting = state.equipment.map((eq) => {
      const match = byQr.get(eq.codigoQr) || byName.get(normalizeText(eq.nombre));
      if (!match || eq.periodicidadDias === match.periodicidadDias) return eq;
      updatedFreqs++;
      return {
        ...eq,
        periodicidadDias: match.periodicidadDias,
        proximaMantencionFecha: eq.ultimaMantencionFecha
          ? addDaysIso(eq.ultimaMantencionFecha, match.periodicidadDias)
          : eq.proximaMantencionFecha,
      };
    });

    const existingKeys = new Set(
      updatedExisting.flatMap((e) => [e.codigoQr, normalizeText(e.nombre)])
    );
    const missing = catalog.filter(
      (item) => !existingKeys.has(item.codigoQr) && !existingKeys.has(normalizeText(item.nombre))
    );

    if (missing.length === 0 && updatedFreqs === 0) {
      setCatalogMsg(`Catálogo oficial al día (${catalog.length} equipos y frecuencias exactas).`);
      setTimeout(() => setCatalogMsg(null), 3500);
      return;
    }

    await updateState((prev) => ({
      ...prev,
      equipment: [...updatedExisting, ...missing],
      auditLog: [
        {
          id: makeId("aud"),
          timestamp: new Date().toISOString(),
          modulo: "Equipos",
          accion: "Sincronización Catálogo Centro Costanera",
          detalle: `Agregados: ${missing.length}, frecuencias actualizadas: ${updatedFreqs}.`,
        },
        ...prev.auditLog,
      ],
    }));
    setCatalogMsg(
      `Catálogo sincronizado: ${missing.length} agregado(s), ${updatedFreqs} frecuencia(s) actualizada(s).`
    );
    setTimeout(() => setCatalogMsg(null), 4000);
  };

  const handleAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eqName.trim()) return;
    const item: EquipmentItem = {
      id: makeId("eq"),
      codigoQr: `CBRE-CC-${String(state.equipment.length + 1).padStart(3, "0")}`,
      nombre: eqName.trim(),
      categoria: eqCat,
      ubicacion: eqLoc.trim() || "Sala Técnica",
      marca: eqBrand.trim(),
      modelo: eqModel.trim(),
      numeroSerie: eqSerial.trim(),
      empresaMantenedora: eqVendor.trim(),
      telefonoMantenedor: "",
      periodicidadDias: Number(eqFreq) || 30,
      ultimaMantencionFecha: "",
      proximaMantencionFecha: "",
      estadoOperativo: "OPERATIVO",
      notas: "",
    };
    setEqName("");
    setEqLoc("");
    setEqBrand("");
    setEqModel("");
    setEqSerial("");
    setEqVendor("");
    setShowNew(false);
    await updateState((prev) => ({ ...prev, equipment: [item, ...prev.equipment] }));
  };

  const handleRegisterMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintTarget) return;

    let archivoUrl = "";
    let archivoNombre = "";
    if (mFile) {
      const up = await uploadLocalFile(mFile, "mantenciones");
      archivoUrl = up.url;
      archivoNombre = up.fileName;
    }

    const rec: MaintenanceRecord = {
      id: makeId("mnt"),
      equipmentId: maintTarget.id,
      equipmentName: maintTarget.nombre,
      fecha: mDate,
      tecnico: mTech.trim() || "Técnico asignado",
      empresa: maintTarget.empresaMantenedora,
      costoClp: Number(mCost) || 0,
      estadoResultante: mResult,
      observaciones: mObs.trim(),
      archivoUrl: archivoUrl || undefined,
      archivoNombre: archivoNombre || undefined,
    };

    const nextDue = addDaysIso(mDate, maintTarget.periodicidadDias || 30);

    await updateState((prev) => ({
      ...prev,
      maintenances: [rec, ...prev.maintenances],
      equipment: prev.equipment.map((eq) =>
        eq.id === maintTarget.id
          ? {
              ...eq,
              ultimaMantencionFecha: mDate,
              proximaMantencionFecha: nextDue,
              estadoOperativo: mResult,
            }
          : eq
      ),
    }));

    setMaintTarget(null);
    setMTech("");
    setMCost("");
    setMObs("");
    setMFile(null);
    setReceiptRecord(rec);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Equipos, Salas Técnicas, Carta Gantt & Códigos QR
          </h1>
          <p className="text-sm text-slate-500">
            Semáforo adaptativo de 4 estados, mantenciones con PDF local y láminas QR nivel H con marca CBRE.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setView(view === "LISTA" ? "GANTT" : "LISTA")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <CalendarRange className="h-4 w-4 text-[#00A651]" />
            {view === "LISTA" ? "Ver Carta Gantt" : "Ver Lista"}
          </button>
          <button
            type="button"
            onClick={() => void handleLoadCatalog()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-[#003F2D] hover:bg-emerald-100"
          >
            <Database className="h-4 w-4 text-[#00A651]" />
            Sincronizar Catálogo Edificio (52)
          </button>
          <button
            type="button"
            disabled={filteredEquipment.length === 0}
            onClick={() => setQrItems(filteredEquipment)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <QrCode className="h-4 w-4 text-[#003F2D]" />
            Imprimir QR ({filteredEquipment.length})
          </button>
          <button
            type="button"
            onClick={() => setShowNew((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#003F2D]"
          >
            <Plus className="h-4 w-4" />
            Nuevo Equipo / Sala
          </button>
        </div>
      </div>

      {/* Banner Ronda de Hoy */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[#003F2D]">
          <CheckCircle2 className="h-4 w-4 text-[#00A651]" />
          Ronda de hoy ({formatDateCl(today)}):{" "}
          {todayRound
            ? `${todayRound.items.filter((i) => i.status !== "PENDIENTE").length} de ${
                todayRound.items.length
              } revisados`
            : "Aún no iniciada"}
        </div>
        <Link href="/rondas" className="font-bold text-[#003F2D] underline">
          Ir a Ronda en Terreno →
        </Link>
      </div>

      {/* Filtros y Búsqueda */}
      <div className="no-print flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar equipo, código QR, torre, chiller, mantenedor..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === "TODAS" ? `Todas las categorías (${state.equipment.length})` : c}
            </option>
          ))}
        </select>
      </div>

      {catalogMsg && (
        <div className="no-print rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-[#003F2D]">
          {catalogMsg}
        </div>
      )}

      {/* New Equipment Form */}
      {showNew && (
        <form
          onSubmit={handleAddEquipment}
          className="no-print grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4 text-xs"
        >
          <input
            value={eqName}
            onChange={(e) => setEqName(e.target.value)}
            placeholder="Nombre equipo / sala técnica"
            required
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <select
            value={eqCat}
            onChange={(e) => setEqCat(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2"
          >
            <option>Ascensores</option>
            <option>Bombas y Estanques</option>
            <option>Generador Eléctrico</option>
            <option>Salas Eléctricas</option>
            <option>Climatización / HVAC</option>
            <option>Red Húmeda / Seca</option>
            <option>Portones y Accesos</option>
            <option>CCTV y Seguridad</option>
            <option>Sala de Basura</option>
          </select>
          <input
            value={eqLoc}
            onChange={(e) => setEqLoc(e.target.value)}
            placeholder="Ubicación (ej. Subterráneo -2)"
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            value={eqVendor}
            onChange={(e) => setEqVendor(e.target.value)}
            placeholder="Empresa mantenedora"
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            value={eqBrand}
            onChange={(e) => setEqBrand(e.target.value)}
            placeholder="Marca"
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            value={eqModel}
            onChange={(e) => setEqModel(e.target.value)}
            placeholder="Modelo"
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            value={eqSerial}
            onChange={(e) => setEqSerial(e.target.value)}
            placeholder="N° Serie"
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <div className="flex gap-2">
            <input
              type="number"
              value={eqFreq}
              onChange={(e) => setEqFreq(Number(e.target.value) || 30)}
              placeholder="Periodicidad (días)"
              className="w-28 rounded-lg border border-slate-300 px-2 py-2 tabular-nums"
            />
            <button type="submit" className="flex-1 rounded-lg bg-[#003F2D] font-bold text-white">
              Crear
            </button>
          </div>
        </form>
      )}

      {view === "LISTA" ? (
        <div className="no-print grid gap-4 md:grid-cols-2">
          {filteredEquipment.map((eq) => {
            const sem = getEquipmentSemaphore(eq, today);
            const rndStatus = todayRoundMap.get(eq.id);
            return (
              <div key={eq.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${SEMAPHORE_BADGE[sem.status]}`}>
                        {sem.label}
                      </span>
                      {rndStatus && rndStatus !== "PENDIENTE" ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#003F2D]">
                          ✓ Revisado hoy
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                          ○ Pendiente hoy
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-slate-900">{eq.nombre}</h3>
                    <p className="text-xs text-slate-500">
                      {eq.categoria} · {eq.ubicacion} · {eq.empresaMantenedora || "Sin mantenedor"}
                    </p>
                    {(eq.marca || eq.numeroSerie) && (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {eq.marca} {eq.modelo} {eq.numeroSerie ? `· S/N ${eq.numeroSerie}` : ""}
                      </p>
                    )}
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#003F2D] tabular-nums">
                    {eq.codigoQr}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <div className="text-slate-500 tabular-nums">
                    Última: {formatDateCl(eq.ultimaMantencionFecha)} · Próxima:{" "}
                    <strong>{formatDateCl(eq.proximaMantencionFecha)}</strong> ·{" "}
                    <span className="font-semibold text-[#003F2D]">
                      {formatFrequencyLabel(eq.periodicidadDias)}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setQrItems([eq])}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      QR
                    </button>
                    <button
                      type="button"
                      onClick={() => setMaintTarget(eq)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#003F2D] px-2.5 py-1 font-bold text-white hover:bg-[#012A2D]"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Registrar Mantención
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void updateState((prev) => ({
                          ...prev,
                          equipment: prev.equipment.filter((x) => x.id !== eq.id),
                        }))
                      }
                      className="rounded-lg border border-rose-200 p-1 text-rose-500 hover:bg-rose-50"
                      title="Eliminar equipo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Carta Gantt Preventiva */
        <div className="no-print overflow-x-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            Carta Gantt Preventiva (Próximos vencimientos)
          </h2>
          <table className="mt-3 w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                <th className="px-3 py-2">Equipo</th>
                <th className="px-3 py-2">Periodicidad</th>
                <th className="px-3 py-2">Última</th>
                <th className="px-3 py-2">Próxima</th>
                <th className="px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filteredEquipment.map((eq) => {
                const sem = getEquipmentSemaphore(eq, today);
                return (
                  <tr key={eq.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-bold">{eq.nombre}</td>
                    <td className="px-3 py-2 tabular-nums">
                      {formatFrequencyLabel(eq.periodicidadDias)} ({eq.periodicidadDias}d)
                    </td>
                    <td className="px-3 py-2 tabular-nums">{formatDateCl(eq.ultimaMantencionFecha)}</td>
                    <td className="px-3 py-2 font-semibold tabular-nums">
                      {formatDateCl(eq.proximaMantencionFecha)}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${SEMAPHORE_BADGE[sem.status]}`}>
                        {sem.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Historial de Mantenciones */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">
          Historial de Mantenciones ({state.maintenances.length})
        </h2>
        <div className="mt-3 space-y-2">
          {state.maintenances.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
              <div>
                <span className="font-bold text-slate-900">{m.equipmentName}</span> ·{" "}
                {formatDateCl(m.fecha)} · Técnico: {m.tecnico} ·{" "}
                <span className="font-bold tabular-nums">{formatClp(m.costoClp)}</span>
                <div className="text-slate-500">{m.observaciones}</div>
              </div>
              <div className="flex items-center gap-2">
                {m.archivoUrl && (
                  <DriveFileLink
                    url={m.archivoUrl}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    PDF
                  </DriveFileLink>
                )}
                <button
                  type="button"
                  onClick={() => setReceiptRecord(m)}
                  className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-[#003F2D]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Comprobante
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modal Registrar Mantención */}
      {maintTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleRegisterMaintenance}
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-2xl text-xs"
          >
            <h2 className="text-base font-bold text-slate-900">
              Registrar Mantención — {maintTarget.nombre}
            </h2>
            <input
              type="date"
              value={mDate}
              onChange={(e) => setMDate(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              value={mTech}
              onChange={(e) => setMTech(e.target.value)}
              placeholder="Nombre del técnico"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              value={mCost}
              onChange={(e) => setMCost(e.target.value)}
              placeholder="Costo CLP"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
            <select
              value={mResult}
              onChange={(e) => setMResult(e.target.value as EquipmentItem["estadoOperativo"])}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="OPERATIVO">Operativo</option>
              <option value="OBSERVACION">En Observación</option>
              <option value="FUERA_DE_SERVICIO">Fuera de Servicio</option>
            </select>
            <textarea
              rows={3}
              value={mObs}
              onChange={(e) => setMObs(e.target.value)}
              placeholder="Observaciones técnicas..."
              className="w-full rounded-lg border border-slate-300 p-2"
            />
            <label className="block">
              <span className="font-semibold text-slate-600">Adjuntar Informe PDF local</span>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setMFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMaintTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 font-semibold"
              >
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-[#00A651] px-4 py-2 font-bold text-white">
                Guardar Mantención
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Comprobante Imprimible */}
      {receiptRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <img
                  src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/logo-cbre.png`}
                  alt="CBRE"
                  className="h-4 w-auto object-contain"
                />
                <span className="text-xs font-bold tracking-widest text-[#003F2D]">
                  · {state.buildingProfile.nombre.toUpperCase()}
                </span>
              </div>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                Comprobante de Mantención Técnica
              </h2>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div><strong>Equipo:</strong> {receiptRecord.equipmentName}</div>
              <div><strong>Fecha:</strong> {formatDateCl(receiptRecord.fecha)}</div>
              <div><strong>Técnico / Empresa:</strong> {receiptRecord.tecnico} ({receiptRecord.empresa || "—"})</div>
              <div><strong>Costo:</strong> {formatClp(receiptRecord.costoClp)}</div>
              <div><strong>Estado resultante:</strong> {receiptRecord.estadoResultante}</div>
              <div><strong>Observaciones:</strong> {receiptRecord.observaciones || "Sin observaciones."}</div>
            </div>
            <div className="no-print mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiptRecord(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg bg-[#003F2D] px-4 py-1.5 text-xs font-bold text-white"
              >
                Imprimir Comprobante
              </button>
            </div>
          </div>
        </div>
      )}

      {qrItems && (
        <QrSheetModal
          items={qrItems}
          buildingName={state.buildingProfile.nombre}
          onClose={() => setQrItems(null)}
        />
      )}
    </div>
  );
}
