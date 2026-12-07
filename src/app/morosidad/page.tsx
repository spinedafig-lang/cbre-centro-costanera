"use client";

import React, { useMemo, useState } from "react";
import { Download, Printer, Scale, ShieldCheck, Zap } from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { downloadCsv, formatClp, todayIso } from "@/lib/format";
import { isCutEligible } from "@/lib/legal";

export default function MorosidadPage() {
  const { state, updateState } = useAppState();
  const [muralMode, setMuralMode] = useState(false);

  const debtors = useMemo(() => {
    return state.units
      .filter((u) => u.saldoPendiente > 50 || u.mesesMora > 0)
      .sort((a, b) => b.saldoPendiente - a.saldoPendiente);
  }, [state.units]);

  const aging = useMemo(() => {
    let t1_30 = 0;
    let t31_60 = 0;
    let t61_90 = 0;
    let t90p = 0;
    let coprop = 0;
    let inmob = 0;

    for (const u of debtors) {
      const debt = u.saldoAnterior > 0 ? u.saldoAnterior : u.saldoPendiente;
      if (u.mesesMora <= 1) t1_30 += debt;
      else if (u.mesesMora === 2) t31_60 += debt;
      else if (u.mesesMora === 3) t61_90 += debt;
      else t90p += debt;

      if (u.esPropietarioMayoritario) inmob += debt;
      else coprop += debt;
    }

    return { t1_30, t31_60, t61_90, t90p, coprop, inmob };
  }, [debtors]);

  const cutCandidates = useMemo(() => debtors.filter(isCutEligible), [debtors]);
  const agreements = useMemo(() => debtors.filter((u) => u.convenio !== null), [debtors]);

  const handleAdvanceCuota = async (unitId: string) => {
    await updateState((prev) => ({
      ...prev,
      units: prev.units.map((u) => {
        if (u.id !== unitId || !u.convenio) return u;
        const paid = u.convenio.cuotasPagadas + 1;
        return {
          ...u,
          convenio: {
            ...u.convenio,
            cuotasPagadas: paid,
            estado: paid >= u.convenio.cuotasTotales ? "COMPLETADO" : "VIGENTE",
          },
        };
      }),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Morosidad, Aging & Motor Legal (Ley N° 21.442 + Ley N° 21.304)
          </h1>
          <p className="text-sm text-slate-500">
            Corte de suministro Art. 20 habilitado estrictamente con deuda vencida ≥ 3× GGCC mensual, sin convenio vigente ni protección electrodependiente.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMuralMode((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ShieldCheck className="h-4 w-4 text-[#00A651]" />
            {muralMode ? "Ver Detalle Interno" : "Modo Diario Mural (Sin PII)"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#003F2D] px-3 py-2 text-xs font-bold text-white hover:bg-[#012A2D]"
          >
            <Printer className="h-4 w-4" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `morosidad-costanera-${todayIso()}.csv`,
                ["Unidad", "Titular", "Meses Mora", "GGCC Mes", "Deuda Total", "Causal Corte Art.20", "Electrodependiente"],
                debtors.map((u) => [
                  u.codigo,
                  u.propietarioNombre,
                  u.mesesMora,
                  u.ggccMes,
                  u.saldoPendiente,
                  isCutEligible(u) ? "SI" : "NO",
                  u.electrodependienteLey21304 ? "SI" : "NO",
                ])
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Aging Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Tramo 1-30 días (1M)</div>
          <div className="mt-1 text-lg font-bold tabular-nums">{formatClp(aging.t1_30)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Tramo 31-60 días (2M)</div>
          <div className="mt-1 text-lg font-bold text-amber-700 tabular-nums">{formatClp(aging.t31_60)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Tramo 61-90 días (3M)</div>
          <div className="mt-1 text-lg font-bold text-orange-700 tabular-nums">{formatClp(aging.t61_90)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">+90 días (4M+)</div>
          <div className="mt-1 text-lg font-bold text-rose-700 tabular-nums">{formatClp(aging.t90p)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Copropietarios / Arrend.</div>
          <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">{formatClp(aging.coprop)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Propietario Mayoritario</div>
          <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">{formatClp(aging.inmob)}</div>
        </div>
      </div>

      {/* Diario Mural Privacidad Mode */}
      {muralMode ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-lg font-bold text-[#003F2D]">
            Resumen de Unidades con Saldo Pendiente — {state.buildingProfile.nombre}
          </h2>
          <p className="text-xs text-slate-500">
            Publicado conforme a criterios de privacidad (sin nombres ni RUTs).
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {debtors.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <span className="font-bold text-slate-900">{u.codigo}</span>
                <span className="font-semibold text-rose-700 tabular-nums">
                  {formatClp(u.saldoPendiente)} ({u.mesesMora}M)
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Causal de Corte Art. 20 */}
          <div className="rounded-xl border border-rose-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-rose-600" />
              <h2 className="text-base font-bold text-slate-900">
                Unidades en Causal de Corte Art. 20 ({cutCandidates.length})
              </h2>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-rose-50 text-rose-900">
                  <tr>
                    <th className="px-3 py-2">Unidad</th>
                    <th className="px-3 py-2">Titular</th>
                    <th className="px-3 py-2 text-right">GGCC Mensual</th>
                    <th className="px-3 py-2 text-right">3× GGCC</th>
                    <th className="px-3 py-2 text-right">Deuda Total</th>
                    <th className="px-3 py-2 text-center">Meses</th>
                  </tr>
                </thead>
                <tbody>
                  {cutCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-5 text-center text-slate-400">
                        Ninguna unidad cumple causal de corte actualmente.
                      </td>
                    </tr>
                  ) : (
                    cutCandidates.map((u) => (
                      <tr key={u.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-bold text-rose-700">{u.codigo}</td>
                        <td className="px-3 py-2">{u.propietarioNombre}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatClp(u.ggccMes)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatClp(u.ggccMes * 3)}</td>
                        <td className="px-3 py-2 text-right font-bold text-rose-700 tabular-nums">
                          {formatClp(u.saldoPendiente)}
                        </td>
                        <td className="px-3 py-2 text-center font-bold tabular-nums">{u.mesesMora}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Convenios Vigentes */}
          {agreements.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-bold text-slate-900">
                Convenios de Pago ({agreements.length})
              </h2>
              <div className="mt-3 space-y-2">
                {agreements.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#003F2D]">{u.codigo}</span> —{" "}
                      {u.propietarioNombre} · Cuota{" "}
                      <strong className="tabular-nums">{formatClp(u.convenio!.cuotaMensual)}</strong> (
                      {u.convenio!.cuotasPagadas}/{u.convenio!.cuotasTotales} · {u.convenio!.estado})
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAdvanceCuota(u.id)}
                      className="rounded bg-[#00A651] px-2.5 py-1 font-bold text-white hover:bg-[#003F2D]"
                    >
                      +1 Cuota
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Top Deudores */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              Top Deudores & Cartera Morosa ({debtors.length})
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Unidad</th>
                    <th className="px-3 py-2">Titular</th>
                    <th className="px-3 py-2">Tipo</th>
                    <th className="px-3 py-2 text-center">Meses</th>
                    <th className="px-3 py-2 text-right">Saldo Pendiente</th>
                    <th className="px-3 py-2">Protección / Convenio</th>
                  </tr>
                </thead>
                <tbody>
                  {debtors.map((u) => (
                    <tr key={u.id} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-bold text-[#003F2D]">{u.codigo}</td>
                      <td className="px-3 py-2">{u.propietarioNombre || "—"}</td>
                      <td className="px-3 py-2">
                        {u.esPropietarioMayoritario ? "Mayoritario / Inmob." : "Copropietario"}
                      </td>
                      <td className="px-3 py-2 text-center font-semibold tabular-nums">
                        {u.mesesMora}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-rose-700 tabular-nums">
                        {formatClp(u.saldoPendiente)}
                      </td>
                      <td className="px-3 py-2">
                        {u.electrodependienteLey21304 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            <Zap className="h-3 w-3" /> Ley 21.304
                          </span>
                        )}
                        {u.convenio && (
                          <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#003F2D]">
                            Convenio {u.convenio.estado}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
