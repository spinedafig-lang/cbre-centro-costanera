"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Download, Search, Upload, Users } from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { downloadCsv, normalizeText, todayIso } from "@/lib/format";
import { computeArt5Completeness } from "@/lib/legal";
import { UnitRecord } from "@/types/domain";

export default function DirectorioPage() {
  const { state, updateState } = useAppState();
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const art5 = useMemo(() => computeArt5Completeness(state.units), [state.units]);

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return state.units;
    return state.units.filter((u) =>
      normalizeText(
        `${u.codigo} ${u.propietarioNombre} ${u.propietarioRut} ${u.propietarioEmail} ${u.propietarioTelefono} ${u.arrendatarioNombre} ${u.arrendatarioRut}`
      ).includes(q)
    );
  }, [state.units, query]);

  const updateField = (id: string, patch: Partial<UnitRecord>) => {
    void updateState((prev) => ({
      ...prev,
      units: prev.units.map((u) => (u.id === id ? { ...u, ...patch } : u)),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Directorio de Copropietarios y Ocupantes (Registro Art. 5°)
          </h1>
          <p className="text-sm text-slate-500">
            Datos almacenados exclusivamente en tu disco local (`data/centro_costanera.db`).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/importar"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#003F2D] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#012A2D]"
          >
            <Upload className="h-4 w-4" />
            Importar Excel Base Copropietarios
          </Link>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `directorio-art5-costanera-${todayIso()}.csv`,
                [
                  "Unidad",
                  "Propietario",
                  "RUT Propietario",
                  "Email Propietario",
                  "Teléfono Propietario",
                  "Arrendatario",
                  "RUT Arrendatario",
                  "Email Arrendatario",
                ],
                filtered.map((u) => [
                  u.codigo,
                  u.propietarioNombre,
                  u.propietarioRut,
                  u.propietarioEmail,
                  u.propietarioTelefono,
                  u.arrendatarioNombre,
                  u.arrendatarioRut,
                  u.arrendatarioEmail,
                ])
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Art 5 Completeness */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Users className="h-4 w-4 text-[#00A651]" />
            Completitud Registro Copropietarios Art. 5° (Nombre + RUT + Contacto)
          </div>
          <span className="font-bold text-[#003F2D] tabular-nums">
            {art5.percentage}% ({art5.completeCount} de {art5.totalCount} unidades)
          </span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full bg-[#00A651] transition-all"
            style={{ width: `${art5.percentage}%` }}
          />
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por unidad, nombre, RUT, correo o teléfono..."
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-100 text-slate-600">
            <tr>
              <th className="px-3 py-2.5">Unidad</th>
              <th className="px-3 py-2.5">Propietario</th>
              <th className="px-3 py-2.5">RUT</th>
              <th className="px-3 py-2.5">Correo</th>
              <th className="px-3 py-2.5">Teléfono</th>
              <th className="px-3 py-2.5">Arrendatario / Ocupante</th>
              <th className="px-3 py-2.5">Acción</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => {
              const isEdit = editingId === u.id;
              return (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-bold text-[#003F2D]">{u.codigo}</td>
                  <td className="px-3 py-2">
                    {isEdit ? (
                      <input
                        defaultValue={u.propietarioNombre}
                        onBlur={(e) => updateField(u.id, { propietarioNombre: e.target.value })}
                        className="w-full rounded border border-slate-300 px-2 py-1"
                      />
                    ) : (
                      u.propietarioNombre || "—"
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {isEdit ? (
                      <input
                        defaultValue={u.propietarioRut}
                        onBlur={(e) => updateField(u.id, { propietarioRut: e.target.value })}
                        className="w-28 rounded border border-slate-300 px-2 py-1"
                      />
                    ) : (
                      u.propietarioRut || "—"
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {isEdit ? (
                      <input
                        defaultValue={u.propietarioEmail}
                        onBlur={(e) => updateField(u.id, { propietarioEmail: e.target.value })}
                        className="w-40 rounded border border-slate-300 px-2 py-1"
                      />
                    ) : (
                      u.propietarioEmail || "—"
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {isEdit ? (
                      <input
                        defaultValue={u.propietarioTelefono}
                        onBlur={(e) => updateField(u.id, { propietarioTelefono: e.target.value })}
                        className="w-28 rounded border border-slate-300 px-2 py-1"
                      />
                    ) : (
                      u.propietarioTelefono || "—"
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {isEdit ? (
                      <input
                        defaultValue={u.arrendatarioNombre}
                        onBlur={(e) => updateField(u.id, { arrendatarioNombre: e.target.value })}
                        className="w-36 rounded border border-slate-300 px-2 py-1"
                      />
                    ) : (
                      u.arrendatarioNombre || "—"
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(isEdit ? null : u.id)}
                      className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {isEdit ? "Listo" : "Editar"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
