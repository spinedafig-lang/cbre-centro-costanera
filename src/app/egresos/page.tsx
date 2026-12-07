"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Plus, Receipt, Trash2 } from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { downloadCsv, formatClp, formatDateCl, makeId, prevPeriod, todayIso } from "@/lib/format";
import { ExpenseRecord } from "@/types/domain";

export default function EgresosPage() {
  const { state, updateState } = useAppState();
  const [showForm, setShowForm] = useState(false);
  const [proveedor, setProveedor] = useState("");
  const [categoria, setCategoria] = useState("Mantención Ascensores");
  const [documento, setDocumento] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(todayIso());

  const prevP = prevPeriod(state.activePeriod);
  const currentExpenses = useMemo(
    () => state.expenses.filter((e) => e.periodo === state.activePeriod),
    [state.expenses, state.activePeriod]
  );
  const prevExpenses = useMemo(
    () => state.expenses.filter((e) => e.periodo === prevP),
    [state.expenses, prevP]
  );

  const byCategory = useMemo(() => {
    const curMap = new Map<string, number>();
    const prevMap = new Map<string, number>();
    for (const e of currentExpenses) curMap.set(e.categoria, (curMap.get(e.categoria) || 0) + e.monto);
    for (const e of prevExpenses) prevMap.set(e.categoria, (prevMap.get(e.categoria) || 0) + e.monto);

    return [...curMap.entries()].map(([cat, total]) => {
      const prevTotal = prevMap.get(cat) || 0;
      const varPct = prevTotal > 0 ? ((total - prevTotal) / prevTotal) * 100 : 0;
      return {
        cat,
        total,
        prevTotal,
        varPct,
        anomalous: prevTotal > 0 && varPct >= 15,
      };
    });
  }, [currentExpenses, prevExpenses]);

  const totalCurrent = currentExpenses.reduce((s, e) => s + e.monto, 0);
  const totalPrev = prevExpenses.reduce((s, e) => s + e.monto, 0);

  const handleAdd = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const num = Number(monto) || 0;
    if (!proveedor.trim() || num <= 0) return;
    const rec: ExpenseRecord = {
      id: makeId("exp"),
      fecha,
      periodo: fecha.slice(0, 7),
      categoria,
      proveedor: proveedor.trim(),
      rutProveedor: "",
      documentoNumero: documento.trim(),
      descripcion: descripcion.trim() || proveedor.trim(),
      monto: num,
      revisada: false,
    };
    setProveedor("");
    setDocumento("");
    setDescripcion("");
    setMonto("");
    setShowForm(false);
    await updateState((prev) => ({ ...prev, expenses: [rec, ...prev.expenses] }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Egresos & Auditoría de Facturas</h1>
          <p className="text-sm text-slate-500">
            Distribución por categoría, variación porcentual vs mes anterior y detección automática de alzas anómalas (≥ +15%).
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowForm((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#003F2D]"
          >
            <Plus className="h-4 w-4" />
            Registrar Factura / Egreso
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `egresos-${state.activePeriod}.csv`,
                ["Fecha", "Categoría", "Proveedor", "Documento", "Descripción", "Monto", "Revisada"],
                currentExpenses.map((e) => [
                  e.fecha,
                  e.categoria,
                  e.proveedor,
                  e.documentoNumero,
                  e.descripcion,
                  e.monto,
                  e.revisada ? "SI" : "NO",
                ])
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <Download className="h-4 w-4" />
            CSV
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleAdd} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
          <input
            value={proveedor}
            onChange={(e) => setProveedor(e.target.value)}
            placeholder="Proveedor"
            required
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            placeholder="Categoría"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="number"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            placeholder="Monto CLP"
            required
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
          />
          <input
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            placeholder="N° Factura / Boleta"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <div className="flex gap-2">
            <input
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Glosa"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button type="submit" className="rounded-lg bg-[#003F2D] px-4 py-2 text-xs font-bold text-white">
              Guardar
            </button>
          </div>
        </form>
      )}

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Egresos Período</div>
          <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{formatClp(totalCurrent)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Mes Anterior ({prevP})</div>
          <div className="mt-1 text-xl font-bold text-slate-600 tabular-nums">{formatClp(totalPrev)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Facturas Auditadas / Revisadas</div>
          <div className="mt-1 text-xl font-bold text-[#00A651] tabular-nums">
            {currentExpenses.filter((e) => e.revisada).length} / {currentExpenses.length}
          </div>
        </div>
      </div>

      {/* Category Distribution */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900">Distribución y Variación por Categoría</h2>
        <div className="mt-3 space-y-2.5">
          {byCategory.length === 0 ? (
            <div className="text-xs text-slate-400">Sin egresos registrados para {state.activePeriod}.</div>
          ) : (
            byCategory.map((c) => (
              <div key={c.cat} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <span>{c.cat}</span>
                  {c.anomalous && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                      <AlertTriangle className="h-3 w-3" /> Alza +{c.varPct.toFixed(1)}%
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="text-slate-500">Ant: {formatClp(c.prevTotal)}</span>
                  <span className="font-bold text-slate-900">{formatClp(c.total)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Expense Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-100 text-slate-600">
            <tr>
              <th className="px-3 py-2">Revisada</th>
              <th className="px-3 py-2">Fecha</th>
              <th className="px-3 py-2">Categoría</th>
              <th className="px-3 py-2">Proveedor</th>
              <th className="px-3 py-2">Doc.</th>
              <th className="px-3 py-2">Descripción</th>
              <th className="px-3 py-2 text-right">Monto</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {currentExpenses.map((e) => (
              <tr key={e.id} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={e.revisada}
                    onChange={() =>
                      void updateState((prev) => ({
                        ...prev,
                        expenses: prev.expenses.map((x) =>
                          x.id === e.id ? { ...x, revisada: !x.revisada } : x
                        ),
                      }))
                    }
                  />
                </td>
                <td className="px-3 py-2 tabular-nums">{formatDateCl(e.fecha)}</td>
                <td className="px-3 py-2 font-medium">{e.categoria}</td>
                <td className="px-3 py-2 font-semibold">{e.proveedor}</td>
                <td className="px-3 py-2 tabular-nums">{e.documentoNumero || "—"}</td>
                <td className="px-3 py-2 text-slate-500">{e.descripcion}</td>
                <td className="px-3 py-2 text-right font-bold tabular-nums">{formatClp(e.monto)}</td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      void updateState((prev) => ({
                        ...prev,
                        expenses: prev.expenses.filter((x) => x.id !== e.id),
                      }))
                    }
                    className="rounded p-1 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
