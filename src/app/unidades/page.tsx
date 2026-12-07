"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  Download,
  Mail,
  MessageCircle,
  Plus,
  Search,
  ShieldAlert,
  X,
  Zap,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { PaymentAgreement, UnitRecord, UnitStatus } from "@/types/domain";
import {
  downloadCsv,
  formatClp,
  formatDateCl,
  makeId,
  normalizeText,
  todayIso,
} from "@/lib/format";
import {
  computeUnitPaymentCrossCheck,
  getUnitStatus,
  PaymentCrossStatus,
} from "@/lib/legal";

const CROSS_LABELS: Record<PaymentCrossStatus, { label: string; cls: string }> = {
  PAGADO_KASTOR: {
    label: "Pagado en Kastor",
    cls: "bg-emerald-100 text-[#003F2D]",
  },
  PAGADO_BICE_FALTA_KASTOR: {
    label: "Pagado en BICE (Falta Kastor)",
    cls: "bg-sky-100 text-sky-800",
  },
  PAGO_PARCIAL: {
    label: "Pago Parcial",
    cls: "bg-amber-100 text-amber-800",
  },
  IMPAGO_CONFIRMADO: {
    label: "Impago Confirmado",
    cls: "bg-rose-100 text-rose-700",
  },
};

const STATUS_BADGE: Record<UnitStatus, string> = {
  AL_DIA: "bg-emerald-100 text-[#003F2D]",
  PARCIAL: "bg-sky-100 text-sky-800",
  PENDIENTE: "bg-slate-100 text-slate-700",
  MORA_1M: "bg-amber-100 text-amber-800",
  MORA_2M: "bg-orange-100 text-orange-800",
  CORTE: "bg-rose-100 text-rose-700",
};

export default function UnidadesPage() {
  const { state, updateState } = useAppState();
  const [view, setView] = useState<"TABLA" | "MAPA">("TABLA");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("TODOS");
  const [crossFilter, setCrossFilter] = useState<"TODOS" | PaymentCrossStatus>("TODOS");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNewConv, setShowNewConv] = useState(false);
  const [convCuotas, setConvCuotas] = useState(3);
  const [convNota, setConvNota] = useState("");

  const cross = useMemo(
    () => computeUnitPaymentCrossCheck(state.units, state.bankMovements),
    [state.units, state.bankMovements]
  );

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return state.units.filter((u) => {
      const st = getUnitStatus(u);
      if (statusFilter !== "TODOS" && st !== statusFilter) return false;
      const cs = cross.byUnitId.get(u.id)?.crossStatus;
      if (crossFilter !== "TODOS" && cs !== crossFilter) return false;
      if (!q) return true;
      return normalizeText(
        `${u.codigo} ${u.torre} ${u.propietarioNombre} ${u.propietarioRut} ${u.arrendatarioNombre}`
      ).includes(q);
    });
  }, [state.units, query, statusFilter, crossFilter, cross.byUnitId]);

  const towers = useMemo(() => {
    const map = new Map<string, Map<string, UnitRecord[]>>();
    for (const u of filtered) {
      const torre = u.torre || "General";
      const piso = u.piso || "1";
      if (!map.has(torre)) map.set(torre, new Map());
      const floorMap = map.get(torre)!;
      if (!floorMap.has(piso)) floorMap.set(piso, []);
      floorMap.get(piso)!.push(u);
    }
    return [...map.entries()];
  }, [filtered]);

  const selectedUnit = useMemo(
    () => state.units.find((u) => u.id === selectedId) || null,
    [state.units, selectedId]
  );

  const selectedPayments = useMemo(() => {
    if (!selectedUnit) return [];
    return state.payments
      .filter((p) => p.unitId === selectedUnit.id)
      .sort((a, b) => b.fechaPago.localeCompare(a.fechaPago));
  }, [state.payments, selectedUnit]);

  const updateUnit = async (unitId: string, patch: Partial<UnitRecord>) => {
    await updateState((prev) => ({
      ...prev,
      units: prev.units.map((u) => (u.id === unitId ? { ...u, ...patch } : u)),
    }));
  };

  const handleCreateAgreement = async (u: UnitRecord) => {
    const total = u.saldoPendiente > 0 ? u.saldoPendiente : u.saldoAnterior;
    if (total <= 0) return;
    const conv: PaymentAgreement = {
      id: makeId("conv"),
      fechaInicio: todayIso(),
      montoTotal: total,
      cuotaMensual: Math.round(total / Math.max(1, convCuotas)),
      cuotasTotales: Math.max(1, convCuotas),
      cuotasPagadas: 0,
      estado: "VIGENTE",
      nota: convNota.trim() || "Convenio local",
    };
    await updateUnit(u.id, { convenio: conv });
    setShowNewConv(false);
    setConvNota("");
  };

  const handleAdvanceCuota = async (u: UnitRecord) => {
    if (!u.convenio) return;
    const nextPaid = u.convenio.cuotasPagadas + 1;
    const completed = nextPaid >= u.convenio.cuotasTotales;
    await updateUnit(u.id, {
      convenio: {
        ...u.convenio,
        cuotasPagadas: nextPaid,
        estado: completed ? "COMPLETADO" : "VIGENTE",
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Control de Pagos & Mapa 360°</h1>
          <p className="text-sm text-slate-500">
            Estado financiero por unidad, ficha lateral 360°, convenios y protección electrodependiente Ley N° 21.304.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setView("TABLA")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
              view === "TABLA"
                ? "bg-[#003F2D] text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            Vista Tabla
          </button>
          <button
            type="button"
            onClick={() => setView("MAPA")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
              view === "MAPA"
                ? "bg-[#003F2D] text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            Mapa 360° Torre/Piso
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `unidades-costanera-${todayIso()}.csv`,
                [
                  "Unidad",
                  "Torre",
                  "Piso",
                  "Titular",
                  "RUT",
                  "Cobro Mes",
                  "Pagado Kastor",
                  "En BICE Sin Imputar",
                  "Saldo Pendiente",
                  "Cruce Kastor vs BICE",
                  "Estado Legal",
                ],
                filtered.map((u) => {
                  const cr = cross.byUnitId.get(u.id);
                  return [
                    u.codigo,
                    u.torre,
                    u.piso,
                    u.propietarioNombre,
                    u.propietarioRut,
                    u.totalCobradoMes,
                    u.pagadoMes,
                    cr?.biceEnTransito || 0,
                    u.saldoPendiente,
                    cr ? CROSS_LABELS[cr.crossStatus].label : "",
                    getUnitStatus(u),
                  ];
                })
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Semáforo Emitido vs Pagado (Kastor <-> Banco BICE) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() =>
            setCrossFilter((p) => (p === "PAGADO_KASTOR" ? "TODOS" : "PAGADO_KASTOR"))
          }
          className={`rounded-xl border p-3.5 text-left transition ${
            crossFilter === "PAGADO_KASTOR"
              ? "border-[#00A651] bg-emerald-50 ring-2 ring-[#00A651]"
              : "border-slate-200 bg-white hover:border-emerald-300"
          }`}
        >
          <div className="text-[11px] font-bold text-[#003F2D]">🟢 Pagado en Kastor</div>
          <div className="mt-1 text-2xl font-extrabold text-[#003F2D] tabular-nums">
            {cross.pagadoKastorCount}
          </div>
          <div className="text-[11px] text-slate-500">Unidades al día</div>
        </button>

        <button
          type="button"
          onClick={() =>
            setCrossFilter((p) =>
              p === "PAGADO_BICE_FALTA_KASTOR" ? "TODOS" : "PAGADO_BICE_FALTA_KASTOR"
            )
          }
          className={`rounded-xl border p-3.5 text-left transition ${
            crossFilter === "PAGADO_BICE_FALTA_KASTOR"
              ? "border-sky-500 bg-sky-50 ring-2 ring-sky-500"
              : "border-slate-200 bg-white hover:border-sky-300"
          }`}
        >
          <div className="text-[11px] font-bold text-sky-800">
            🔵 En Banco BICE (Falta Kastor)
          </div>
          <div className="mt-1 text-2xl font-extrabold text-sky-800 tabular-nums">
            {cross.enTransitoCount}
          </div>
          <div className="text-[11px] text-sky-700 tabular-nums">
            Por digitar: {formatClp(cross.enTransitoBiceTotal)}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setCrossFilter((p) => (p === "PAGO_PARCIAL" ? "TODOS" : "PAGO_PARCIAL"))
          }
          className={`rounded-xl border p-3.5 text-left transition ${
            crossFilter === "PAGO_PARCIAL"
              ? "border-amber-500 bg-amber-50 ring-2 ring-amber-500"
              : "border-slate-200 bg-white hover:border-amber-300"
          }`}
        >
          <div className="text-[11px] font-bold text-amber-800">🟡 Pago Parcial</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums">
            {cross.parcialCount}
          </div>
          <div className="text-[11px] text-slate-500">Abono menor al total emitido</div>
        </button>

        <button
          type="button"
          onClick={() =>
            setCrossFilter((p) =>
              p === "IMPAGO_CONFIRMADO" ? "TODOS" : "IMPAGO_CONFIRMADO"
            )
          }
          className={`rounded-xl border p-3.5 text-left transition ${
            crossFilter === "IMPAGO_CONFIRMADO"
              ? "border-rose-500 bg-rose-50 ring-2 ring-rose-500"
              : "border-slate-200 bg-white hover:border-rose-300"
          }`}
        >
          <div className="text-[11px] font-bold text-rose-700">🔴 Impago Confirmado</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-700 tabular-nums">
            {cross.impagoCount}
          </div>
          <div className="text-[11px] text-slate-500">Sin pago en Kastor ni BICE</div>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por unidad, torre, propietario, RUT..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
        >
          <option value="TODOS">Todos los estados ({state.units.length})</option>
          <option value="AL_DIA">Al día</option>
          <option value="PARCIAL">Pago parcial</option>
          <option value="PENDIENTE">Pendiente</option>
          <option value="MORA_1M">Mora 1 mes</option>
          <option value="MORA_2M">Mora 2 meses</option>
          <option value="CORTE">Causal de corte Art. 20</option>
        </select>
        {crossFilter !== "TODOS" && (
          <button
            type="button"
            onClick={() => setCrossFilter("TODOS")}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Mostrar todas
          </button>
        )}
      </div>

      {/* Table View */}
      {view === "TABLA" ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Unidad</th>
                <th className="px-3 py-2.5">Torre / Piso</th>
                <th className="px-3 py-2.5">Titular / Ocupante</th>
                <th className="px-3 py-2.5 text-right">Cobro Mes</th>
                <th className="px-3 py-2.5 text-right">Pagado Kastor</th>
                <th className="px-3 py-2.5 text-right">En BICE (Sin imputar)</th>
                <th className="px-3 py-2.5 text-right">Saldo Pendiente</th>
                <th className="px-3 py-2.5">Cruce / Estado</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Sin unidades cargadas. Importa tu planilla Kastor o carga los datos demo.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const st = getUnitStatus(u);
                  const cr = cross.byUnitId.get(u.id);
                  const crMeta = cr ? CROSS_LABELS[cr.crossStatus] : null;
                  return (
                    <tr
                      key={u.id}
                      onClick={() => setSelectedId(u.id)}
                      className="cursor-pointer border-t border-slate-100 hover:bg-emerald-50/40"
                    >
                      <td className="px-3 py-2.5 font-bold text-[#003F2D]">
                        <div className="flex items-center gap-1.5">
                          {u.codigo}
                          {u.electrodependienteLey21304 && (
                            <span title="Protegido Ley 21.304">
                              <Zap className="h-3.5 w-3.5 text-amber-500" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-500">
                        {u.torre} · Piso {u.piso}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">
                          {u.propietarioNombre || "Sin titular"}
                        </div>
                        {u.arrendatarioNombre && (
                          <div className="text-[11px] text-slate-400">
                            Ocup.: {u.arrendatarioNombre}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatClp(u.totalCobradoMes)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[#00A651] tabular-nums">
                        {formatClp(u.pagadoMes)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-sky-700 tabular-nums">
                        {cr && cr.biceEnTransito > 0 ? formatClp(cr.biceEnTransito) : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                        {formatClp(u.saldoPendiente)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {crMeta && (
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${crMeta.cls}`}>
                              {crMeta.label}
                            </span>
                          )}
                          {st !== "AL_DIA" && (
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[st]}`}>
                              {st}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* Mapa 360° */
        <div className="space-y-6">
          {towers.map(([torre, floorMap]) => (
            <div key={torre} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Building2 className="h-5 w-5 text-[#00A651]" />
                <h2 className="text-base font-bold text-slate-900">{torre}</h2>
              </div>
              <div className="mt-4 space-y-3">
                {[...floorMap.entries()]
                  .sort((a, b) => Number(b[0]) - Number(a[0]))
                  .map(([piso, pisoUnits]) => (
                    <div key={piso} className="flex flex-wrap items-center gap-2">
                      <span className="w-16 shrink-0 text-xs font-bold text-slate-500">
                        Piso {piso}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {pisoUnits.map((u) => {
                          const st = getUnitStatus(u);
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => setSelectedId(u.id)}
                              className={`rounded-lg border px-3 py-2 text-left text-xs transition hover:shadow-sm ${
                                st === "AL_DIA"
                                  ? "border-emerald-200 bg-emerald-50 text-[#003F2D]"
                                  : st === "CORTE"
                                  ? "border-rose-300 bg-rose-50 text-rose-800"
                                  : "border-amber-200 bg-amber-50 text-amber-900"
                              }`}
                            >
                              <div className="font-bold">{u.codigo}</div>
                              <div className="text-[10px] tabular-nums">
                                Saldo {formatClp(u.saldoPendiente)}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ficha 360° Lateral Drawer */}
      {selectedUnit && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setSelectedId(null)}>
          <div
            className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs font-bold uppercase text-[#00A651]">Ficha 360° Unidad</div>
                <h2 className="text-xl font-bold text-slate-900">{selectedUnit.codigo}</h2>
                <p className="text-xs text-slate-500">
                  {selectedUnit.torre} · Piso {selectedUnit.piso} · Factor{" "}
                  {selectedUnit.factorProrrateo}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <div className="text-slate-500">GGCC Mes</div>
                <div className="font-bold tabular-nums">{formatClp(selectedUnit.ggccMes)}</div>
              </div>
              <div className="rounded-lg bg-emerald-50 p-2.5">
                <div className="text-slate-600">Pagado</div>
                <div className="font-bold text-[#003F2D] tabular-nums">
                  {formatClp(selectedUnit.pagadoMes)}
                </div>
              </div>
              <div className="rounded-lg bg-rose-50 p-2.5">
                <div className="text-slate-600">Saldo</div>
                <div className="font-bold text-rose-700 tabular-nums">
                  {formatClp(selectedUnit.saldoPendiente)}
                </div>
              </div>
            </div>

            {/* Protecciones Legales */}
            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 p-3 text-xs">
              <label className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <Zap className="h-4 w-4 text-amber-500" />
                  Electrodependiente (Ley N° 21.304 — bloquea corte)
                </span>
                <input
                  type="checkbox"
                  checked={selectedUnit.electrodependienteLey21304}
                  onChange={(e) =>
                    void updateUnit(selectedUnit.id, {
                      electrodependienteLey21304: e.target.checked,
                    })
                  }
                />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-700">
                  Propietario Mayoritario / Inmobiliaria
                </span>
                <input
                  type="checkbox"
                  checked={selectedUnit.esPropietarioMayoritario}
                  onChange={(e) =>
                    void updateUnit(selectedUnit.id, {
                      esPropietarioMayoritario: e.target.checked,
                    })
                  }
                />
              </label>
            </div>

            {/* Contactos & Borradores Manuales */}
            <div className="mt-4 rounded-xl border border-slate-200 p-3 text-xs">
              <div className="font-bold text-slate-900">Contactos & Cobranza Manual</div>
              <div className="mt-1 text-slate-600">
                Propietario: <strong>{selectedUnit.propietarioNombre || "—"}</strong> (
                {selectedUnit.propietarioRut || "Sin RUT"})
              </div>
              <div className="text-slate-500">
                {selectedUnit.propietarioEmail || "Sin email"} ·{" "}
                {selectedUnit.propietarioTelefono || "Sin teléfono"}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {selectedUnit.propietarioEmail && (
                  <a
                    href={`mailto:${selectedUnit.propietarioEmail}?subject=${encodeURIComponent(
                      `Estado de Cuenta GGCC - ${selectedUnit.codigo} (Centro Costanera)`
                    )}&body=${encodeURIComponent(
                      `Estimado/a ${selectedUnit.propietarioNombre},\n\nInformamos saldo pendiente de ${formatClp(
                        selectedUnit.saldoPendiente
                      )} correspondiente a ${selectedUnit.codigo} en Edificio Centro Costanera.\n\nAtte.\nAdministración CBRE`
                    )}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Borrador Correo
                  </a>
                )}
                {selectedUnit.propietarioTelefono && (
                  <a
                    href={`https://wa.me/${selectedUnit.propietarioTelefono.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
                      `Hola ${selectedUnit.propietarioNombre}, desde Administración CBRE Edificio Centro Costanera le recordamos el saldo de ${formatClp(
                        selectedUnit.saldoPendiente
                      )} para ${selectedUnit.codigo}.`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-semibold text-[#003F2D] hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Borrador WhatsApp
                  </a>
                )}
              </div>
            </div>

            {/* Convenio de Pago */}
            <div className="mt-4 rounded-xl border border-slate-200 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">Convenio de Pago</span>
                {!selectedUnit.convenio && (
                  <button
                    type="button"
                    onClick={() => setShowNewConv((p) => !p)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#00A651]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Crear Convenio
                  </button>
                )}
              </div>

              {selectedUnit.convenio ? (
                <div className="mt-2 space-y-2 rounded-lg bg-emerald-50 p-2.5">
                  <div className="flex justify-between font-bold text-[#003F2D]">
                    <span>Estado: {selectedUnit.convenio.estado}</span>
                    <span className="tabular-nums">
                      {selectedUnit.convenio.cuotasPagadas} / {selectedUnit.convenio.cuotasTotales} cuotas
                    </span>
                  </div>
                  <div className="text-slate-600 tabular-nums">
                    Total {formatClp(selectedUnit.convenio.montoTotal)} · Cuota{" "}
                    {formatClp(selectedUnit.convenio.cuotaMensual)}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAdvanceCuota(selectedUnit)}
                      className="rounded bg-[#00A651] px-2.5 py-1 font-bold text-white"
                    >
                      +1 Cuota
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateUnit(selectedUnit.id, { convenio: null })}
                      className="rounded border border-rose-200 bg-white px-2.5 py-1 font-semibold text-rose-600"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ) : showNewConv ? (
                <div className="mt-2 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={convCuotas}
                      onChange={(e) => setConvCuotas(Number(e.target.value) || 3)}
                      className="w-20 rounded border border-slate-300 px-2 py-1"
                    />
                    <input
                      value={convNota}
                      onChange={(e) => setConvNota(e.target.value)}
                      placeholder="Nota del convenio..."
                      className="flex-1 rounded border border-slate-300 px-2 py-1"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCreateAgreement(selectedUnit)}
                    className="rounded bg-[#003F2D] px-3 py-1 font-bold text-white"
                  >
                    Guardar Convenio
                  </button>
                </div>
              ) : (
                <div className="mt-1 text-slate-400">Sin convenio vigente.</div>
              )}
            </div>

            {/* Historial Pagos */}
            <div className="mt-4">
              <div className="text-xs font-bold text-slate-900">
                Historial de Pagos ({selectedPayments.length})
              </div>
              <div className="mt-2 space-y-1.5">
                {selectedPayments.length === 0 ? (
                  <div className="text-xs text-slate-400">Sin pagos registrados en el período.</div>
                ) : (
                  selectedPayments.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-800">
                          {formatDateCl(p.fechaPago)} · Folio {p.folio || "—"}
                        </div>
                        <div className="text-[11px] text-slate-500">{p.formaPago}</div>
                      </div>
                      <div className="font-bold text-[#003F2D] tabular-nums">
                        {formatClp(p.totalPagado)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Notas */}
            <div className="mt-4">
              <label className="text-xs font-bold text-slate-900">Notas de Unidad</label>
              <textarea
                rows={3}
                value={selectedUnit.notas}
                onChange={(e) => void updateUnit(selectedUnit.id, { notas: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-xs"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
