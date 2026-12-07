"use client";

import React, { useMemo, useState } from "react";
import { Check, Plus, Split, Trash2, Wand2, X } from "lucide-react";
import { BankMovement, UnitRecord } from "@/types/domain";
import { formatClp } from "@/lib/format";
import { parseUnitsFromText } from "@/lib/reconciliation";

interface SplitLine {
  unitId: string;
  monto: number;
}

interface MultiUnitSplitBoxProps {
  movement: BankMovement;
  units: UnitRecord[];
  onCancel: () => void;
  onConfirmSplit: (allocations: { unit: UnitRecord; monto: number }[]) => void;
}

export function MultiUnitSplitBox({
  movement,
  units,
  onCancel,
  onConfirmSplit,
}: MultiUnitSplitBoxProps) {
  const initialLines = useMemo<SplitLine[]>(() => {
    const suggested = movement.suggestedUnitIds || [];
    if (suggested.length >= 2) {
      return suggested
        .map((id) => units.find((u) => u.id === id))
        .filter((u): u is UnitRecord => Boolean(u))
        .map((u) => ({
          unitId: u.id,
          monto: u.saldoPendiente > 0 ? u.saldoPendiente : u.ggccMes,
        }));
    }
    const parsed = parseUnitsFromText(movement.descripcion, units);
    if (parsed.length >= 2) {
      return parsed.map((u) => ({
        unitId: u.id,
        monto: u.saldoPendiente > 0 ? u.saldoPendiente : u.ggccMes,
      }));
    }
    const first = units[0]?.id || "";
    const second = units[1]?.id || first;
    return [
      { unitId: first, monto: Math.floor(movement.abono / 2) },
      { unitId: second, monto: movement.abono - Math.floor(movement.abono / 2) },
    ];
  }, [movement, units]);

  const [subjectText, setSubjectText] = useState(movement.descripcion);
  const [lines, setLines] = useState<SplitLine[]>(initialLines);

  const totalAssigned = lines.reduce((s, l) => s + (Number(l.monto) || 0), 0);
  const diff = movement.abono - totalAssigned;
  const isBalanced = diff === 0 && lines.length >= 2 && lines.every((l) => l.unitId && l.monto > 0);

  const handleDetectFromText = () => {
    const detected = parseUnitsFromText(subjectText, units);
    if (detected.length === 0) return;
    setLines(
      detected.map((u) => ({
        unitId: u.id,
        monto: u.saldoPendiente > 0 ? u.saldoPendiente : u.ggccMes,
      }))
    );
  };

  const handleAutoFillBalances = () => {
    setLines((prev) =>
      prev.map((l) => {
        const u = units.find((x) => x.id === l.unitId);
        return {
          ...l,
          monto: u ? (u.saldoPendiente > 0 ? u.saldoPendiente : u.ggccMes) : l.monto,
        };
      })
    );
  };

  const handleEqualSplit = () => {
    if (lines.length === 0) return;
    const base = Math.floor(movement.abono / lines.length);
    const rem = movement.abono - base * lines.length;
    setLines((prev) =>
      prev.map((l, idx) => ({
        ...l,
        monto: idx === 0 ? base + rem : base,
      }))
    );
  };

  const handleAbsorbRemainder = (idx: number) => {
    setLines((prev) =>
      prev.map((l, i) => (i === idx ? { ...l, monto: Math.max(0, l.monto + diff) } : l))
    );
  };

  const handleConfirm = () => {
    if (!isBalanced) return;
    const allocations: { unit: UnitRecord; monto: number }[] = [];
    for (const l of lines) {
      const unit = units.find((u) => u.id === l.unitId);
      if (!unit) return;
      allocations.push({ unit, monto: Math.round(l.monto) });
    }
    onConfirmSplit(allocations);
  };

  return (
    <div className="mt-3 rounded-xl border border-[#00A651]/40 bg-emerald-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#003F2D]">
          <Split className="h-4 w-4 text-[#00A651]" />
          Divisor Multipropiedad (1 transferencia → N unidades) · Total banco:{" "}
          <span className="tabular-nums">{formatClp(movement.abono)}</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded p-1 text-slate-500 hover:bg-white"
          title="Cerrar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Pegar asunto / glosa */}
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={subjectText}
          onChange={(e) => setSubjectText(e.target.value)}
          placeholder="Pega asunto o glosa con unidades (ej. 507A501A o 204B 903B 504A)"
          className="min-w-[260px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
        />
        <button
          type="button"
          onClick={handleDetectFromText}
          className="inline-flex items-center gap-1 rounded-lg bg-[#003F2D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#012A2D]"
        >
          <Wand2 className="h-3.5 w-3.5" />
          Detectar unidades
        </button>
        <button
          type="button"
          onClick={handleAutoFillBalances}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Llenar desde saldos
        </button>
        <button
          type="button"
          onClick={handleEqualSplit}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Partes iguales
        </button>
      </div>

      <div className="mt-3 space-y-2">
        {lines.map((line, idx) => {
          const u = units.find((x) => x.id === line.unitId);
          return (
            <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg bg-white p-2 shadow-xs">
              <select
                value={line.unitId}
                onChange={(e) =>
                  setLines((prev) =>
                    prev.map((l, i) => (i === idx ? { ...l, unitId: e.target.value } : l))
                  )
                }
                className="min-w-[210px] flex-1 rounded border border-slate-200 px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="">Seleccionar unidad...</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.codigo} — {unit.propietarioNombre || "Sin nombre"} (Saldo{" "}
                    {formatClp(unit.saldoPendiente)})
                  </option>
                ))}
              </select>

              <div className="text-[11px] text-slate-500 tabular-nums">
                Saldo: {u ? formatClp(u.saldoPendiente) : "$0"}
              </div>

              <input
                type="number"
                value={line.monto}
                onChange={(e) =>
                  setLines((prev) =>
                    prev.map((l, i) =>
                      i === idx ? { ...l, monto: Math.max(0, Number(e.target.value) || 0) } : l
                    )
                  )
                }
                className="w-32 rounded border border-slate-300 px-2.5 py-1.5 text-right text-xs font-semibold tabular-nums"
              />

              {diff !== 0 && (
                <button
                  type="button"
                  onClick={() => handleAbsorbRemainder(idx)}
                  className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                >
                  Absorber {diff > 0 ? `+${formatClp(diff)}` : formatClp(diff)}
                </button>
              )}

              {lines.length > 2 && (
                <button
                  type="button"
                  onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded p-1 text-rose-500 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          onClick={() => setLines((prev) => [...prev, { unitId: units[0]?.id || "", monto: 0 }])}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar unidad
        </button>

        <div className="flex items-center gap-3">
          <div
            className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
              diff === 0
                ? "bg-emerald-100 text-[#003F2D]"
                : "bg-rose-100 text-rose-700"
            }`}
          >
            Diferencia: {formatClp(diff)}
          </div>
          <button
            type="button"
            disabled={!isBalanced}
            onClick={handleConfirm}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold text-white transition ${
              isBalanced
                ? "bg-[#00A651] hover:bg-[#003F2D]"
                : "cursor-not-allowed bg-slate-300"
            }`}
          >
            <Check className="h-3.5 w-3.5" />
            Dividir y Conciliar ($0 dif.)
          </button>
        </div>
      </div>
    </div>
  );
}
