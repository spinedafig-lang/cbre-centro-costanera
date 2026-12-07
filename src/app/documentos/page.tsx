"use client";

import React, { useState } from "react";
import { FileText, FolderLock, Plus, Trash2, Upload } from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { daysBetween, formatDateCl, makeId, todayIso } from "@/lib/format";
import { uploadLocalFile } from "@/lib/upload-client";
import { DriveFileLink } from "@/components/DriveMedia";
import { DocumentItem } from "@/types/domain";

const CATEGORY_LABELS: Record<DocumentItem["categoria"], string> = {
  POLIZA_SEGURO: "Póliza de Seguro",
  CERTIFICACION_SEC_ASCENSOR: "Certificación SEC / Ascensores",
  REGLAMENTO_COPROPIEDAD: "Reglamento de Copropiedad",
  PLAN_EMERGENCIA: "Plan de Emergencia (Art. 40)",
  CONTRATO_MANTENCION: "Contrato de Mantención",
  ACTA_COMITE_ASAMBLEA: "Acta Comité / Asamblea",
  OTRO: "Otro Documento",
};

export default function DocumentosPage() {
  const { state, updateState } = useAppState();
  const [titulo, setTitulo] = useState("");
  const [categoria, setCategoria] = useState<DocumentItem["categoria"]>("POLIZA_SEGURO");
  const [emisor, setEmisor] = useState("");
  const [numero, setNumero] = useState("");
  const [fechaEmision, setFechaEmision] = useState(todayIso());
  const [fechaVencimiento, setFechaVencimiento] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const today = todayIso();

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim()) return;
    setUploading(true);
    try {
      let archivoUrl = "";
      let archivoNombre = "";
      if (file) {
        const folder = categoria === "ACTA_COMITE_ASAMBLEA" ? "actas" : "documentos";
        const up = await uploadLocalFile(file, folder);
        archivoUrl = up.url;
        archivoNombre = up.fileName;
      }

      const doc: DocumentItem = {
        id: makeId("doc"),
        titulo: titulo.trim(),
        categoria,
        fechaEmision,
        fechaVencimiento,
        emisor: emisor.trim(),
        numeroDocumento: numero.trim(),
        archivoUrl,
        archivoNombre,
        notas: "",
      };

      setTitulo("");
      setEmisor("");
      setNumero("");
      setFechaVencimiento("");
      setFile(null);

      await updateState((prev) => ({
        ...prev,
        documents: [doc, ...prev.documents],
      }));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Repositorio Documental & Certificaciones (Disco Local)
        </h1>
        <p className="text-sm text-slate-500">
          Pólizas, certificaciones SEC/ascensores, reglamento, plan de emergencia, contratos y actas guardados en{" "}
          <code>data/uploads/documentos/</code> y <code>actas/</code> con semáforo de vencimientos y cruce MINVU.
        </p>
      </div>

      <form onSubmit={handleUpload} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3 text-xs">
        <input
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Título del documento (ej. Póliza Incendio 2026)"
          required
          className="rounded-lg border border-slate-300 px-3 py-2"
        />
        <select
          value={categoria}
          onChange={(e) => setCategoria(e.target.value as DocumentItem["categoria"])}
          className="rounded-lg border border-slate-300 px-3 py-2"
        >
          {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
        <input
          value={emisor}
          onChange={(e) => setEmisor(e.target.value)}
          placeholder="Emisor / Aseguradora / Certificadora"
          className="rounded-lg border border-slate-300 px-3 py-2"
        />
        <input
          value={numero}
          onChange={(e) => setNumero(e.target.value)}
          placeholder="N° Póliza / Folio"
          className="rounded-lg border border-slate-300 px-3 py-2"
        />
        <label className="flex items-center gap-2">
          <span className="shrink-0 text-slate-500">Emisión:</span>
          <input
            type="date"
            value={fechaEmision}
            onChange={(e) => setFechaEmision(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2 py-2"
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="shrink-0 text-slate-500">Vence:</span>
          <input
            type="date"
            value={fechaVencimiento}
            onChange={(e) => setFechaVencimiento(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2 py-2"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
            <Upload className="h-4 w-4 text-[#00A651]" />
            {file ? file.name : "Seleccionar PDF local"}
            <input
              type="file"
              accept=".pdf,image/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-4 py-2 font-bold text-white hover:bg-[#003F2D]"
          >
            <Plus className="h-4 w-4" />
            {uploading ? "Subiendo..." : "Guardar en Repositorio"}
          </button>
        </div>
      </form>

      <div className="grid gap-4 md:grid-cols-2">
        {state.documents.map((doc) => {
          const daysLeft = doc.fechaVencimiento ? daysBetween(today, doc.fechaVencimiento) : null;
          const badgeClass =
            daysLeft === null
              ? "bg-slate-100 text-slate-600"
              : daysLeft < 0
              ? "bg-rose-100 text-rose-700"
              : daysLeft <= 45
              ? "bg-amber-100 text-amber-800"
              : "bg-emerald-100 text-[#003F2D]";

          return (
            <div key={doc.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#003F2D]/10 px-2 py-0.5 text-[10px] font-bold text-[#003F2D]">
                      {CATEGORY_LABELS[doc.categoria]}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass} tabular-nums`}>
                      {daysLeft === null
                        ? "Permanente"
                        : daysLeft < 0
                        ? `Vencido (${Math.abs(daysLeft)}d)`
                        : daysLeft <= 45
                        ? `Por vencer (${daysLeft}d)`
                        : `Vigente (${daysLeft}d)`}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-slate-900">{doc.titulo}</h3>
                  <p className="text-slate-500">
                    {doc.emisor || "Sin emisor"} {doc.numeroDocumento ? `· N° ${doc.numeroDocumento}` : ""}
                  </p>
                  {doc.fechaVencimiento && (
                    <p className="mt-0.5 text-slate-500 tabular-nums">
                      Vence: {formatDateCl(doc.fechaVencimiento)}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void updateState((prev) => ({
                      ...prev,
                      documents: prev.documents.filter((x) => x.id !== doc.id),
                    }))
                  }
                  className="rounded p-1 text-rose-500 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {doc.archivoUrl && (
                <div className="mt-3 border-t border-slate-100 pt-2">
                  <DriveFileLink
                    url={doc.archivoUrl}
                    className="inline-flex items-center gap-1.5 font-bold text-[#003F2D] hover:underline"
                  >
                    <FileText className="h-4 w-4 text-[#00A651]" />
                    Abrir {doc.archivoNombre || "PDF"}
                  </DriveFileLink>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
