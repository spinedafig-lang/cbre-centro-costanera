"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Inbox,
  Plus,
  Search,
  Sparkles,
  Split,
  Trash2,
  Wand2,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import {
  BankMovement,
  PayerDictionaryEntry,
  ReceiptDraft,
  UnitRecord,
} from "@/types/domain";
import {
  downloadCsv,
  extractRutFromText,
  formatClp,
  formatDateCl,
  makeId,
  normalizeText,
  todayIso,
} from "@/lib/format";
import {
  HistoryTrainingResult,
  learnPayerInDictionary,
  parseUnitsFromText,
  rememberResolvedSignature,
  trainDictionaryFromHistory,
} from "@/lib/reconciliation";
import { buildMassExportRows, downloadMassExportXlsx } from "@/lib/mass-export";
import { MultiUnitSplitBox } from "@/components/MultiUnitSplitBox";

type TabId = "COLAS" | "MULTIPAGOS" | "EXPORTADOR" | "DICCIONARIO" | "COMPROBANTES";

export default function ConciliacionPage() {
  const { state, updateState } = useAppState();
  const [tab, setTab] = useState<TabId>("COLAS");
  const [splitTargetId, setSplitTargetId] = useState<string | null>(null);
  const [manualAssign, setManualAssign] = useState<Record<string, string>>({});
  const [dictSearch, setDictSearch] = useState("");
  const [receiptText, setReceiptText] = useState("");
  const [folioStart, setFolioStart] = useState(2001);
  const [statusFilter, setStatusFilter] = useState<string>("PENDIENTES");
  const [trainingBanner, setTrainingBanner] = useState<HistoryTrainingResult | null>(null);
  const [trainingBusy, setTrainingBusy] = useState(false);

  const unitMap = useMemo(() => new Map(state.units.map((u) => [u.id, u])), [state.units]);

  const activeMovements = useMemo(
    () => state.bankMovements.filter((m) => !m.splitParentId && m.abono > 0),
    [state.bankMovements]
  );

  const identificationKpi = useMemo(() => {
    const eligible = activeMovements.filter((m) => m.status !== "NO_GGCC");
    const identified = eligible.filter((m) => m.status !== "HUERFANO");
    const pct = eligible.length > 0 ? Math.round((identified.length / eligible.length) * 100) : 0;
    return { identified: identified.length, total: eligible.length, pct };
  }, [activeMovements]);

  const queues = useMemo(() => {
    const digitar = activeMovements.filter(
      (m) => m.status === "DIGITAR_PLATAFORMA" && !m.exportedToMassFile
    );
    const aprobar = activeMovements.filter((m) => m.status === "APROBAR_DICCIONARIO");
    const huerfanos = activeMovements.filter((m) => m.status === "HUERFANO");
    const otros = activeMovements.filter(
      (m) =>
        m.status === "CONCILIADO" ||
        m.status === "PASARELA" ||
        m.status === "NO_GGCC" ||
        m.status === "HISTORICO" ||
        m.status === "DIVIDIDO" ||
        (m.status === "DIGITAR_PLATAFORMA" && m.exportedToMassFile)
    );
    return { digitar, aprobar, huerfanos, otros };
  }, [activeMovements]);

  // Multi-Pagos detection: Fraccionado (N -> 1) and Multipropiedad (1 -> N)
  const multiPagos = useMemo(() => {
    const byUnit = new Map<string, BankMovement[]>();
    const multipropiedad: BankMovement[] = [];

    for (const m of state.bankMovements) {
      if (m.abono <= 0) continue;
      if (m.matchedUnitId && !m.splitParentId) {
        const list = byUnit.get(m.matchedUnitId) || [];
        list.push(m);
        byUnit.set(m.matchedUnitId, list);
      }
      if (
        !m.splitParentId &&
        m.status !== "DIVIDIDO" &&
        ((m.suggestedUnitIds && m.suggestedUnitIds.length > 1) ||
          parseUnitsFromText(m.descripcion, state.units).length > 1)
      ) {
        multipropiedad.push(m);
      }
    }

    const fraccionados = [...byUnit.entries()]
      .filter(([, list]) => list.length > 1)
      .map(([unitId, list]) => ({
        unit: unitMap.get(unitId),
        movements: list,
        total: list.reduce((s, x) => s + x.abono, 0),
      }));

    return { fraccionados, multipropiedad };
  }, [state.bankMovements, state.units, unitMap]);

  const massRows = useMemo(
    () => buildMassExportRows(state.bankMovements, state.units, folioStart),
    [state.bankMovements, state.units, folioStart]
  );

  const handleAssign1Click = async (mov: BankMovement, unit: UnitRecord) => {
    await updateState((prev) => {
      const nextDict = learnPayerInDictionary(prev.payerDictionary, mov, [unit]);
      const nextSig = rememberResolvedSignature(
        prev.resolvedSignatures,
        mov,
        "DIGITAR_PLATAFORMA",
        [unit],
        false,
        `Asignado 1-Clic a ${unit.codigo}`
      );
      return {
        ...prev,
        payerDictionary: nextDict,
        resolvedSignatures: nextSig,
        bankMovements: prev.bankMovements.map((m) =>
          m.id === mov.id
            ? {
                ...m,
                status: "DIGITAR_PLATAFORMA",
                matchedUnitId: unit.id,
                matchedUnitCode: unit.codigo,
                nota: `Aprobado 1-Clic -> ${unit.codigo}`,
              }
            : m
        ),
      };
    });
  };

  const handleMarkNoGgcc = async (mov: BankMovement, category = "Ingreso No-GGCC") => {
    await updateState((prev) => ({
      ...prev,
      resolvedSignatures: rememberResolvedSignature(
        prev.resolvedSignatures,
        mov,
        "NO_GGCC",
        [],
        false,
        category
      ),
      bankMovements: prev.bankMovements.map((m) =>
        m.id === mov.id ? { ...m, status: "NO_GGCC", nonGgccCategory: category } : m
      ),
    }));
  };

  const handleConfirmSplit = async (
    parentMov: BankMovement,
    allocations: { unit: UnitRecord; monto: number }[]
  ) => {
    const childMovs: BankMovement[] = allocations.map((alloc, idx) => ({
      ...parentMov,
      id: makeId("bm_split"),
      abono: alloc.monto,
      signatureKey: `${parentMov.signatureKey}::split${idx + 1}`,
      status: "DIGITAR_PLATAFORMA",
      matchedUnitId: alloc.unit.id,
      matchedUnitCode: alloc.unit.codigo,
      suggestedUnitIds: [alloc.unit.id],
      splitParentId: parentMov.id,
      exportedToMassFile: false,
      nota: `Multipropiedad (${alloc.unit.codigo}) de abono ${formatClp(parentMov.abono)}`,
    }));

    const unitsList = allocations.map((a) => a.unit);

    await updateState((prev) => ({
      ...prev,
      payerDictionary: learnPayerInDictionary(prev.payerDictionary, parentMov, unitsList),
      resolvedSignatures: rememberResolvedSignature(
        prev.resolvedSignatures,
        parentMov,
        "DIVIDIDO",
        unitsList,
        false,
        `Dividido en ${unitsList.map((u) => u.codigo).join(" + ")}`
      ),
      bankMovements: [
        ...prev.bankMovements.map((m) =>
          m.id === parentMov.id
            ? {
                ...m,
                status: "DIVIDIDO" as const,
                splitChildrenIds: childMovs.map((c) => c.id),
                matchedUnitCode: unitsList.map((u) => u.codigo).join(" + "),
              }
            : m
        ),
        ...childMovs,
      ],
      auditLog: [
        {
          id: makeId("aud"),
          timestamp: new Date().toISOString(),
          modulo: "Conciliación",
          accion: "División Multipropiedad",
          detalle: `Abono ${formatClp(parentMov.abono)} dividido en ${unitsList.length} unidades ($0 diferencia).`,
        },
        ...prev.auditLog,
      ],
    }));

    setSplitTargetId(null);
  };

  const handleExportAndMarkBatch = async (format: "xlsx" | "csv") => {
    if (massRows.length === 0) return;
    const filename = `cbre-costanera-carga-masiva-${todayIso()}.${format}`;
    if (format === "xlsx") {
      downloadMassExportXlsx(massRows, filename);
    } else {
      downloadCsv(
        filename,
        [
          "Folio",
          "Propiedad",
          "Monto a pagar",
          "Fecha de pago",
          "Medio de pago",
          "Número documento de pago",
          "Comentarios del pago",
        ],
        massRows.map((r) => [
          r.folio,
          r.propiedad,
          r.monto,
          r.fechaPago,
          r.medioPago,
          r.numeroDocumento,
          r.comentarios,
        ])
      );
    }

    const exportedIds = new Set(massRows.map((r) => r.movementId));
    await updateState((prev) => {
      let nextResolved = { ...prev.resolvedSignatures };
      const nextMovs = prev.bankMovements.map((m) => {
        if (!exportedIds.has(m.id)) return m;
        const u = m.matchedUnitId ? unitMap.get(m.matchedUnitId) : undefined;
        nextResolved = rememberResolvedSignature(
          nextResolved,
          m,
          "CONCILIADO",
          u ? [u] : [],
          true,
          `Exportado en lote masivo (${todayIso()})`
        );
        return {
          ...m,
          status: "CONCILIADO" as const,
          exportedToMassFile: true,
          exportedAt: todayIso(),
        };
      });
      return {
        ...prev,
        resolvedSignatures: nextResolved,
        bankMovements: nextMovs,
        auditLog: [
          {
            id: makeId("aud"),
            timestamp: new Date().toISOString(),
            modulo: "Exportador Masivo",
            accion: `Lote ${format.toUpperCase()}`,
            detalle: `${massRows.length} pagos exportados y marcados como digitados.`,
          },
          ...prev.auditLog,
        ],
      };
    });
  };

  const handleProcessReceipt = async () => {
    if (!receiptText.trim()) return;
    const montoMatch = receiptText.match(/\$?\s*([\d.]{4,12})/);
    const monto = montoMatch ? Number(montoMatch[1].replace(/\./g, "")) || 0 : 0;
    const rut = extractRutFromText(receiptText);
    const detectedUnits = parseUnitsFromText(receiptText, state.units);
    const draft: ReceiptDraft = {
      id: makeId("rcp"),
      rawText: receiptText.trim(),
      fecha: todayIso(),
      monto,
      pagador: receiptText.split("\n")[0]?.slice(0, 50) || "Comprobante",
      rut,
      detectedUnitCodes: detectedUnits.map((u) => u.codigo),
      processed: false,
      createdAt: new Date().toISOString(),
    };
    setReceiptText("");
    await updateState((prev) => ({
      ...prev,
      receiptDrafts: [draft, ...prev.receiptDrafts],
    }));
  };

  const singleUnitApprovable = useMemo(
    () =>
      queues.aprobar.filter(
        (m) => m.matchedUnitId && (!m.suggestedUnitIds || m.suggestedUnitIds.length === 1)
      ),
    [queues.aprobar]
  );

  const handleTrainHistory = async () => {
    setTrainingBusy(true);
    try {
      let captured: HistoryTrainingResult | null = null;
      await updateState((prev) => {
        const res = trainDictionaryFromHistory(prev);
        captured = res.stats;
        return res.nextState;
      });
      if (captured) setTrainingBanner(captured);
    } finally {
      setTrainingBusy(false);
    }
  };

  const handleBulkApproveSingleUnits = async () => {
    if (singleUnitApprovable.length === 0) return;
    await updateState((prev) => {
      let nextDict = [...prev.payerDictionary];
      let nextResolved = { ...prev.resolvedSignatures };
      const toApproveIds = new Set<string>();
      const localUnitMap = new Map(prev.units.map((u) => [u.id, u]));

      for (const m of prev.bankMovements) {
        if (
          m.status === "APROBAR_DICCIONARIO" &&
          m.matchedUnitId &&
          (!m.suggestedUnitIds || m.suggestedUnitIds.length === 1)
        ) {
          const u = localUnitMap.get(m.matchedUnitId);
          if (!u) continue;
          toApproveIds.add(m.id);
          nextDict = learnPayerInDictionary(nextDict, m, [u]);
          nextResolved = rememberResolvedSignature(
            nextResolved,
            m,
            "DIGITAR_PLATAFORMA",
            [u],
            false,
            `Aprobado masivo -> ${u.codigo}`
          );
        }
      }

      return {
        ...prev,
        payerDictionary: nextDict,
        resolvedSignatures: nextResolved,
        bankMovements: prev.bankMovements.map((m) => {
          if (!toApproveIds.has(m.id)) return m;
          const u = m.matchedUnitId ? localUnitMap.get(m.matchedUnitId) : undefined;
          return {
            ...m,
            status: "DIGITAR_PLATAFORMA",
            matchedUnitCode: u?.codigo || m.matchedUnitCode,
            nota: `Aprobado masivo -> ${u?.codigo || ""}`,
          };
        }),
        auditLog: [
          {
            id: makeId("aud"),
            timestamp: new Date().toISOString(),
            modulo: "Conciliación",
            accion: "Aprobación Masiva 1-Unidad",
            detalle: `${toApproveIds.size} transferencias identificadas pasaron a Digitar en Kastor.`,
          },
          ...prev.auditLog,
        ],
      };
    });
  };

  const filteredDict = useMemo(() => {
    const q = normalizeText(dictSearch);
    if (!q) return state.payerDictionary;
    return state.payerDictionary.filter((d) =>
      normalizeText(`${d.nombreTitular} ${d.rut} ${d.unitCodes.join(" ")}`).includes(q)
    );
  }, [dictSearch, state.payerDictionary]);

  const getOriginBadge = (m: BankMovement): { label: string; className: string } | null => {
    const r = (m.suggestionReason || "").toLowerCase();
    if (!r) return null;
    if (r.includes("multipropiedad")) {
      return { label: "Multipropiedad", className: "bg-purple-100 text-purple-800" };
    }
    if (r.includes("histórico") || r.includes("historico") || r.includes("diccionario")) {
      return { label: "RUT / Diccionario histórico", className: "bg-emerald-100 text-[#003F2D]" };
    }
    if (r.includes("unidad detectada") || r.includes("nómina")) {
      return { label: "Glosa / Nómina", className: "bg-sky-100 text-sky-800" };
    }
    if (r.includes("propietario") || r.includes("arrendatario") || r.includes("rut coincide")) {
      return { label: "Propietario / Arrendatario", className: "bg-indigo-100 text-indigo-800" };
    }
    if (r.includes("pista de monto")) {
      return { label: "Pista monto ±$50", className: "bg-amber-100 text-amber-800" };
    }
    return null;
  };

  const renderMovementCard = (m: BankMovement) => {
    const suggestedUnits = (m.suggestedUnitIds || [])
      .map((id) => unitMap.get(id))
      .filter((u): u is UnitRecord => Boolean(u));
    const selectedManualId = manualAssign[m.id] || suggestedUnits[0]?.id || "";
    const selectedManualUnit = unitMap.get(selectedManualId);
    const originBadge = getOriginBadge(m);
    const displayUnits =
      m.matchedUnitCode || suggestedUnits.map((u) => u.codigo).join(" + ");

    return (
      <div key={m.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
                {formatDateCl(m.fecha)}
              </span>
              {m.documento && (
                <span className="text-[11px] text-slate-400 tabular-nums">Doc. {m.documento}</span>
              )}
              {m.rutDetectado && (
                <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-[#003F2D] tabular-nums">
                  RUT {m.rutDetectado}
                </span>
              )}
              {m.bancoOrigen && (
                <span className="text-[11px] text-slate-500">{m.bancoOrigen}</span>
              )}
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  m.status === "CONCILIADO"
                    ? "bg-emerald-100 text-[#003F2D]"
                    : m.status === "DIGITAR_PLATAFORMA"
                    ? "bg-sky-100 text-sky-800"
                    : m.status === "APROBAR_DICCIONARIO"
                    ? "bg-amber-100 text-amber-800"
                    : m.status === "HUERFANO"
                    ? "bg-rose-100 text-rose-700"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {m.status}
              </span>
              {originBadge && (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${originBadge.className}`}>
                  {originBadge.label}
                </span>
              )}
            </div>

            <div className="mt-1.5 text-sm font-bold text-slate-900">
              {m.nombreDetectado || m.descripcion.slice(0, 65)}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{m.descripcion}</p>
            {(m.suggestionReason || m.nota) && (
              <p className="mt-1 text-xs font-medium text-[#003F2D]">
                {m.suggestionReason || m.nota}
              </p>
            )}
          </div>

          <div className="text-right">
            <div className="text-lg font-extrabold text-[#003F2D] tabular-nums">
              {formatClp(m.abono)}
            </div>
            {displayUnits && (
              <div className="mt-0.5 inline-block rounded bg-emerald-50 px-2 py-0.5 text-xs font-bold text-[#003F2D]">
                {displayUnits}
              </div>
            )}
          </div>
        </div>

        {(m.status === "APROBAR_DICCIONARIO" || m.status === "HUERFANO") && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            {suggestedUnits.length > 1 ? (
              <button
                type="button"
                onClick={() => setSplitTargetId(splitTargetId === m.id ? null : m.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#003F2D]"
              >
                <Split className="h-3.5 w-3.5" />
                Dividir Multipropiedad ({suggestedUnits.length} unidades)
              </button>
            ) : (
              <>
                <select
                  value={selectedManualId}
                  onChange={(e) => setManualAssign((p) => ({ ...p, [m.id]: e.target.value }))}
                  className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="">Seleccionar unidad...</option>
                  {state.units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.codigo} — {u.propietarioNombre || "Sin nombre"} (Saldo{" "}
                      {formatClp(u.saldoPendiente)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedManualUnit}
                  onClick={() => selectedManualUnit && void handleAssign1Click(m, selectedManualUnit)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#00A651] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#003F2D] disabled:bg-slate-300"
                >
                  <Check className="h-3.5 w-3.5" />
                  Aprobar 1-Clic y Aprender
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setSplitTargetId(splitTargetId === m.id ? null : m.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Split className="h-3.5 w-3.5" />
              Dividir 1 → N
            </button>

            <button
              type="button"
              onClick={() => void handleMarkNoGgcc(m, "Ingreso No-GGCC")}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Marcar No-GGCC
            </button>
          </div>
        )}

        {splitTargetId === m.id && (
          <MultiUnitSplitBox
            movement={m}
            units={state.units}
            onCancel={() => setSplitTargetId(null)}
            onConfirmSplit={(allocs) => void handleConfirmSplit(m, allocs)}
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Conciliación Bancaria 1-Clic & Multipropiedad
          </h1>
          <p className="text-sm text-slate-500">
            Memoria permanente FIFO para cartolas móviles de ~45 días (
            <strong className="tabular-nums">
              {Object.keys(state.resolvedSignatures).length}
            </strong>{" "}
            firmas recordadas en memoria permanente).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {identificationKpi.total > 0 && (
            <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-[#003F2D] tabular-nums">
              Identificados: {identificationKpi.identified}/{identificationKpi.total} ({identificationKpi.pct}%)
            </span>
          )}
          <button
            type="button"
            disabled={trainingBusy || state.payments.length === 0 || state.bankMovements.length === 0}
            onClick={() => void handleTrainHistory()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#003F2D] px-3.5 py-2 text-xs font-bold text-white shadow hover:bg-[#012A2D] disabled:bg-slate-300"
            title="Cruza pagos históricos de Kastor contra tus cartolas BICE para aprender RUTs y multipropiedad automáticamente"
          >
            <Sparkles className="h-4 w-4 text-[#00A651]" />
            {trainingBusy ? "Entrenando..." : "Auto-entrenar desde historial"}
          </button>
        </div>
      </div>

      {trainingBanner && (
        <div className="rounded-xl border border-[#00A651]/40 bg-emerald-50 p-4 text-xs text-[#003F2D]">
          <strong>Auto-entrenamiento aplicado:</strong> {trainingBanner.totalPaired} de{" "}
          {trainingBanner.directCreditsAnalyzed} transferencias directas emparejadas (
          {trainingBanner.pairedExact1to1} 1-a-1 ·{" "}
          {trainingBanner.pairedMulti2 + trainingBanner.pairedMulti3} multipropiedad).{" "}
          <strong>{trainingBanner.uniqueRutsLearned} RUTs</strong> y{" "}
          <strong>{trainingBanner.multiUnitPayersLearned} pagadores multipropiedad</strong> en
          Diccionario ({trainingBanner.dictionaryTotalAfter} totales). Nuevos resueltos:{" "}
          <strong>{trainingBanner.movementsNewlyIdentified}</strong>.
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            ["COLAS", `Colas 1-Clic (${queues.aprobar.length + queues.huerfanos.length + queues.digitar.length})`],
            ["MULTIPAGOS", `Multi-Pagos (${multiPagos.multipropiedad.length + multiPagos.fraccionados.length})`],
            ["EXPORTADOR", `Exportador Masivo (${massRows.length})`],
            ["DICCIONARIO", `Diccionario Maestro (${state.payerDictionary.length})`],
            ["COMPROBANTES", `Bandeja Comprobantes (${state.receiptDrafts.length})`],
          ] as [TabId, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              tab === id
                ? "bg-[#003F2D] text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: COLAS 1-CLIC */}
      {tab === "COLAS" && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {[
              ["PENDIENTES", `Pendientes (${queues.aprobar.length + queues.huerfanos.length})`],
              ["DIGITAR", `Digitar en ${state.buildingProfile.plataformaFinanciera} (${queues.digitar.length})`],
              ["OTROS", `Conciliados / Pasarela / Históricos (${queues.otros.length})`],
            ].map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  statusFilter === k
                    ? "bg-[#00A651] text-white"
                    : "bg-white text-slate-600 ring-1 ring-slate-200"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {statusFilter === "PENDIENTES" && (
            <div className="space-y-4">
              {queues.aprobar.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-[#003F2D]">
                      1. Aprobar en Diccionario / Glosa ({queues.aprobar.length})
                    </h2>
                    {singleUnitApprovable.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleBulkApproveSingleUnits()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#003F2D]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Aprobar todos los de 1 unidad ({singleUnitApprovable.length})
                      </button>
                    )}
                  </div>
                  {queues.aprobar.map(renderMovementCard)}
                </div>
              )}
              {queues.huerfanos.length > 0 && (
                <div className="space-y-2.5">
                  <h2 className="text-sm font-bold text-rose-700">
                    2. Abonos Huérfanos con Pistas de Monto ±$50 ({queues.huerfanos.length})
                  </h2>
                  {queues.huerfanos.map(renderMovementCard)}
                </div>
              )}
              {queues.aprobar.length === 0 && queues.huerfanos.length === 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-8 text-center text-sm text-[#003F2D]">
                  <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-[#00A651]" />
                  No hay abonos pendientes de identificar en la cartola actual.
                </div>
              )}
            </div>
          )}

          {statusFilter === "DIGITAR" && (
            <div className="space-y-2.5">
              {queues.digitar.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                  No hay abonos en cola para digitar.
                </div>
              ) : (
                queues.digitar.map(renderMovementCard)
              )}
            </div>
          )}

          {statusFilter === "OTROS" && (
            <div className="space-y-2.5">
              {queues.otros.slice(0, 60).map(renderMovementCard)}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MULTI-PAGOS */}
      {tab === "MULTIPAGOS" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">
              Multipropiedad (1 transferencia → N unidades)
            </h2>
            <p className="text-xs text-slate-500">
              Abonos donde el asunto o glosa contiene múltiples códigos de unidad (incluso pegados sin espacio).
            </p>
            <div className="mt-4 space-y-3">
              {multiPagos.multipropiedad.length === 0 ? (
                <div className="text-xs text-slate-400">Sin transferencias multipropiedad pendientes.</div>
              ) : (
                multiPagos.multipropiedad.map((m) => (
                  <div key={m.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {m.nombreDetectado || m.descripcion.slice(0, 50)} —{" "}
                          <span className="tabular-nums text-[#003F2D]">{formatClp(m.abono)}</span>
                        </div>
                        <div className="text-xs text-slate-500">{m.descripcion}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSplitTargetId(splitTargetId === m.id ? null : m.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#00A651] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#003F2D]"
                      >
                        <Split className="h-3.5 w-3.5" />
                        Dividir ahora
                      </button>
                    </div>
                    {splitTargetId === m.id && (
                      <MultiUnitSplitBox
                        movement={m}
                        units={state.units}
                        onCancel={() => setSplitTargetId(null)}
                        onConfirmSplit={(allocs) => void handleConfirmSplit(m, allocs)}
                      />
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">
              Pagos Fraccionados (N transferencias → 1 unidad)
            </h2>
            <div className="mt-3 space-y-2">
              {multiPagos.fraccionados.length === 0 ? (
                <div className="text-xs text-slate-400">No se detectaron pagos fraccionados en el período.</div>
              ) : (
                multiPagos.fraccionados.map((grp, i) => (
                  <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between font-bold text-slate-900">
                      <span>{grp.unit?.codigo || "Unidad"}</span>
                      <span className="tabular-nums text-[#003F2D]">
                        {grp.movements.length} abonos · Total {formatClp(grp.total)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: EXPORTADOR MASIVO */}
      {tab === "EXPORTADOR" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Exportador Masivo (Plantilla 7 columnas · {state.buildingProfile.plataformaFinanciera})
              </h2>
              <p className="text-xs text-slate-500">
                Al exportar, el lote completo se marca automáticamente como digitado en SQLite y memoria 45d (anti-duplicados).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-slate-600">Folio inicial:</label>
              <input
                type="number"
                value={folioStart}
                onChange={(e) => setFolioStart(Number(e.target.value) || 1)}
                className="w-24 rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
              />
              <button
                type="button"
                disabled={massRows.length === 0}
                onClick={() => void handleExportAndMarkBatch("xlsx")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#003F2D] disabled:bg-slate-300"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Exportar .xlsx y Marcar Lote
              </button>
              <button
                type="button"
                disabled={massRows.length === 0}
                onClick={() => void handleExportAndMarkBatch("csv")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                Exportar .csv
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Folio</th>
                  <th className="px-3 py-2">Propiedad</th>
                  <th className="px-3 py-2 text-right">Monto a pagar</th>
                  <th className="px-3 py-2">Fecha pago</th>
                  <th className="px-3 py-2">Medio</th>
                  <th className="px-3 py-2">N° Documento</th>
                  <th className="px-3 py-2">Comentarios</th>
                </tr>
              </thead>
              <tbody>
                {massRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                      No hay abonos pendientes de exportar. Aprueba abonos en la cola 1-Clic para verlos aquí.
                    </td>
                  </tr>
                ) : (
                  massRows.map((r) => (
                    <tr key={r.movementId} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-semibold tabular-nums">{r.folio}</td>
                      <td className="px-3 py-2 font-bold text-[#003F2D]">{r.propiedad}</td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">
                        {formatClp(r.monto)}
                      </td>
                      <td className="px-3 py-2 tabular-nums">{r.fechaPago}</td>
                      <td className="px-3 py-2">{r.medioPago}</td>
                      <td className="px-3 py-2 tabular-nums">{r.numeroDocumento}</td>
                      <td className="max-w-[260px] truncate px-3 py-2 text-slate-500">
                        {r.comentarios}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: DICCIONARIO MAESTRO */}
      {tab === "DICCIONARIO" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-[#00A651]" />
              <h2 className="text-base font-bold text-slate-900">Diccionario Maestro de Pagadores</h2>
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={dictSearch}
                onChange={(e) => setDictSearch(e.target.value)}
                placeholder="Buscar por nombre, RUT o unidad..."
                className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Pagador / Titular</th>
                  <th className="px-3 py-2">RUT</th>
                  <th className="px-3 py-2">Banco</th>
                  <th className="px-3 py-2">Unidades Asignadas</th>
                  <th className="px-3 py-2">Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredDict.map((d: PayerDictionaryEntry) => (
                  <tr key={d.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-semibold">{d.nombreTitular}</td>
                    <td className="px-3 py-2 tabular-nums">{d.rut || "—"}</td>
                    <td className="px-3 py-2">{d.bancoOrigen || "—"}</td>
                    <td className="px-3 py-2 font-bold text-[#003F2D]">
                      {d.unitCodes.join(", ")}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          void updateState((prev) => ({
                            ...prev,
                            payerDictionary: prev.payerDictionary.filter((x) => x.id !== d.id),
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
      )}

      {/* TAB 5: BANDEJA COMPROBANTES */}
      {tab === "COMPROBANTES" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <Inbox className="h-5 w-5 text-[#00A651]" />
            <h2 className="text-base font-bold text-slate-900">
              Bandeja de Comprobantes de Transferencia
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Pega el texto de un comprobante recibido por correo o WhatsApp para extraer monto, RUT y unidades (incluso múltiples unidades sin espacio).
          </p>

          <textarea
            rows={4}
            value={receiptText}
            onChange={(e) => setReceiptText(e.target.value)}
            placeholder="Ejemplo: Transferencia de True Nutrition SpA RUT 77.285.134-0 por $244.513 pago 507A501A..."
            className="mt-3 w-full rounded-lg border border-slate-300 p-3 text-xs"
          />
          <button
            type="button"
            onClick={() => void handleProcessReceipt()}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#003F2D] px-4 py-2 text-xs font-bold text-white hover:bg-[#012A2D]"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Extraer y guardar en bandeja
          </button>

          <div className="mt-4 space-y-2">
            {state.receiptDrafts.map((r) => (
              <div key={r.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {r.pagador} · Monto {formatClp(r.monto)} {r.rut ? `· RUT ${r.rut}` : ""}
                  </span>
                  <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-[#003F2D]">
                    Unidades:{" "}
                    {r.detectedUnitCodes.length > 0 ? r.detectedUnitCodes.join(", ") : "Por asignar"}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">{r.rawText}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
