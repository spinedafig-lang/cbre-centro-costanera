"use client";

import React, { useMemo, useState } from "react";
import {
  Camera,
  Check,
  ClipboardCheck,
  Mic,
  Plus,
  Printer,
  Wrench,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { addDaysIso, formatDateCl, makeId, todayIso } from "@/lib/format";
import { uploadLocalFile } from "@/lib/upload-client";
import { DriveImage } from "@/components/DriveMedia";
import { isDailyCriticalEquipment } from "@/lib/costanera-equipment";
import { InspectionRound, RoundItemResult, RoundItemStatus, WorkOrderItem } from "@/types/domain";

const CHIP_STYLE: Record<RoundItemStatus, string> = {
  PENDIENTE: "border-slate-300 bg-white text-slate-700",
  CONFORME: "border-emerald-300 bg-emerald-50 text-[#003F2D]",
  OBSERVACION: "border-amber-300 bg-amber-50 text-amber-800",
  URGENTE: "border-rose-400 bg-rose-50 text-rose-700",
};

const CHIP_ICON: Record<RoundItemStatus, string> = {
  PENDIENTE: "○",
  CONFORME: "✓",
  OBSERVACION: "!",
  URGENTE: "‼",
};

export default function RondasPage() {
  const { state, updateState } = useAppState();
  const today = todayIso();
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [listening, setListening] = useState(false);

  const activeRound = useMemo(() => {
    if (selectedRoundId) {
      return state.rounds.find((r) => r.id === selectedRoundId) || state.rounds[0] || null;
    }
    return state.rounds.find((r) => r.fecha === today) || state.rounds[0] || null;
  }, [state.rounds, selectedRoundId, today]);

  const dailyEquipmentCount = useMemo(
    () => state.equipment.filter(isDailyCriticalEquipment).length,
    [state.equipment]
  );

  const handleStartRound = async (mode: "DIARIA" | "COMPLETA") => {
    const sourceList =
      mode === "DIARIA"
        ? state.equipment.filter(isDailyCriticalEquipment)
        : state.equipment;
    const effectiveList = sourceList.length > 0 ? sourceList : state.equipment;

    const items: RoundItemResult[] =
      effectiveList.length > 0
        ? effectiveList.map((eq) => ({
            equipmentId: eq.id,
            equipmentName: eq.nombre,
            ubicacion: eq.ubicacion,
            status: "PENDIENTE",
            observacion: "",
            fotos: [],
            updatedAt: "",
          }))
        : [
            {
              equipmentId: "gen_hall",
              equipmentName: "Hall Principal y Conserjería",
              ubicacion: "Piso 1",
              status: "PENDIENTE",
              observacion: "",
              fotos: [],
              updatedAt: "",
            },
            {
              equipmentId: "gen_sub",
              equipmentName: "Subterráneos y Salas Técnicas",
              ubicacion: "Subterráneo",
              status: "PENDIENTE",
              observacion: "",
              fotos: [],
              updatedAt: "",
            },
          ];

    const rnd: InspectionRound = {
      id: makeId("rnd"),
      fecha: today,
      horaInicio: new Date().toTimeString().slice(0, 5),
      horaFin: "",
      inspector: state.buildingProfile.responsableCbreNombre || "CBRE",
      estadoGeneral: "EN_CURSO",
      items,
      resumen: mode === "DIARIA" ? "Ronda Diaria Operativa" : "Ronda Completa",
    };

    await updateState((prev) => ({ ...prev, rounds: [rnd, ...prev.rounds] }));
    setSelectedRoundId(rnd.id);
    setActiveIdx(0);
  };

  const updateRoundItem = async (
    round: InspectionRound,
    idx: number,
    patch: Partial<RoundItemResult>,
    autoAdvance = false,
    autoCreateOt = false
  ) => {
    const targetItem = round.items[idx];
    if (!targetItem) return;

    const updatedItem: RoundItemResult = {
      ...targetItem,
      ...patch,
      updatedAt: new Date().toISOString(),
    };

    const nextItems = round.items.map((it, i) => (i === idx ? updatedItem : it));
    const allReviewed = nextItems.every((i) => i.status !== "PENDIENTE");

    let newOt: WorkOrderItem | null = null;
    if (autoCreateOt && (updatedItem.status === "OBSERVACION" || updatedItem.status === "URGENTE")) {
      newOt = {
        id: makeId("ot"),
        titulo: `Hallazgo en Ronda: ${updatedItem.equipmentName}`,
        descripcion:
          updatedItem.observacion || `Hallazgo ${updatedItem.status} detectado en ronda ${round.fecha}.`,
        equipmentId: updatedItem.equipmentId,
        equipmentName: updatedItem.equipmentName,
        prioridad: updatedItem.status === "URGENTE" ? "URGENTE" : "ALTA",
        estado: "ABIERTA",
        responsable: "CBRE / Mantenedor",
        fechaCreacion: today,
        fechaLimite: addDaysIso(today, updatedItem.status === "URGENTE" ? 1 : 5),
        origenRoundId: round.id,
      };
    }

    await updateState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r) =>
        r.id === round.id
          ? {
              ...r,
              items: nextItems,
              estadoGeneral: allReviewed ? "COMPLETADA" : "EN_CURSO",
              horaFin: allReviewed && !r.horaFin ? new Date().toTimeString().slice(0, 5) : r.horaFin,
            }
          : r
      ),
      workOrders: newOt ? [newOt, ...prev.workOrders] : prev.workOrders,
    }));

    if (autoAdvance) {
      const nextPending = nextItems.findIndex((it, i) => i > idx && it.status === "PENDIENTE");
      const anyPending = nextItems.findIndex((it) => it.status === "PENDIENTE");
      if (nextPending >= 0) setActiveIdx(nextPending);
      else if (anyPending >= 0) setActiveIdx(anyPending);
    }
  };

  const handlePhotoUpload = async (round: InspectionRound, idx: number, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const urls: string[] = [];
    for (const f of Array.from(files)) {
      const res = await uploadLocalFile(f, "rondas", round.fecha);
      urls.push(res.url);
    }
    const existing = round.items[idx]?.fotos || [];
    await updateRoundItem(round, idx, { fotos: [...existing, ...urls] });
  };

  const handleVoiceDictation = (round: InspectionRound, idx: number) => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        start: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = "es-CL";
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      if (transcript) {
        const cur = round.items[idx]?.observacion || "";
        void updateRoundItem(round, idx, {
          observacion: cur ? `${cur} ${transcript}` : transcript,
        });
      }
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const reviewedCount = activeRound
    ? activeRound.items.filter((i) => i.status !== "PENDIENTE").length
    : 0;
  const totalCount = activeRound ? activeRound.items.length : 0;
  const progressPct = totalCount > 0 ? Math.round((reviewedCount / totalCount) * 100) : 0;
  const currentItem = activeRound?.items[activeIdx] || null;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Rondas Operativas en Terreno (Visual + Fotos + PDF)
          </h1>
          <p className="text-sm text-slate-500">
            Recorrido táctil 1-toque con auto-avance, dictado por voz (es-CL), fotos comprimidas en{" "}
            <code>data/uploads/rondas/</code> y creación automática de Órdenes de Trabajo.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleStartRound("DIARIA")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#003F2D]"
          >
            <Plus className="h-4 w-4" />
            Ronda Diaria Operativa ({dailyEquipmentCount})
          </button>
          <button
            type="button"
            onClick={() => void handleStartRound("COMPLETA")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            Ronda Completa ({state.equipment.length})
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#003F2D] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#012A2D]"
          >
            <Printer className="h-4 w-4" />
            Informe Ronda PDF
          </button>
        </div>
      </div>

      {/* Round Selector */}
      {state.rounds.length > 0 && (
        <div className="no-print flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Rondas:</span>
          {state.rounds.slice(0, 8).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setSelectedRoundId(r.id);
                setActiveIdx(0);
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                activeRound?.id === r.id
                  ? "bg-[#003F2D] text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200"
              }`}
            >
              {formatDateCl(r.fecha)} · {r.horaInicio}{" "}
              {r.resumen ? `· ${r.resumen.includes("Diaria") ? "Diaria" : "Completa"}` : ""} (
              {r.estadoGeneral})
            </button>
          ))}
        </div>
      )}

      {!activeRound ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No hay rondas iniciadas aún. Presiona <strong>Nueva Ronda Hoy</strong> para comenzar el recorrido.
        </div>
      ) : (
        <>
          {/* Progress Bar & Interactive Chips */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <ClipboardCheck className="h-4 w-4 text-[#00A651]" />
                Ronda {formatDateCl(activeRound.fecha)} · Inspector: {activeRound.inspector}
              </div>
              <span className="font-bold text-[#003F2D] tabular-nums">
                Revisados {reviewedCount} de {totalCount} ({progressPct}%)
              </span>
            </div>

            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-[#00A651] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Interactive Chips */}
            <div className="no-print mt-4 flex flex-wrap gap-2">
              {activeRound.items.map((it, idx) => (
                <button
                  key={it.equipmentId}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    CHIP_STYLE[it.status]
                  } ${idx === activeIdx ? "ring-2 ring-[#003F2D]" : ""}`}
                >
                  <span className="mr-1.5 font-bold">{CHIP_ICON[it.status]}</span>
                  {it.equipmentName}
                </button>
              ))}
            </div>
          </div>

          {/* Active Inspection Card */}
          {currentItem && (
            <div className="no-print rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase text-[#00A651]">
                    Punto {activeIdx + 1} de {totalCount} · {currentItem.ubicacion}
                  </div>
                  <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                    {currentItem.equipmentName}
                  </h2>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void updateRoundItem(activeRound, activeIdx, { status: "CONFORME" }, true)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-4 py-2 text-xs font-bold text-white hover:bg-[#003F2D]"
                  >
                    <Check className="h-4 w-4" />
                    Todo OK (Auto-avanza)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void updateRoundItem(
                        activeRound,
                        activeIdx,
                        { status: "OBSERVACION" },
                        false,
                        true
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-white hover:bg-amber-600"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    ! Observación + Crear OT
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void updateRoundItem(activeRound, activeIdx, { status: "URGENTE" }, false, true)
                    }
                    className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    ‼ Urgente + Crear OT
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={currentItem.observacion}
                    onChange={(e) =>
                      void updateRoundItem(activeRound, activeIdx, { observacion: e.target.value })
                    }
                    placeholder="Observaciones del punto revisado..."
                    className="flex-1 rounded-lg border border-slate-300 p-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleVoiceDictation(activeRound, activeIdx)}
                    className={`rounded-lg border px-3 text-xs font-semibold ${
                      listening
                        ? "border-rose-400 bg-rose-50 text-rose-700"
                        : "border-slate-300 bg-white text-slate-700"
                    }`}
                    title="Dictado por voz (es-CL)"
                  >
                    <Mic className="mx-auto h-4 w-4" />
                    {listening ? "Oyendo..." : "Voz"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <Camera className="h-4 w-4 text-[#00A651]" />
                    Adjuntar Fotos (Comprimidas en disco)
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={(e) => {
                        void handlePhotoUpload(activeRound, activeIdx, e.target.files);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {currentItem.fotos.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {currentItem.fotos.map((url, i) => (
                      <DriveImage
                        key={i}
                        src={url}
                        alt="Evidencia ronda"
                        className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Printable Round Summary for PDF */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="border-b border-slate-200 pb-2">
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
              <h3 className="text-base font-bold text-slate-900">
                Informe de Ronda Operativa — {formatDateCl(activeRound.fecha)}
              </h3>
            </div>
            <table className="mt-3 w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Espacio / Equipo</th>
                  <th className="px-3 py-2">Ubicación</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2">Observación</th>
                  <th className="px-3 py-2">Fotos</th>
                </tr>
              </thead>
              <tbody>
                {activeRound.items.map((it) => (
                  <tr key={it.equipmentId} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-bold">{it.equipmentName}</td>
                    <td className="px-3 py-2 text-slate-500">{it.ubicacion}</td>
                    <td className="px-3 py-2 font-semibold">{it.status}</td>
                    <td className="px-3 py-2">{it.observacion || "—"}</td>
                    <td className="px-3 py-2 tabular-nums">{it.fotos.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
