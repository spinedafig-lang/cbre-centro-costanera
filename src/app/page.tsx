"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Landmark,
  Plus,
  Save,
  ShieldAlert,
  TrendingUp,
  Wrench,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import {
  daysBetween,
  formatClp,
  formatDateCl,
  makeId,
  periodLabel,
  prevPeriod,
  todayIso,
} from "@/lib/format";
import { computeDashboardMetrics, getEquipmentSemaphore } from "@/lib/legal";
import { BuildingNote, MonthlyClosure } from "@/types/domain";

export default function DashboardPage() {
  const { state, updateState } = useAppState();
  const [noteCategory, setNoteCategory] = useState<BuildingNote["categoria"]>("GENERAL");
  const [noteContent, setNoteContent] = useState("");
  const [closureSavedMsg, setClosureSavedMsg] = useState<string | null>(null);

  const metrics = useMemo(() => computeDashboardMetrics(state), [state]);
  const today = todayIso();
  const prevP = prevPeriod(state.activePeriod);
  const prevClosure = state.monthlyClosures.find((c) => c.periodo === prevP);

  // Avance del mes: curva diaria acumulada (aislando movimientos de meses previos)
  const dailyChart = useMemo(() => {
    const currentPayments = state.payments.filter((p) => p.periodo === state.activePeriod);
    const prevPayments = state.payments.filter((p) => p.periodo === prevP);

    const curDays = Array(31).fill(0);
    for (const p of currentPayments) {
      const d = Number(p.fechaPago.slice(8, 10));
      if (d >= 1 && d <= 31) curDays[d - 1] += p.totalPagado;
    }

    // Fallback to bank abonos of activePeriod if payments array has fewer entries
    if (currentPayments.length === 0) {
      for (const m of state.bankMovements) {
        if (!m.splitParentId && m.abono > 0 && m.periodo === state.activePeriod) {
          const d = Number(m.fecha.slice(8, 10));
          if (d >= 1 && d <= 31) curDays[d - 1] += m.abono;
        }
      }
    }

    const prevDays = Array(31).fill(0);
    for (const p of prevPayments) {
      const d = Number(p.fechaPago.slice(8, 10));
      if (d >= 1 && d <= 31) prevDays[d - 1] += p.totalPagado;
    }

    const curCum: number[] = [];
    const prevCum: number[] = [];
    let accC = 0;
    let accP = 0;
    for (let i = 0; i < 31; i++) {
      accC += curDays[i];
      accP += prevDays[i];
      curCum.push(accC);
      prevCum.push(accP);
    }

    const weekly = [0, 0, 0, 0, 0];
    for (let i = 0; i < 31; i++) {
      const w = Math.min(4, Math.floor(i / 7));
      weekly[w] += curDays[i];
    }

    const maxVal = Math.max(1, ...curCum, ...prevCum, metrics.totalEmitido);
    return { curCum, prevCum, weekly, maxVal };
  }, [state.payments, state.bankMovements, state.activePeriod, prevP, metrics.totalEmitido]);

  // Qué Hacer Hoy (lista priorizada)
  const actionItems = useMemo(() => {
    const items: {
      id: string;
      severity: "CRITICO" | "ALTO" | "MEDIO";
      title: string;
      detail: string;
      href: string;
    }[] = [];

    const digitarCount = state.bankMovements.filter(
      (m) => !m.splitParentId && m.status === "DIGITAR_PLATAFORMA" && !m.exportedToMassFile
    ).length;
    if (digitarCount > 0) {
      items.push({
        id: "act_dig",
        severity: "ALTO",
        title: `${digitarCount} abono(s) listos para digitar en ${state.buildingProfile.plataformaFinanciera}`,
        detail: "Exporta la planilla masiva de 7 columnas desde Conciliación 1-Clic.",
        href: "/conciliacion",
      });
    }

    const aprobarCount = state.bankMovements.filter(
      (m) => !m.splitParentId && m.status === "APROBAR_DICCIONARIO"
    ).length;
    if (aprobarCount > 0) {
      items.push({
        id: "act_apr",
        severity: "ALTO",
        title: `${aprobarCount} pagador(es) para aprobar en 1-Clic`,
        detail: "Coincidencia detectada por Diccionario Maestro o glosa.",
        href: "/conciliacion",
      });
    }

    const huerfanoCount = state.bankMovements.filter(
      (m) => !m.splitParentId && m.status === "HUERFANO"
    ).length;
    if (huerfanoCount > 0) {
      items.push({
        id: "act_hue",
        severity: "MEDIO",
        title: `${huerfanoCount} abono(s) huérfano(s) por identificar`,
        detail: "Revisa pistas automáticas de monto ±$50 o divide multipropiedad.",
        href: "/conciliacion",
      });
    }

    if (metrics.corteCount > 0) {
      items.push({
        id: "act_corte",
        severity: "CRITICO",
        title: `${metrics.corteCount} unidad(es) en causal de corte Art. 20 Ley 21.442`,
        detail: "Deuda vencida ≥ 3× GGCC mensual (excluye Ley 21.304 y convenios).",
        href: "/morosidad",
      });
    }

    const expiredEq = state.equipment.filter(
      (e) => getEquipmentSemaphore(e, today).status === "VENCIDA"
    );
    if (expiredEq.length > 0) {
      items.push({
        id: "act_eq",
        severity: "CRITICO",
        title: `${expiredEq.length} equipo(s) con mantención vencida o fuera de servicio`,
        detail: expiredEq.map((e) => e.nombre).slice(0, 2).join(", "),
        href: "/equipos",
      });
    }

    const openTickets = state.tickets.filter((t) => t.estado !== "RESUELTO");
    if (openTickets.length > 0) {
      items.push({
        id: "act_tck",
        severity: "MEDIO",
        title: `${openTickets.length} ticket(s) / incidencia(s) abiertas`,
        detail: openTickets[0]?.titulo || "",
        href: "/operaciones",
      });
    }

    const urgentRounds = state.rounds.filter((r) =>
      r.items.some((it) => it.status === "URGENTE")
    );
    if (urgentRounds.length > 0) {
      items.push({
        id: "act_rnd",
        severity: "CRITICO",
        title: `${urgentRounds.length} ronda(s) con hallazgos urgentes`,
        detail: "Revisar hallazgos en terreno y generar orden de trabajo.",
        href: "/rondas",
      });
    }

    const expiringPolicies: string[] = [];
    if (
      state.minvu.seguroEspaciosComunesVence &&
      daysBetween(today, state.minvu.seguroEspaciosComunesVence) <= 45
    ) {
      expiringPolicies.push("Seguro Espacios Comunes (Art. 43)");
    }
    if (
      state.minvu.seguroVidaPersonalVence &&
      daysBetween(today, state.minvu.seguroVidaPersonalVence) <= 45
    ) {
      expiringPolicies.push("Seguro Vida Personal");
    }
    const expDocs = state.documents.filter(
      (d) => d.fechaVencimiento && daysBetween(today, d.fechaVencimiento) <= 45
    );
    if (expiringPolicies.length > 0 || expDocs.length > 0) {
      items.push({
        id: "act_pol",
        severity: "ALTO",
        title: `Pólizas / certificaciones por vencer (≤ 45 días)`,
        detail: [...expiringPolicies, ...expDocs.map((d) => d.titulo)].slice(0, 2).join(" · "),
        href: "/comite",
      });
    }

    return items;
  }, [state, metrics, today]);

  // Pulso operativo
  const eqStats = useMemo(() => {
    let ok = 0;
    let warn = 0;
    let bad = 0;
    let prog = 0;
    for (const eq of state.equipment) {
      const s = getEquipmentSemaphore(eq, today).status;
      if (s === "OPERATIVO") ok++;
      else if (s === "POR_VENCER") warn++;
      else if (s === "VENCIDA") bad++;
      else prog++;
    }
    return { ok, warn, bad, prog };
  }, [state.equipment, today]);

  // Calendario Operativo del Mes
  const calendarEvents = useMemo(() => {
    const evs: { date: string; label: string; type: "FIN" | "MNT" | "DOC" }[] = [
      {
        date: `${state.activePeriod}-${String(state.buildingProfile.diaVencimientoGgcc).padStart(2, "0")}`,
        label: `Vencimiento GGCC (día ${state.buildingProfile.diaVencimientoGgcc})`,
        type: "FIN",
      },
    ];
    for (const eq of state.equipment) {
      if (eq.proximaMantencionFecha?.startsWith(state.activePeriod)) {
        evs.push({
          date: eq.proximaMantencionFecha,
          label: `Mantención: ${eq.nombre}`,
          type: "MNT",
        });
      }
    }
    for (const doc of state.documents) {
      if (doc.fechaVencimiento?.startsWith(state.activePeriod)) {
        evs.push({
          date: doc.fechaVencimiento,
          label: `Vence: ${doc.titulo}`,
          type: "DOC",
        });
      }
    }
    if (state.minvu.seguroEspaciosComunesVence?.startsWith(state.activePeriod)) {
      evs.push({
        date: state.minvu.seguroEspaciosComunesVence,
        label: "Vence Seguro Espacios Comunes (Art. 43)",
        type: "DOC",
      });
    }
    return evs.sort((a, b) => a.date.localeCompare(b.date));
  }, [state, today]);

  const handleSaveMonthlyClosure = async () => {
    const closure: MonthlyClosure = {
      id: makeId("cls"),
      periodo: state.activePeriod,
      fechaCierre: today,
      totalEmitido: metrics.totalEmitido,
      totalRecaudado: metrics.totalRecaudado,
      porcentajeRecaudacion: Number(metrics.pctRecaudacion.toFixed(2)),
      saldoCajaBanco: metrics.latestBankBalance,
      morosidadTotal: metrics.morosidadTotal,
      morosidadCopropietarios: metrics.morosidadCopropietarios,
      morosidadInmobiliaria: metrics.morosidadInmobiliaria,
      unidadesAlDia: metrics.alDiaCount,
      unidadesMorosas: metrics.morosasCount,
      unidadesCausalCorte: metrics.corteCount,
      totalEgresos: metrics.egresosPeriodo,
      fondoReservaSaldo: state.buildingProfile.fondoReservaSaldo,
      abonosPendientesConciliar: metrics.pendientesCartola,
      notasCierre: `Cierre guardado localmente el ${formatDateCl(today)}`,
    };
    await updateState((prev) => ({
      ...prev,
      monthlyClosures: [
        closure,
        ...prev.monthlyClosures.filter((c) => c.periodo !== state.activePeriod),
      ],
      auditLog: [
        {
          id: makeId("aud"),
          timestamp: new Date().toISOString(),
          modulo: "Dashboard",
          accion: "Cierre Mensual",
          detalle: `Foto histórica guardada para ${state.activePeriod} (${closure.porcentajeRecaudacion}% recaudación).`,
        },
        ...prev.auditLog,
      ],
    }));
    setClosureSavedMsg(`Cierre ${periodLabel(state.activePeriod)} guardado en SQLite.`);
    setTimeout(() => setClosureSavedMsg(null), 4000);
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    const newNote: BuildingNote = {
      id: makeId("note"),
      fecha: today,
      categoria: noteCategory,
      autor: state.buildingProfile.responsableCbreNombre || "CBRE",
      contenido: noteContent.trim(),
    };
    setNoteContent("");
    await updateState((prev) => ({
      ...prev,
      notes: [newNote, ...prev.notes],
    }));
  };

  const toPolylinePoints = (arr: number[]) =>
    arr
      .map((val, idx) => {
        const x = (idx / 30) * 600;
        const y = 140 - (val / dailyChart.maxVal) * 125;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#012A2D] to-[#003F2D] p-5 text-white shadow-sm">
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest text-[#17E88F]">
            CBRE · Gestión Integral Local
          </div>
          <h1 className="mt-0.5 text-2xl font-bold">{state.buildingProfile.nombre}</h1>
          <p className="text-xs text-emerald-100/80">
            {state.buildingProfile.direccion}, {state.buildingProfile.comuna} · RUT{" "}
            {state.buildingProfile.rutComunidad} · {state.buildingProfile.banco} Cta.{" "}
            {state.buildingProfile.cuentaCorriente} · Vence día{" "}
            {state.buildingProfile.diaVencimientoGgcc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/importar"
            className="rounded-lg bg-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/25"
          >
            Subir Cartola / Kastor
          </Link>
          <button
            type="button"
            onClick={() => void handleSaveMonthlyClosure()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-3.5 py-2 text-xs font-bold text-white shadow hover:bg-[#17E88F] hover:text-[#012A2D]"
          >
            <Save className="h-4 w-4" />
            Guardar Cierre del Mes
          </button>
        </div>
      </div>

      {closureSavedMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-[#003F2D]">
          {closureSavedMsg}
        </div>
      )}

      {/* KPI Cards (Enfoque Concepción: Recaudación Kastor <-> BICE + Operación) */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Emitido Kastor ({periodLabel(state.activePeriod)})</div>
          <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
            {formatClp(metrics.totalEmitido)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {state.units.length} unidades catastradas
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Pagado en Kastor</div>
          <div className="mt-1 text-xl font-bold text-[#003F2D] tabular-nums">
            {formatClp(metrics.totalRecaudado)}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#00A651] tabular-nums">
            <TrendingUp className="h-3.5 w-3.5" />
            {metrics.pctRecaudacion.toFixed(1)}% del emitido
            {prevClosure ? ` (Ant: ${prevClosure.porcentajeRecaudacion.toFixed(1)}%)` : ""}
          </div>
        </div>

        <Link
          href="/unidades"
          className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 shadow-xs transition hover:border-sky-400"
        >
          <div className="text-xs font-bold text-sky-900">En Tránsito Banco BICE</div>
          <div className="mt-1 text-xl font-bold text-sky-800 tabular-nums">
            {formatClp(metrics.enTransitoBiceTotal)}
          </div>
          <div className="mt-1 text-[11px] font-medium text-sky-700 tabular-nums">
            {metrics.enTransitoCount} unid. pagaron en BICE (falta Kastor)
          </div>
        </Link>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Al Día vs Impagos Confirmados</div>
          <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
            <span className="text-[#00A651]">{metrics.alDiaCount}</span> /{" "}
            <span className="text-rose-600">{metrics.impagoCount}</span>
          </div>
          <div className="mt-1 text-[11px] font-medium text-rose-600">
            {metrics.parcialCount} parciales · {metrics.corteCount} corte Art. 20
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Morosidad Cartera</div>
          <div className="mt-1 text-xl font-bold text-rose-700 tabular-nums">
            {formatClp(metrics.morosidadTotal)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            Coprop: {formatClp(metrics.morosidadCopropietarios)} · Inmob:{" "}
            {formatClp(metrics.morosidadInmobiliaria)}
          </div>
        </div>

        <Link
          href="/conciliacion"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-[#00A651]"
        >
          <div className="text-xs font-medium text-slate-500">Pendientes Cartola & Equipos</div>
          <div className="mt-1 text-xl font-bold text-amber-600 tabular-nums">
            {metrics.pendientesCartola} abono(s)
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            Equipos alerta: {eqStats.warn + eqStats.bad} ({eqStats.bad} venc.)
          </div>
        </Link>
      </div>

      {/* Avance del Mes + Qué Hacer Hoy */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Avance del Mes */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Avance del Mes — Curva Diaria Acumulada
              </h2>
              <p className="text-xs text-slate-500">
                Aísla automáticamente movimientos de meses previos que vengan en cartolas móviles de 45 días.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1 font-medium text-[#003F2D]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#00A651]" /> Mes actual
              </span>
              <span className="flex items-center gap-1 font-medium text-slate-500">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Mes anterior
              </span>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <svg viewBox="0 0 600 155" className="h-44 w-full min-w-[420px]">
              <line x1="0" y1="140" x2="600" y2="140" stroke="#e2e8f0" strokeWidth="1" />
              <line x1="0" y1="75" x2="600" y2="75" stroke="#f1f5f9" strokeDasharray="4 4" />
              <polyline
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="2"
                strokeDasharray="5 4"
                points={toPolylinePoints(dailyChart.prevCum)}
              />
              <polyline
                fill="none"
                stroke="#00A651"
                strokeWidth="3"
                points={toPolylinePoints(dailyChart.curCum)}
              />
              <text x="4" y="152" fontSize="10" fill="#64748b">Día 1</text>
              <text x="285" y="152" fontSize="10" fill="#64748b">Día 15 (Vence)</text>
              <text x="565" y="152" fontSize="10" fill="#64748b">Día 31</text>
            </svg>
          </div>

          <div className="mt-3 grid grid-cols-5 gap-2 border-t border-slate-100 pt-3">
            {dailyChart.weekly.map((amt, i) => (
              <div key={i} className="rounded-lg bg-slate-50 p-2 text-center">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Semana {i + 1}
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-800 tabular-nums">
                  {formatClp(amt)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Qué Hacer Hoy */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Qué Hacer Hoy</h2>
            <span className="rounded-full bg-[#003F2D]/10 px-2.5 py-0.5 text-xs font-bold text-[#003F2D] tabular-nums">
              {actionItems.length} acciones
            </span>
          </div>

          <div className="mt-3 space-y-2.5">
            {actionItems.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center text-xs text-[#003F2D]">
                <CheckCircle2 className="mx-auto mb-1.5 h-6 w-6 text-[#00A651]" />
                Todo al día. Sube tus planillas de Kastor o Cartola Banco BICE, o carga los datos demo para explorar.
              </div>
            ) : (
              actionItems.map((act) => (
                <Link
                  key={act.id}
                  href={act.href}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-[#00A651] hover:bg-emerald-50/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          act.severity === "CRITICO"
                            ? "bg-rose-100 text-rose-700"
                            : act.severity === "ALTO"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {act.severity}
                      </span>
                      <span className="truncate text-xs font-bold text-slate-900">
                        {act.title}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">{act.detail}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Pulso Operativo + Calendario + Bitácora */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Pulso Operativo */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Pulso Operativo en Vivo</h2>
            <Wrench className="h-4 w-4 text-[#00A651]" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg bg-emerald-50 p-3">
              <div className="text-slate-600">Equipos Operativos</div>
              <div className="mt-0.5 text-lg font-bold text-[#003F2D] tabular-nums">{eqStats.ok}</div>
            </div>
            <div className="rounded-lg bg-amber-50 p-3">
              <div className="text-slate-600">Por Vencer / Obs.</div>
              <div className="mt-0.5 text-lg font-bold text-amber-700 tabular-nums">{eqStats.warn}</div>
            </div>
            <div className="rounded-lg bg-rose-50 p-3">
              <div className="text-slate-600">Vencidas / F. Serv.</div>
              <div className="mt-0.5 text-lg font-bold text-rose-700 tabular-nums">{eqStats.bad}</div>
            </div>
            <div className="rounded-lg bg-slate-100 p-3">
              <div className="text-slate-600">Por Programar</div>
              <div className="mt-0.5 text-lg font-bold text-slate-700 tabular-nums">{eqStats.prog}</div>
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Tickets abiertos / en proceso</span>
              <span className="font-bold tabular-nums">
                {state.tickets.filter((t) => t.estado !== "RESUELTO").length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Órdenes de trabajo activas</span>
              <span className="font-bold tabular-nums">
                {state.workOrders.filter((w) => w.estado !== "CERRADA").length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Rondas realizadas del mes</span>
              <span className="font-bold tabular-nums">
                {state.rounds.filter((r) => r.fecha.startsWith(state.activePeriod)).length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Documentos por vencer (≤45d)</span>
              <span className="font-bold text-amber-700 tabular-nums">
                {
                  state.documents.filter(
                    (d) => d.fechaVencimiento && daysBetween(today, d.fechaVencimiento) <= 45
                  ).length
                }
              </span>
            </div>
          </div>
        </div>

        {/* Calendario Operativo */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Calendario Operativo del Mes</h2>
            <Calendar className="h-4 w-4 text-[#00A651]" />
          </div>
          <div className="mt-3 space-y-2">
            {calendarEvents.map((ev, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      ev.type === "FIN"
                        ? "bg-[#00A651]"
                        : ev.type === "MNT"
                        ? "bg-amber-500"
                        : "bg-rose-500"
                    }`}
                  />
                  <span className="truncate font-medium text-slate-800">{ev.label}</span>
                </div>
                <span className="shrink-0 font-semibold text-slate-500 tabular-nums">
                  {formatDateCl(ev.date)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bitácora de Notas */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Bitácora de Notas del Edificio</h2>
            <FileText className="h-4 w-4 text-[#00A651]" />
          </div>

          <form onSubmit={handleAddNote} className="mt-3 space-y-2">
            <div className="flex gap-2">
              <select
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value as BuildingNote["categoria"])}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="GENERAL">General</option>
                <option value="COMITE">Comité</option>
                <option value="CONSERJERIA">Conserjería</option>
                <option value="MANTENCION">Mantención</option>
                <option value="FINANZAS">Finanzas</option>
              </select>
              <input
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Registrar nota operativa o financiera..."
                className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#003F2D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#012A2D]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </form>

          <div className="mt-3 max-h-56 space-y-2 overflow-y-auto">
            {state.notes.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">Sin notas registradas aún.</div>
            ) : (
              state.notes.slice(0, 12).map((n) => (
                <div key={n.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500">
                    <span className="rounded bg-[#003F2D]/10 px-1.5 py-0.5 text-[#003F2D]">
                      {n.categoria}
                    </span>
                    <span className="tabular-nums">{formatDateCl(n.fecha)}</span>
                  </div>
                  <p className="mt-1 text-slate-800">{n.contenido}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Referencia Contable Opcional (CBRE Santiago) */}
      <details className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
        <summary className="cursor-pointer font-bold text-slate-700">
          Referencia Contable (Gestión CBRE Santiago) — Egresos, Fondo de Reserva y Saldo Contable Cartola
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-slate-500">Saldo Contable Cartola Banco BICE</div>
            <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatClp(metrics.latestBankBalance)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-slate-500">Fondo de Reserva (Art. 39)</div>
            <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatClp(state.buildingProfile.fondoReservaSaldo)}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              Cobertura: {metrics.mesesCoberturaReserva.toFixed(1)} meses
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-slate-500">Egresos Registrados del Período</div>
            <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatClp(metrics.egresosPeriodo)}
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
