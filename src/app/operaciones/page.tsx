"use client";

import React, { useState } from "react";
import {
  Camera,
  CheckCircle2,
  FileText,
  Package,
  Plus,
  Ticket,
  Wrench,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import {
  addDaysIso,
  daysBetween,
  formatClp,
  formatDateCl,
  makeId,
  todayIso,
} from "@/lib/format";
import { uploadLocalFile } from "@/lib/upload-client";
import { DriveFileLink, DriveImage } from "@/components/DriveMedia";
import {
  InventoryItem,
  PriorityLevel,
  QuoteItem,
  TicketItem,
  WorkOrderItem,
} from "@/types/domain";

type OpTab = "TICKETS" | "OT" | "COTIZACIONES" | "BODEGA";

export default function OperacionesPage() {
  const { state, updateState } = useAppState();
  const [tab, setTab] = useState<OpTab>("TICKETS");
  const today = todayIso();

  // Ticket Form
  const [tTitle, setTTitle] = useState("");
  const [tLoc, setTLoc] = useState("");
  const [tCat, setTCat] = useState("Eléctrico");
  const [tPrio, setTPrio] = useState<PriorityLevel>("MEDIA");
  const [tDesc, setTDesc] = useState("");
  const [tFiles, setTFiles] = useState<FileList | null>(null);

  // OT Form
  const [otTitle, setOtTitle] = useState("");
  const [otPrio, setOtPrio] = useState<PriorityLevel>("ALTA");
  const [otResp, setOtResp] = useState("");

  // Quote Form
  const [qProv, setQProv] = useState("");
  const [qDesc, setQDesc] = useState("");
  const [qMonto, setQMonto] = useState("");
  const [qFile, setQFile] = useState<File | null>(null);

  // Inventory Form
  const [iName, setIName] = useState("");
  const [iCat, setICat] = useState("Aseo");
  const [iStock, setIStock] = useState("5");
  const [iMin, setIMin] = useState("3");

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    const fotosAntes: string[] = [];
    if (tFiles) {
      for (const f of Array.from(tFiles)) {
        const up = await uploadLocalFile(f, "tickets");
        fotosAntes.push(up.url);
      }
    }
    const item: TicketItem = {
      id: makeId("tck"),
      titulo: tTitle.trim(),
      descripcion: tDesc.trim(),
      ubicacion: tLoc.trim() || "Áreas Comunes",
      categoria: tCat,
      prioridad: tPrio,
      estado: "ABIERTO",
      fechaCreacion: today,
      fotosAntes,
      fotosDespues: [],
    };
    setTTitle("");
    setTLoc("");
    setTDesc("");
    setTFiles(null);
    await updateState((prev) => ({ ...prev, tickets: [item, ...prev.tickets] }));
  };

  const handleResolveTicket = async (t: TicketItem, afterFiles: FileList | null) => {
    const fotosDespues = [...t.fotosDespues];
    if (afterFiles) {
      for (const f of Array.from(afterFiles)) {
        const up = await uploadLocalFile(f, "tickets");
        fotosDespues.push(up.url);
      }
    }
    await updateState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((x) =>
        x.id === t.id
          ? {
              ...x,
              estado: "RESUELTO",
              fechaResolucion: today,
              solucion: x.solucion || "Resuelto en terreno.",
              fotosDespues,
            }
          : x
      ),
    }));
  };

  const handleCreateOt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otTitle.trim()) return;
    const item: WorkOrderItem = {
      id: makeId("ot"),
      titulo: otTitle.trim(),
      descripcion: "",
      prioridad: otPrio,
      estado: "ABIERTA",
      responsable: otResp.trim() || "CBRE / Mantenedor",
      fechaCreacion: today,
      fechaLimite: addDaysIso(today, 5),
    };
    setOtTitle("");
    setOtResp("");
    await updateState((prev) => ({ ...prev, workOrders: [item, ...prev.workOrders] }));
  };

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qProv.trim()) return;
    let archivoUrl = "";
    let archivoNombre = "";
    if (qFile) {
      const up = await uploadLocalFile(qFile, "cotizaciones");
      archivoUrl = up.url;
      archivoNombre = up.fileName;
    }
    const item: QuoteItem = {
      id: makeId("qt"),
      proveedor: qProv.trim(),
      descripcion: qDesc.trim(),
      montoClp: Number(qMonto) || 0,
      fecha: today,
      estado: "PENDIENTE",
      archivoUrl: archivoUrl || undefined,
      archivoNombre: archivoNombre || undefined,
    };
    setQProv("");
    setQDesc("");
    setQMonto("");
    setQFile(null);
    await updateState((prev) => ({ ...prev, quotes: [item, ...prev.quotes] }));
  };

  const handleCreateInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!iName.trim()) return;
    const item: InventoryItem = {
      id: makeId("inv"),
      nombre: iName.trim(),
      categoria: iCat,
      unidadMedida: "Unidades",
      stockActual: Number(iStock) || 0,
      stockMinimo: Number(iMin) || 2,
      ubicacion: "Bodega -1",
      ultimaActualizacion: today,
    };
    setIName("");
    await updateState((prev) => ({ ...prev, inventory: [item, ...prev.inventory] }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Tickets (SLA), Órdenes de Trabajo, Cotizaciones & Bodega
        </h1>
        <p className="text-sm text-slate-500">
          Fotos antes/después en <code>data/uploads/tickets/</code>, cotizaciones PDF en{" "}
          <code>data/uploads/cotizaciones/</code> e inventario con alertas de stock mínimo.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            ["TICKETS", `Tickets SLA (${state.tickets.length})`],
            ["OT", `Órdenes de Trabajo (${state.workOrders.length})`],
            ["COTIZACIONES", `Cotizaciones (${state.quotes.length})`],
            ["BODEGA", `Bodega / Insumos (${state.inventory.length})`],
          ] as [OpTab, string][]
        ).map(([id, label]) => (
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
            {label}
          </button>
        ))}
      </div>

      {/* TICKETS */}
      {tab === "TICKETS" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateTicket} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3 text-xs">
            <input
              value={tTitle}
              onChange={(e) => setTTitle(e.target.value)}
              placeholder="Título de la incidencia"
              required
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              value={tLoc}
              onChange={(e) => setTLoc(e.target.value)}
              placeholder="Ubicación (ej. Piso 5 Torre A)"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <select
              value={tPrio}
              onChange={(e) => setTPrio(e.target.value as PriorityLevel)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="BAJA">Baja</option>
              <option value="MEDIA">Media</option>
              <option value="ALTA">Alta</option>
              <option value="URGENTE">Urgente</option>
            </select>
            <input
              value={tDesc}
              onChange={(e) => setTDesc(e.target.value)}
              placeholder="Detalle técnico..."
              className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2"
            />
            <div className="flex items-center gap-2">
              <label className="flex-1 cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-center font-semibold">
                <Camera className="mr-1 inline h-3.5 w-3.5" /> Fotos Antes
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => setTFiles(e.target.files)}
                  className="hidden"
                />
              </label>
              <button type="submit" className="rounded-lg bg-[#00A651] px-4 py-2 font-bold text-white">
                Crear
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {state.tickets.map((t) => {
              const ageDays = Math.max(0, daysBetween(t.fechaCreacion, today));
              const slaBadge =
                t.estado === "RESUELTO"
                  ? "bg-emerald-100 text-[#003F2D]"
                  : ageDays >= 7
                  ? "bg-rose-100 text-rose-700"
                  : ageDays >= 3
                  ? "bg-amber-100 text-amber-800"
                  : "bg-sky-100 text-sky-800";

              return (
                <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${slaBadge} tabular-nums`}>
                          {t.estado === "RESUELTO" ? "Resuelto" : ageDays === 0 ? "Hoy" : `SLA ${ageDays}d`}
                        </span>
                        <span className="font-bold text-slate-900">{t.titulo}</span>
                      </div>
                      <p className="mt-1 text-slate-500">
                        {t.ubicacion} · Prioridad {t.prioridad} · Creado {formatDateCl(t.fechaCreacion)}
                      </p>
                      {t.descripcion && <p className="mt-1 text-slate-700">{t.descripcion}</p>}
                    </div>

                    {t.estado !== "RESUELTO" && (
                      <label className="cursor-pointer rounded-lg bg-[#003F2D] px-3 py-1.5 font-bold text-white hover:bg-[#012A2D]">
                        <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                        Marcar Resuelto (+Foto después)
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          onChange={(e) => void handleResolveTicket(t, e.target.files)}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                  {(t.fotosAntes.length > 0 || t.fotosDespues.length > 0) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {t.fotosAntes.map((u, i) => (
                        <DriveImage key={`a-${i}`} src={u} alt="Antes" className="h-16 w-16 rounded object-cover ring-1 ring-slate-200" />
                      ))}
                      {t.fotosDespues.map((u, i) => (
                        <DriveImage key={`d-${i}`} src={u} alt="Después" className="h-16 w-16 rounded object-cover ring-2 ring-[#00A651]" />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ÓRDENES DE TRABAJO */}
      {tab === "OT" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateOt} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 text-xs">
            <input
              value={otTitle}
              onChange={(e) => setOtTitle(e.target.value)}
              placeholder="Descripción Orden de Trabajo..."
              required
              className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              value={otResp}
              onChange={(e) => setOtResp(e.target.value)}
              placeholder="Responsable / Proveedor"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <select
              value={otPrio}
              onChange={(e) => setOtPrio(e.target.value as PriorityLevel)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="BAJA">Baja</option>
              <option value="MEDIA">Media</option>
              <option value="ALTA">Alta</option>
              <option value="URGENTE">Urgente</option>
            </select>
            <button type="submit" className="rounded-lg bg-[#00A651] px-4 py-2 font-bold text-white">
              Crear OT
            </button>
          </form>

          <div className="space-y-2">
            {state.workOrders.map((ot) => (
              <div key={ot.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 text-xs">
                <div>
                  <span className="mr-2 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                    {ot.prioridad}
                  </span>
                  <span className="font-bold text-slate-900">{ot.titulo}</span>
                  <div className="mt-1 text-slate-500">
                    Responsable: {ot.responsable} · Límite {formatDateCl(ot.fechaLimite)} · Estado:{" "}
                    <strong>{ot.estado}</strong>
                  </div>
                </div>
                {ot.estado !== "CERRADA" && (
                  <button
                    type="button"
                    onClick={() =>
                      void updateState((prev) => ({
                        ...prev,
                        workOrders: prev.workOrders.map((w) =>
                          w.id === ot.id ? { ...w, estado: "CERRADA", fechaCierre: today } : w
                        ),
                      }))
                    }
                    className="rounded-lg bg-[#003F2D] px-3 py-1.5 font-bold text-white"
                  >
                    Cerrar OT
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COTIZACIONES */}
      {tab === "COTIZACIONES" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateQuote} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4 text-xs">
            <input
              value={qProv}
              onChange={(e) => setQProv(e.target.value)}
              placeholder="Proveedor"
              required
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              value={qDesc}
              onChange={(e) => setQDesc(e.target.value)}
              placeholder="Descripción trabajo / servicio"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              value={qMonto}
              onChange={(e) => setQMonto(e.target.value)}
              placeholder="Monto CLP"
              className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
            <div className="flex gap-2">
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setQFile(e.target.files?.[0] || null)}
                className="w-36 text-[11px]"
              />
              <button type="submit" className="rounded-lg bg-[#00A651] px-4 py-2 font-bold text-white">
                Agregar
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {state.quotes.map((q) => (
              <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 text-xs">
                <div>
                  <div className="font-bold text-slate-900">
                    {q.proveedor} — <span className="text-[#003F2D] tabular-nums">{formatClp(q.montoClp)}</span>
                  </div>
                  <div className="text-slate-500">{q.descripcion} · {formatDateCl(q.fecha)}</div>
                </div>
                <div className="flex items-center gap-2">
                  {q.archivoUrl && (
                    <DriveFileLink
                      url={q.archivoUrl}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 font-semibold"
                    >
                      <FileText className="h-3.5 w-3.5" /> PDF
                    </DriveFileLink>
                  )}
                  <select
                    value={q.estado}
                    onChange={(e) =>
                      void updateState((prev) => ({
                        ...prev,
                        quotes: prev.quotes.map((x) =>
                          x.id === q.id ? { ...x, estado: e.target.value as QuoteItem["estado"] } : x
                        ),
                      }))
                    }
                    className="rounded border border-slate-300 px-2 py-1 font-semibold"
                  >
                    <option value="PENDIENTE">Pendiente</option>
                    <option value="APROBADA">Aprobada</option>
                    <option value="RECHAZADA">Rechazada</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BODEGA */}
      {tab === "BODEGA" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateInventory} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 text-xs">
            <input
              value={iName}
              onChange={(e) => setIName(e.target.value)}
              placeholder="Producto / Insumo"
              required
              className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              value={iCat}
              onChange={(e) => setICat(e.target.value)}
              placeholder="Categoría"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              value={iStock}
              onChange={(e) => setIStock(e.target.value)}
              placeholder="Stock actual"
              className="w-24 rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
            <input
              type="number"
              value={iMin}
              onChange={(e) => setIMin(e.target.value)}
              placeholder="Stock mín."
              className="w-24 rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
            <button type="submit" className="rounded-lg bg-[#00A651] px-4 py-2 font-bold text-white">
              Agregar
            </button>
          </form>

          <div className="grid gap-3 md:grid-cols-2">
            {state.inventory.map((inv) => {
              const low = inv.stockActual <= inv.stockMinimo;
              return (
                <div key={inv.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-xs">
                  <div>
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                      <Package className="h-4 w-4 text-[#00A651]" />
                      {inv.nombre}
                      {low && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          Reponer
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-slate-500">
                      {inv.categoria} · Mínimo: {inv.stockMinimo} {inv.unidadMedida}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void updateState((prev) => ({
                          ...prev,
                          inventory: prev.inventory.map((x) =>
                            x.id === inv.id
                              ? { ...x, stockActual: Math.max(0, x.stockActual - 1), ultimaActualizacion: today }
                              : x
                          ),
                        }))
                      }
                      className="rounded border border-slate-300 px-2.5 py-1 font-bold"
                    >
                      -
                    </button>
                    <span className="w-8 text-center text-sm font-extrabold tabular-nums">
                      {inv.stockActual}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void updateState((prev) => ({
                          ...prev,
                          inventory: prev.inventory.map((x) =>
                            x.id === inv.id
                              ? { ...x, stockActual: x.stockActual + 1, ultimaActualizacion: today }
                              : x
                          ),
                        }))
                      }
                      className="rounded border border-slate-300 px-2.5 py-1 font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
