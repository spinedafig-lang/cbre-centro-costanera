"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  UploadCloud,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { ParsedWorkbookResult, parseWorkbookBuffer } from "@/lib/excel-parser";
import { applyParsedWorkbookToState, ReconciliationSummary } from "@/lib/reconciliation";
import { periodLabel } from "@/lib/format";

interface QueueItem {
  parsed: ParsedWorkbookResult;
  applied: boolean;
  summary?: ReconciliationSummary;
}

const TYPE_LABELS: Record<ParsedWorkbookResult["detectedType"], string> = {
  COBRANZA_GGCC: "Planilla Cobranza / Gastos Comunes (Kastor)",
  INFORME_PAGOS: "Informe de Pagos (Kastor)",
  MOROSIDAD: "Reporte de Morosidad (Kastor)",
  CARTOLA_BANCARIA: "Cartola Bancaria (Banco BICE / Chile)",
  EGRESOS: "Egresos / Facturas",
  DIRECTORIO: "Directorio de Copropietarios / Ocupantes",
  DESCONOCIDO: "Formato no reconocido",
};

export default function ImportarPage() {
  const { state, replaceState } = useAppState();
  const [dragging, setDragging] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [busy, setBusy] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      const items: QueueItem[] = [];
      for (const file of Array.from(files)) {
        const buf = await file.arrayBuffer();
        const parsed = parseWorkbookBuffer(buf, file.name);
        items.push({ parsed, applied: false });
      }
      setQueue((prev) => [...items, ...prev]);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyAll = async () => {
    setBusy(true);
    try {
      let workingState = state;
      const updatedQueue: QueueItem[] = [];
      for (const item of queue) {
        if (item.applied || item.parsed.detectedType === "DESCONOCIDO") {
          updatedQueue.push(item);
          continue;
        }
        const { nextState, summary } = applyParsedWorkbookToState(workingState, item.parsed);
        workingState = nextState;
        updatedQueue.push({ ...item, applied: true, summary });
      }
      await replaceState(workingState);
      setQueue(updatedQueue);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyOne = async (idx: number) => {
    const item = queue[idx];
    if (!item || item.applied || item.parsed.detectedType === "DESCONOCIDO") return;
    setBusy(true);
    try {
      const { nextState, summary } = applyParsedWorkbookToState(state, item.parsed);
      await replaceState(nextState);
      setQueue((prev) =>
        prev.map((q, i) => (i === idx ? { ...q, applied: true, summary } : q))
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Importador Local de Excel / CSV</h1>
          <p className="text-sm text-slate-500">
            Calibrado para planillas <strong>Kastor</strong> (Cobranza, Informe de Pagos, Morosidad),
            cartolas <strong>Banco BICE</strong> (~45 días con memoria FIFO), egresos y directorio de copropietarios.
          </p>
        </div>
        {queue.some((q) => !q.applied && q.parsed.detectedType !== "DESCONOCIDO") && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleApplyAll()}
            className="rounded-lg bg-[#00A651] px-4 py-2 text-sm font-bold text-white shadow hover:bg-[#003F2D]"
          >
            Aplicar todos a SQLite
          </button>
        )}
      </div>

      {/* Drop Zone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition ${
          dragging
            ? "border-[#00A651] bg-emerald-50"
            : "border-slate-300 bg-white hover:border-[#003F2D]"
        }`}
      >
        <UploadCloud className="h-10 w-10 text-[#00A651]" />
        <div className="mt-3 text-base font-bold text-slate-900">
          Arrastra tus archivos .xls, .xlsx o .csv aquí
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Todo se procesa 100% en tu PC (sin subir a la nube). Puedes seleccionar varios archivos a la vez.
        </p>
        <span className="mt-4 rounded-lg bg-[#003F2D] px-4 py-2 text-xs font-semibold text-white">
          {busy ? "Procesando..." : "Seleccionar archivos desde el PC"}
        </span>
        <input
          type="file"
          multiple
          accept=".xls,.xlsx,.csv"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />
      </label>

      {/* Queue List */}
      <div className="space-y-4">
        {queue.map((item, idx) => {
          const p = item.parsed;
          return (
            <div key={idx} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <FileSpreadsheet className="mt-0.5 h-6 w-6 text-[#00A651]" />
                  <div>
                    <div className="text-sm font-bold text-slate-900">{p.fileName}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          p.detectedType === "DESCONOCIDO"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-emerald-100 text-[#003F2D]"
                        }`}
                      >
                        {TYPE_LABELS[p.detectedType]}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {p.rowCount} registros · Período {periodLabel(p.detectedPeriod)}
                      </span>
                    </div>
                  </div>
                </div>

                {item.applied ? (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#003F2D]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Importado en SQLite
                    </span>
                    <Link
                      href={p.detectedType === "CARTOLA_BANCARIA" ? "/conciliacion" : "/unidades"}
                      className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Ir al módulo →
                    </Link>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy || p.detectedType === "DESCONOCIDO"}
                    onClick={() => void handleApplyOne(idx)}
                    className="rounded-lg bg-[#003F2D] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#012A2D] disabled:bg-slate-300"
                  >
                    Importar a Centro Costanera
                  </button>
                )}
              </div>

              {p.warnings.length > 0 && (
                <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>{p.warnings.join(" ")}</div>
                </div>
              )}

              {item.summary && (
                <div className="mt-3 grid gap-2 rounded-lg bg-emerald-50 p-3 text-xs text-[#003F2D] sm:grid-cols-3">
                  <div>
                    <strong>{item.summary.newMovementsCount}</strong> movimientos bancarios leídos
                  </div>
                  <div>
                    <strong>{item.summary.preservedFromMemory}</strong> abonos preservados por memoria 45d
                  </div>
                  <div>
                    <strong>{item.summary.autoClosedFromPayments}</strong> pendientes cerrados automáticamente
                  </div>
                </div>
              )}

              {p.previewRows.length > 0 && (
                <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-[11px]">
                    <tbody>
                      {p.previewRows.slice(0, 6).map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={rIdx === 0 ? "bg-slate-100 font-bold text-slate-700" : "border-t border-slate-100"}
                        >
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="max-w-[180px] truncate px-2 py-1.5">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
