"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { DriveFileLink } from "@/components/DriveMedia";
import {
  CheckCircle2,
  Download,
  FileText,
  History,
  Megaphone,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import {
  addYearsIso,
  daysBetween,
  downloadCsv,
  formatClp,
  formatDateCl,
  makeId,
  periodLabel,
  todayIso,
} from "@/lib/format";
import {
  computeArt5Completeness,
  computeDashboardMetrics,
  getEquipmentSemaphore,
} from "@/lib/legal";
import { CommitteeAgreement, NoticeItem } from "@/types/domain";

type ComiteTab = "INFORME" | "MINVU" | "ASAMBLEA" | "ACUERDOS" | "HISTORICO";

export default function ComitePage() {
  const { state, updateState } = useAppState();
  const [tab, setTab] = useState<ComiteTab>("INFORME");
  const [includeAllEquipInPdf, setIncludeAllEquipInPdf] = useState(false);
  const [asambleaFilter, setAsambleaFilter] = useState<"TODOS" | "HABILES" | "INHABILES">("TODOS");

  // Agreement & Notice inputs
  const [agrTitle, setAgrTitle] = useState("");
  const [agrDetail, setAgrDetail] = useState("");
  const [notTitle, setNotTitle] = useState("");
  const [notBody, setNotBody] = useState("");

  const today = todayIso();
  const metrics = useMemo(() => computeDashboardMetrics(state), [state]);
  const art5 = useMemo(() => computeArt5Completeness(state.units), [state.units]);

  // Cross-check PDF documents for MINVU
  const policyDocCommon = useMemo(
    () =>
      state.documents.find(
        (d) =>
          d.categoria === "POLIZA_SEGURO" &&
          (d.titulo.toLowerCase().includes("espacios") || d.titulo.toLowerCase().includes("incendio"))
      ) || state.documents.find((d) => d.categoria === "POLIZA_SEGURO"),
    [state.documents]
  );

  const policyDocLife = useMemo(
    () =>
      state.documents.find(
        (d) => d.categoria === "POLIZA_SEGURO" && d.titulo.toLowerCase().includes("vida")
      ),
    [state.documents]
  );

  const emergencyDoc = useMemo(
    () => state.documents.find((d) => d.categoria === "PLAN_EMERGENCIA"),
    [state.documents]
  );

  // Nómina Asamblea Art. 15 y 17 (hábiles = al día o saldo <= 50, inhábiles = con deuda)
  const assemblyList = useMemo(() => {
    return state.units.map((u) => {
      const habil = u.saldoPendiente <= 50 && u.mesesMora === 0;
      return { unit: u, habil };
    });
  }, [state.units]);

  const filteredAssembly = useMemo(() => {
    if (asambleaFilter === "HABILES") return assemblyList.filter((a) => a.habil);
    if (asambleaFilter === "INHABILES") return assemblyList.filter((a) => !a.habil);
    return assemblyList;
  }, [assemblyList, asambleaFilter]);

  const equipmentForPdf = useMemo(() => {
    const list = state.equipment.map((eq) => ({
      eq,
      sem: getEquipmentSemaphore(eq, today),
    }));
    if (includeAllEquipInPdf) return list;
    return list.filter((x) => x.sem.status === "VENCIDA" || x.sem.status === "POR_VENCER");
  }, [state.equipment, includeAllEquipInPdf, today]);

  const handleRenewInsurance = async (field: "seguroEspaciosComunesVence" | "seguroVidaPersonalVence") => {
    const cur = state.minvu[field];
    const nextDate = addYearsIso(cur, 1);
    await updateState((prev) => ({
      ...prev,
      minvu: { ...prev.minvu, [field]: nextDate },
      auditLog: [
        {
          id: makeId("aud"),
          timestamp: new Date().toISOString(),
          modulo: "MINVU",
          accion: "Renovación +1 Año",
          detalle: `${field} renovado hasta ${nextDate}`,
        },
        ...prev.auditLog,
      ],
    }));
  };

  const handleAddAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agrTitle.trim()) return;
    const item: CommitteeAgreement = {
      id: makeId("agr"),
      fecha: today,
      titulo: agrTitle.trim(),
      detalle: agrDetail.trim(),
      estado: "PENDIENTE",
      responsable: state.buildingProfile.responsableCbreNombre || "CBRE",
    };
    setAgrTitle("");
    setAgrDetail("");
    await updateState((prev) => ({ ...prev, agreements: [item, ...prev.agreements] }));
  };

  const handleAddNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notTitle.trim()) return;
    const item: NoticeItem = {
      id: makeId("not"),
      fecha: today,
      titulo: notTitle.trim(),
      contenido: notBody.trim(),
      prioridad: "NORMAL",
      vigenteHasta: "",
    };
    setNotTitle("");
    setNotBody("");
    await updateState((prev) => ({ ...prev, notices: [item, ...prev.notices] }));
  };

  const renderSemaforoDate = (iso: string) => {
    if (!iso) return <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">Sin fecha</span>;
    const diff = daysBetween(today, iso);
    if (diff < 0) return <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">Vencido ({Math.abs(diff)}d)</span>;
    if (diff <= 45) return <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Por vencer ({diff}d)</span>;
    return <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#003F2D]">Vigente ({diff}d)</span>;
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Comité, Semáforo MINVU (Ley 21.442), Asamblea & Cierres
          </h1>
          <p className="text-sm text-slate-500">
            Informe Ejecutivo PDF 1-clic, cumplimiento normativo cruzado con documentos locales y cierres históricos en SQLite.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#003F2D] px-4 py-2 text-xs font-bold text-white shadow hover:bg-[#012A2D]"
        >
          <Printer className="h-4 w-4" />
          Imprimir / Guardar PDF Comité
        </button>
      </div>

      {/* Tabs */}
      <div className="no-print flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            ["INFORME", "Informe Ejecutivo PDF"],
            ["MINVU", "Semáforo MINVU (Ley 21.442)"],
            ["ASAMBLEA", `Nómina Asamblea (${assemblyList.filter((a) => a.habil).length}/${assemblyList.length})`],
            ["ACUERDOS", "Acuerdos, Avisos & Auditoría"],
            ["HISTORICO", `Cierres Históricos (${state.monthlyClosures.length})`],
          ] as [ComiteTab, string][]
        ).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold ${
              tab === id
                ? "bg-[#003F2D] text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* TAB 1: INFORME EJECUTIVO PDF */}
      {tab === "INFORME" && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          {/* Header Corporativo PDF */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#003F2D] pb-4">
            <div>
              <div className="flex items-center gap-2.5">
                <img
                  src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/logo-cbre.png`}
                  alt="CBRE"
                  className="h-5 w-auto object-contain"
                />
                <span className="text-xs font-bold tracking-[0.2em] text-[#00A651]">
                  · PROPIEDAD INMOBILIARIA
                </span>
              </div>
              <h2 className="mt-1 text-2xl font-bold text-[#012A2D]">
                Informe Ejecutivo Mensual — {state.buildingProfile.nombre}
              </h2>
              <p className="text-xs text-slate-500">
                Período: {periodLabel(state.activePeriod)} · {state.buildingProfile.direccion},{" "}
                {state.buildingProfile.comuna} · RUT {state.buildingProfile.rutComunidad}
              </p>
            </div>
            <div className="text-right text-xs text-slate-500 tabular-nums">
              Emitido el {formatDateCl(today)}
            </div>
          </div>

          {/* KPIs Financieros */}
          <div className="print-break-avoid grid gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">Total Emitido</div>
              <div className="mt-0.5 text-lg font-bold tabular-nums">{formatClp(metrics.totalEmitido)}</div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <div className="text-[#003F2D]">Recaudado ({metrics.pctRecaudacion.toFixed(1)}%)</div>
              <div className="mt-0.5 text-lg font-bold text-[#003F2D] tabular-nums">
                {formatClp(metrics.totalRecaudado)}
              </div>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
              <div className="text-rose-700">Morosidad Total ({metrics.corteCount} corte Art.20)</div>
              <div className="mt-0.5 text-lg font-bold text-rose-700 tabular-nums">
                {formatClp(metrics.morosidadTotal)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">Fondo Reserva (Art. 39)</div>
              <div className="mt-0.5 text-lg font-bold tabular-nums">
                {formatClp(state.buildingProfile.fondoReservaSaldo)}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {metrics.mesesCoberturaReserva.toFixed(1)} meses cobertura
              </div>
            </div>
          </div>

          {/* Egresos & Equipos */}
          <div className="print-break-avoid grid gap-6 md:grid-cols-2 text-xs">
            <div>
              <h3 className="font-bold text-slate-900">
                Resumen Egresos ({formatClp(metrics.egresosPeriodo)})
              </h3>
              <div className="mt-2 space-y-1.5">
                {state.expenses
                  .filter((e) => e.periodo === state.activePeriod)
                  .slice(0, 8)
                  .map((e) => (
                    <div key={e.id} className="flex justify-between border-b border-slate-100 py-1">
                      <span>
                        {e.proveedor} ({e.categoria})
                      </span>
                      <span className="font-bold tabular-nums">{formatClp(e.monto)}</span>
                    </div>
                  ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">
                  Estado de Equipos y Mantenciones
                </h3>
                <label className="no-print flex items-center gap-1 text-[11px] text-slate-600">
                  <input
                    type="checkbox"
                    checked={includeAllEquipInPdf}
                    onChange={(e) => setIncludeAllEquipInPdf(e.target.checked)}
                  />
                  Imprimir todos
                </label>
              </div>
              <div className="mt-2 space-y-1.5">
                {equipmentForPdf.length === 0 ? (
                  <div className="rounded bg-emerald-50 p-2 text-[#003F2D]">
                    Sin alertas ni mantenciones vencidas.
                  </div>
                ) : (
                  equipmentForPdf.map(({ eq, sem }) => (
                    <div key={eq.id} className="flex justify-between border-b border-slate-100 py-1">
                      <span>{eq.nombre}</span>
                      <span className="font-bold">{sem.label}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Resumen Rondas, OT y Cotizaciones */}
          <div className="print-break-avoid grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="font-bold text-slate-800">Rondas en Terreno</div>
              <div className="mt-1 text-slate-600">
                Última ronda: {state.rounds[0] ? `${formatDateCl(state.rounds[0].fecha)} (${state.rounds[0].estadoGeneral})` : "Sin registros"}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="font-bold text-slate-800">Órdenes de Trabajo</div>
              <div className="mt-1 text-slate-600 tabular-nums">
                Abiertas: {state.workOrders.filter((w) => w.estado !== "CERRADA").length} · Cerradas:{" "}
                {state.workOrders.filter((w) => w.estado === "CERRADA").length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="font-bold text-slate-800">Cotizaciones Pendientes</div>
              <div className="mt-1 text-slate-600 tabular-nums">
                {state.quotes.filter((q) => q.estado === "PENDIENTE").length} cotización(es) por aprobar
              </div>
            </div>
          </div>

          {/* Hitos Editables */}
          <div className="print-break-avoid text-xs">
            <label className="font-bold text-slate-900">Hitos y Acuerdos para el Comité</label>
            <textarea
              rows={4}
              value={state.minvu.hitosEditablesComite}
              onChange={(e) =>
                void updateState((prev) => ({
                  ...prev,
                  minvu: { ...prev.minvu, hitosEditablesComite: e.target.value },
                }))
              }
              placeholder="Escribe hitos relevantes del período para el Comité..."
              className="mt-1 w-full rounded-lg border border-slate-200 p-3 text-xs"
            />
          </div>

          {/* Bloque Firmas */}
          <div className="print-break-avoid grid gap-8 pt-8 sm:grid-cols-2 text-center text-xs">
            <div className="border-t border-slate-400 pt-2">
              <div className="font-bold text-slate-900">
                {state.buildingProfile.responsableCbreNombre || "Administración CBRE"}
              </div>
              <div className="text-slate-500">CBRE Administración</div>
            </div>
            <div className="border-t border-slate-400 pt-2">
              <div className="font-bold text-slate-900">
                {state.buildingProfile.comiteIntegrantes[0]?.nombre || "Presidencia Comité"}
              </div>
              <div className="text-slate-500">Comité de Administración Centro Costanera</div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SEMÁFORO MINVU */}
      {tab === "MINVU" && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {/* Seguro Espacios Comunes */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  Seguro Espacios Comunes / Incendio (Art. 43)
                </span>
                {renderSemaforoDate(state.minvu.seguroEspaciosComunesVence)}
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <input
                  type="date"
                  value={state.minvu.seguroEspaciosComunesVence}
                  onChange={(e) =>
                    void updateState((prev) => ({
                      ...prev,
                      minvu: { ...prev.minvu, seguroEspaciosComunesVence: e.target.value },
                    }))
                  }
                  className="rounded border border-slate-300 px-2 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => void handleRenewInsurance("seguroEspaciosComunesVence")}
                  className="inline-flex items-center justify-center gap-1 rounded bg-[#00A651] px-3 py-1.5 font-bold text-white hover:bg-[#003F2D]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> + Renovar 1 año
                </button>
              </div>
              {policyDocCommon && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 p-2">
                  {policyDocCommon.archivoUrl ? (
                    <DriveFileLink url={policyDocCommon.archivoUrl} className="font-semibold text-[#003F2D] underline">
                      PDF: {policyDocCommon.titulo} ({formatDateCl(policyDocCommon.fechaVencimiento)})
                    </DriveFileLink>
                  ) : (
                    <Link href="/documentos" className="font-semibold text-[#003F2D] underline">
                      Doc: {policyDocCommon.titulo} ({formatDateCl(policyDocCommon.fechaVencimiento)})
                    </Link>
                  )}
                  {policyDocCommon.fechaVencimiento &&
                    policyDocCommon.fechaVencimiento !== state.minvu.seguroEspaciosComunesVence && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateState((prev) => ({
                            ...prev,
                            minvu: {
                              ...prev.minvu,
                              seguroEspaciosComunesVence: policyDocCommon.fechaVencimiento,
                            },
                          }))
                        }
                        className="rounded bg-[#003F2D] px-2 py-1 text-[11px] font-bold text-white"
                      >
                        Usar fecha del PDF
                      </button>
                    )}
                </div>
              )}
            </div>

            {/* Seguro Vida Personal */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">Seguro de Vida del Personal</span>
                {renderSemaforoDate(state.minvu.seguroVidaPersonalVence)}
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <input
                  type="date"
                  value={state.minvu.seguroVidaPersonalVence}
                  onChange={(e) =>
                    void updateState((prev) => ({
                      ...prev,
                      minvu: { ...prev.minvu, seguroVidaPersonalVence: e.target.value },
                    }))
                  }
                  className="rounded border border-slate-300 px-2 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => void handleRenewInsurance("seguroVidaPersonalVence")}
                  className="inline-flex items-center justify-center gap-1 rounded bg-[#00A651] px-3 py-1.5 font-bold text-white hover:bg-[#003F2D]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> + Renovar 1 año
                </button>
              </div>
              {policyDocLife && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 p-2">
                  {policyDocLife.archivoUrl ? (
                    <DriveFileLink url={policyDocLife.archivoUrl} className="font-semibold text-[#003F2D] underline">
                      PDF: {policyDocLife.titulo}
                    </DriveFileLink>
                  ) : (
                    <Link href="/documentos" className="font-semibold text-[#003F2D] underline">
                      Doc: {policyDocLife.titulo}
                    </Link>
                  )}
                  {policyDocLife.fechaVencimiento &&
                    policyDocLife.fechaVencimiento !== state.minvu.seguroVidaPersonalVence && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateState((prev) => ({
                            ...prev,
                            minvu: {
                              ...prev.minvu,
                              seguroVidaPersonalVence: policyDocLife.fechaVencimiento,
                            },
                          }))
                        }
                        className="rounded bg-[#003F2D] px-2 py-1 text-[11px] font-bold text-white"
                      >
                        Usar fecha del PDF
                      </button>
                    )}
                </div>
              )}
            </div>

            {/* Plan de Emergencia y Asamblea */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">Plan de Emergencia (Art. 40)</span>
                <input
                  type="date"
                  value={state.minvu.planEmergenciaFecha}
                  onChange={(e) =>
                    void updateState((prev) => ({
                      ...prev,
                      minvu: { ...prev.minvu, planEmergenciaFecha: e.target.value },
                    }))
                  }
                  className="rounded border border-slate-300 px-2 py-1"
                />
              </div>
              {emergencyDoc && (
                <div className="text-[11px] text-[#003F2D]">
                  PDF vinculado:{" "}
                  {emergencyDoc.archivoUrl ? (
                    <DriveFileLink url={emergencyDoc.archivoUrl} className="underline">
                      {emergencyDoc.titulo}
                    </DriveFileLink>
                  ) : (
                    <Link href="/documentos" className="underline">
                      {emergencyDoc.titulo}
                    </Link>
                  )}
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">Última Asamblea Ordinaria (Art. 15)</span>
                <input
                  type="date"
                  value={state.minvu.ultimaAsambleaFecha}
                  onChange={(e) =>
                    void updateState((prev) => ({
                      ...prev,
                      minvu: { ...prev.minvu, ultimaAsambleaFecha: e.target.value },
                    }))
                  }
                  className="rounded border border-slate-300 px-2 py-1"
                />
              </div>
            </div>

            {/* Controles Estatutarios */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs space-y-2.5">
              <div className="font-bold text-slate-900">Controles Estatutarios Ley N° 21.442</div>
              <label className="flex items-center justify-between">
                <span>Reglamento adaptado Ley 21.442</span>
                <input
                  type="checkbox"
                  checked={state.minvu.reglamentoAdaptadoLey21442}
                  onChange={(e) =>
                    void updateState((prev) => ({
                      ...prev,
                      minvu: { ...prev.minvu, reglamentoAdaptadoLey21442: e.target.checked },
                    }))
                  }
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Cuenta Corriente Exclusiva (Art. 20 N° 5)</span>
                <input
                  type="checkbox"
                  checked={state.minvu.cuentaCorrienteExclusiva}
                  onChange={(e) =>
                    void updateState((prev) => ({
                      ...prev,
                      minvu: { ...prev.minvu, cuentaCorrienteExclusiva: e.target.checked },
                    }))
                  }
                />
              </label>
              <div className="flex items-center justify-between">
                <span>Fondo Reserva ≥ 5% (Art. 39)</span>
                <span className="font-bold text-[#00A651] tabular-nums">
                  {state.buildingProfile.fondoReservaPorcentaje}% ({formatClp(state.buildingProfile.fondoReservaSaldo)})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Registro Copropietarios Art. 5°</span>
                <span className="font-bold text-[#003F2D] tabular-nums">{art5.percentage}% completo</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: NÓMINA ASAMBLEA */}
      {tab === "ASAMBLEA" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2 text-xs">
              {(["TODOS", "HABILES", "INHABILES"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setAsambleaFilter(f)}
                  className={`rounded-full px-3 py-1 font-bold ${
                    asambleaFilter === f
                      ? "bg-[#003F2D] text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `nomina-asamblea-${today}.csv`,
                  ["Unidad", "Propietario", "RUT", "Factor %", "Saldo", "Estado Asamblea"],
                  filteredAssembly.map((a) => [
                    a.unit.codigo,
                    a.unit.propietarioNombre,
                    a.unit.propietarioRut,
                    a.unit.factorProrrateo,
                    a.unit.saldoPendiente,
                    a.habil ? "HABIL" : "INHABIL",
                  ])
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" /> Exportar Nómina CSV
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Unidad</th>
                  <th className="px-3 py-2">Propietario</th>
                  <th className="px-3 py-2 text-right">Factor %</th>
                  <th className="px-3 py-2 text-right">Saldo</th>
                  <th className="px-3 py-2">Asamblea (Art. 15 y 17)</th>
                </tr>
              </thead>
              <tbody>
                {filteredAssembly.map(({ unit, habil }) => (
                  <tr key={unit.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-bold">{unit.codigo}</td>
                    <td className="px-3 py-2">{unit.propietarioNombre || "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{unit.factorProrrateo}%</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatClp(unit.saldoPendiente)}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          habil ? "bg-emerald-100 text-[#003F2D]" : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {habil ? "Hábil para votar" : "Inhábil (con saldo)"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: ACUERDOS, AVISOS & AUDITORÍA */}
      {tab === "ACUERDOS" && (
        <div className="grid gap-6 lg:grid-cols-3 text-xs">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="font-bold text-slate-900">Acuerdos del Comité</h3>
            <form onSubmit={handleAddAgreement} className="space-y-2">
              <input
                value={agrTitle}
                onChange={(e) => setAgrTitle(e.target.value)}
                placeholder="Título acuerdo"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
              <input
                value={agrDetail}
                onChange={(e) => setAgrDetail(e.target.value)}
                placeholder="Detalle..."
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
              <button type="submit" className="rounded bg-[#003F2D] px-3 py-1.5 font-bold text-white">
                Agregar Acuerdo
              </button>
            </form>
            <div className="space-y-2">
              {state.agreements.map((a) => (
                <div key={a.id} className="rounded border border-slate-100 bg-slate-50 p-2.5">
                  <div className="font-bold">{a.titulo}</div>
                  <div className="text-slate-500">{a.detalle} · {formatDateCl(a.fecha)}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="font-bold text-slate-900">Tablón de Avisos</h3>
            <form onSubmit={handleAddNotice} className="space-y-2">
              <input
                value={notTitle}
                onChange={(e) => setNotTitle(e.target.value)}
                placeholder="Título aviso"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
              <input
                value={notBody}
                onChange={(e) => setNotBody(e.target.value)}
                placeholder="Contenido..."
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
              <button type="submit" className="rounded bg-[#00A651] px-3 py-1.5 font-bold text-white">
                Publicar Aviso
              </button>
            </form>
            <div className="space-y-2">
              {state.notices.map((n) => (
                <div key={n.id} className="rounded border border-slate-100 bg-slate-50 p-2.5">
                  <div className="font-bold">{n.titulo}</div>
                  <div className="text-slate-600">{n.contenido}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <h3 className="font-bold text-slate-900">Bitácora de Auditoría</h3>
            <div className="max-h-80 space-y-1.5 overflow-y-auto">
              {state.auditLog.slice(0, 30).map((a) => (
                <div key={a.id} className="border-b border-slate-100 pb-1.5">
                  <div className="font-semibold text-[#003F2D]">
                    {a.modulo} · {a.accion}
                  </div>
                  <div className="text-slate-500">{a.detalle}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: HISTÓRICO */}
      {tab === "HISTORICO" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            Cierres Mensuales Históricos (SQLite)
          </h2>
          <table className="mt-3 w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                <th className="px-3 py-2">Período</th>
                <th className="px-3 py-2 text-right">Emitido</th>
                <th className="px-3 py-2 text-right">Recaudado</th>
                <th className="px-3 py-2 text-right">% Rec.</th>
                <th className="px-3 py-2 text-right">Morosidad</th>
                <th className="px-3 py-2 text-right">Egresos</th>
                <th className="px-3 py-2 text-right">Fondo Reserva</th>
                <th className="px-3 py-2 text-center">Causal Corte</th>
              </tr>
            </thead>
            <tbody>
              {state.monthlyClosures.map((c) => (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-bold text-[#003F2D]">{periodLabel(c.periodo)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatClp(c.totalEmitido)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatClp(c.totalRecaudado)}</td>
                  <td className="px-3 py-2 text-right font-bold tabular-nums">{c.porcentajeRecaudacion}%</td>
                  <td className="px-3 py-2 text-right text-rose-700 tabular-nums">{formatClp(c.morosidadTotal)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatClp(c.totalEgresos)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatClp(c.fondoReservaSaldo)}</td>
                  <td className="px-3 py-2 text-center tabular-nums">{c.unidadesCausalCorte}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
