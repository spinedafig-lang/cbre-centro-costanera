"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import {
  DetectedSheetType,
  ParsedWorkbookResult,
  parseWorkbookBuffer,
} from "@/lib/excel-parser";
import {
  applyParsedWorkbookToState,
  HistoryTrainingResult,
  ReconciliationSummary,
  trainDictionaryFromHistory,
} from "@/lib/reconciliation";
import { periodLabel } from "@/lib/format";

interface QueueItem {
  parsed: ParsedWorkbookResult;
  applied: boolean;
  summary?: ReconciliationSummary;
}

const APPLY_PRIORITY: Record<DetectedSheetType, number> = {
  COBRANZA_GGCC: 1,
  DIRECTORIO: 2,
  INFORME_PAGOS: 3,
  MOROSIDAD: 4,
  EGRESOS: 5,
  CARTOLA_BANCARIA: 6,
  DESCONOCIDO: 99,
};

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
  const [trainingStats, setTrainingStats] = useState<HistoryTrainingResult | null>(null);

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
      const summaryByIdx = new Map<number, ReconciliationSummary>();
      const orderIndices = queue
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => !item.applied && item.parsed.detectedType !== "DESCONOCIDO")
        .sort((a, b) => {
          const pa = APPLY_PRIORITY[a.item.parsed.detectedType];
          const pb = APPLY_PRIORITY[b.item.parsed.detectedType];
          if (pa !== pb) return pa - pb;
          return (a.item.parsed.detectedPeriod || "").localeCompare(
            b.item.parsed.detectedPeriod || ""
          );
        });

      let triggeredLearningType = false;
      for (const { item, idx } of orderIndices) {
        const { nextState, summary } = applyParsedWorkbookToState(workingState, item.parsed);
        workingState = nextState;
        summaryByIdx.set(idx, summary);
        if (
          item.parsed.detectedType === "INFORME_PAGOS" ||
          item.parsed.detectedType === "CARTOLA_BANCARIA" ||
          item.parsed.detectedType === "DIRECTORIO"
        ) {
          triggeredLearningType = true;
        }
      }

      if (
        triggeredLearningType &&
        workingState.payments.length > 0 &&
        workingState.bankMovements.length > 0
      ) {
        const trained = trainDictionaryFromHistory(workingState);
        workingState = trained.nextState;
        setTrainingStats(trained.stats);
      }

      await replaceState(workingState);
      setQueue((prev) =>
        prev.map((q, idx) =>
          summaryByIdx.has(idx) ? { ...q, applied: true, summary: summaryByIdx.get(idx) } : q
        )
      );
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
      let workingState = nextState;
      if (
        (item.parsed.detectedType === "INFORME_PAGOS" ||
          item.parsed.detectedType === "CARTOLA_BANCARIA" ||
          item.parsed.detectedType === "DIRECTORIO") &&
        workingState.payments.length > 0 &&
        workingState.bankMovements.length > 0
      ) {
        const trained = trainDictionaryFromHistory(workingState);
        workingState = trained.nextState;
        setTrainingStats(trained.stats);
      }
      await replaceState(workingState);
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
          <h1 className="text-2xl font-bold text-slate-900">Importador Inteligente de Excel / CSV</h1>
          <p className="text-sm text-slate-500">
            Calibrado para planillas <strong>Kastor</strong> (Cobranza, Informe de Pagos, Morosidad, Directorio),
            cartolas <strong>Banco BICE</strong> y egresos. Al importar en lote, auto-entrena el{" "}
            <strong>Diccionario Maestro de Pagadores</strong>.
          </p>
        </div>
        {queue.some((q) => !q.applied && q.parsed.detectedType !== "DESCONOCIDO") && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleApplyAll()}
            className="rounded-lg bg-[#00A651] px-4 py-2 text-sm font-bold text-white shadow hover:bg-[#003F2D] disabled:bg-slate-300"
          >
            {busy ? "Procesando y entrenando..." : "Importar todos y auto-entrenar diccionario"}
          </button>
        )}
      </div>

      {/* Tip para Auto-Entrenamiento Histórico */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-[#003F2D]">
        <div className="flex items-start gap-2.5">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#00A651]" />
          <div>
            <strong>Tip · Auto-entrenamiento en 1 paso:</strong> Arrastra juntos{" "}
            <code>Cobranza_Gastos.xls</code>, <code>todos-los-registros_*.xlsx</code>,{" "}
            <code>Informe_pagos_excel_*.xls</code> y tus cartolas históricas del <strong>Banco BICE</strong>.
            La app ordenará la carga automáticamente y cruzará pagos históricos vs transferencias para
            aprender ~120+ RUTs y pagadores multipropiedad en tu base privada.
          </div>
        </div>
      </div>

      {trainingStats && (
        <div className="rounded-xl border border-[#00A651]/40 bg-emerald-50 p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#003F2D]">
                <Sparkles className="h-4 w-4 text-[#00A651]" />
                Auto-Entrenamiento Histórico Completado
              </div>
              <p className="mt-1 text-xs text-slate-700">
                <strong className="tabular-nums">{trainingStats.totalPaired}</strong> de{" "}
                <strong className="tabular-nums">{trainingStats.directCreditsAnalyzed}</strong>{" "}
                transferencias directas cruzadas ({trainingStats.pairedExact1to1} exactas 1-a-1 ·{" "}
                {trainingStats.pairedMulti2 + trainingStats.pairedMulti3} multipropiedad).{" "}
                <strong>{trainingStats.uniqueRutsLearned} RUTs</strong> y{" "}
                <strong>{trainingStats.multiUnitPayersLearned} pagadores multi-unidad</strong> guardados
                en tu Diccionario Maestro ({trainingStats.dictionaryTotalAfter} entradas totales).{" "}
                {trainingStats.movementsNewlyIdentified > 0 && (
                  <span className="font-bold text-[#003F2D]">
                    +{trainingStats.movementsNewlyIdentified} abonos huérfanos identificados.
                  </span>
                )}
              </p>
            </div>
            <Link
              href="/conciliacion"
              className="rounded-lg bg-[#003F2D] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#012A2D]"
            >
              Ver transferencias identificadas →
            </Link>
          </div>
        </div>
      )}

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
                      Importado correctamente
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
