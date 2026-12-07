"use client";

import React, { useState } from "react";
import { Building2, Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { formatClp, makeId } from "@/lib/format";
import { BuildingProfile } from "@/types/domain";

export default function EdificioPage() {
  const { state, updateState } = useAppState();
  const [profile, setProfile] = useState<BuildingProfile>(state.buildingProfile);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateState((prev) => ({
      ...prev,
      buildingProfile: profile,
    }));
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Ficha Maestra — {state.buildingProfile.nombre}
          </h1>
          <p className="text-sm text-slate-500">
            Datos corporativos CBRE, cuenta bancaria, Comité, turnos de personal, emergencias y reglas de cartola.
          </p>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A651] px-4 py-2 text-xs font-bold text-white shadow hover:bg-[#003F2D]"
        >
          <Save className="h-4 w-4" />
          Guardar Ficha en SQLite
        </button>
      </div>

      {savedNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-[#003F2D]">
          Ficha Maestra actualizada en disco local.
        </div>
      )}

      {/* Datos Generales */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Building2 className="h-5 w-5 text-[#00A651]" />
          <h2 className="text-base font-bold text-slate-900">Identificación y Finanzas</h2>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Nombre Edificio</span>
            <input
              value={profile.nombre}
              onChange={(e) => setProfile({ ...profile, nombre: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">RUT Comunidad</span>
            <input
              value={profile.rutComunidad}
              onChange={(e) => setProfile({ ...profile, rutComunidad: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Dirección</span>
            <input
              value={profile.direccion}
              onChange={(e) => setProfile({ ...profile, direccion: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Comuna</span>
            <input
              value={profile.comuna}
              onChange={(e) => setProfile({ ...profile, comuna: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Banco</span>
            <input
              value={profile.banco}
              onChange={(e) => setProfile({ ...profile, banco: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Cuenta Corriente</span>
            <input
              value={profile.cuentaCorriente}
              onChange={(e) => setProfile({ ...profile, cuentaCorriente: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Plataforma Financiera</span>
            <input
              value={profile.plataformaFinanciera}
              onChange={(e) => setProfile({ ...profile, plataformaFinanciera: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Día vencimiento GGCC</span>
            <input
              type="number"
              min={1}
              max={31}
              value={profile.diaVencimientoGgcc}
              onChange={(e) =>
                setProfile({ ...profile, diaVencimientoGgcc: Number(e.target.value) || 15 })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">
              Saldo Fondo Común de Reserva (Art. 39) — {formatClp(profile.fondoReservaSaldo)}
            </span>
            <input
              type="number"
              value={profile.fondoReservaSaldo}
              onChange={(e) =>
                setProfile({ ...profile, fondoReservaSaldo: Number(e.target.value) || 0 })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Responsable CBRE</span>
            <input
              value={profile.responsableCbreNombre}
              onChange={(e) => setProfile({ ...profile, responsableCbreNombre: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Email CBRE</span>
            <input
              value={profile.responsableCbreEmail}
              onChange={(e) => setProfile({ ...profile, responsableCbreEmail: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">Teléfono CBRE</span>
            <input
              value={profile.responsableCbreTelefono}
              onChange={(e) => setProfile({ ...profile, responsableCbreTelefono: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
        </div>
      </div>

      {/* Comité */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#00A651]" />
            <h2 className="text-base font-bold text-slate-900">Integrantes Comité de Administración</h2>
          </div>
          <button
            type="button"
            onClick={() =>
              setProfile({
                ...profile,
                comiteIntegrantes: [
                  ...profile.comiteIntegrantes,
                  {
                    id: makeId("com"),
                    nombre: "",
                    cargo: "Director",
                    unidad: "",
                    telefono: "",
                    email: "",
                    vigenciaHasta: "",
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#003F2D] px-3 py-1.5 text-xs font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Agregar Miembro
          </button>
        </div>

        <div className="mt-3 space-y-2">
          {profile.comiteIntegrantes.map((m, idx) => (
            <div key={m.id} className="grid gap-2 rounded-lg bg-slate-50 p-2.5 text-xs sm:grid-cols-6">
              <input
                value={m.nombre}
                placeholder="Nombre"
                onChange={(e) => {
                  const next = [...profile.comiteIntegrantes];
                  next[idx] = { ...m, nombre: e.target.value };
                  setProfile({ ...profile, comiteIntegrantes: next });
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1"
              />
              <input
                value={m.cargo}
                placeholder="Cargo"
                onChange={(e) => {
                  const next = [...profile.comiteIntegrantes];
                  next[idx] = { ...m, cargo: e.target.value };
                  setProfile({ ...profile, comiteIntegrantes: next });
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1"
              />
              <input
                value={m.unidad}
                placeholder="Unidad"
                onChange={(e) => {
                  const next = [...profile.comiteIntegrantes];
                  next[idx] = { ...m, unidad: e.target.value };
                  setProfile({ ...profile, comiteIntegrantes: next });
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1"
              />
              <input
                value={m.email}
                placeholder="Correo"
                onChange={(e) => {
                  const next = [...profile.comiteIntegrantes];
                  next[idx] = { ...m, email: e.target.value };
                  setProfile({ ...profile, comiteIntegrantes: next });
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1"
              />
              <input
                type="date"
                value={m.vigenciaHasta}
                onChange={(e) => {
                  const next = [...profile.comiteIntegrantes];
                  next[idx] = { ...m, vigenciaHasta: e.target.value };
                  setProfile({ ...profile, comiteIntegrantes: next });
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1"
              />
              <button
                type="button"
                onClick={() =>
                  setProfile({
                    ...profile,
                    comiteIntegrantes: profile.comiteIntegrantes.filter((_, i) => i !== idx),
                  })
                }
                className="inline-flex items-center justify-center rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Turnos y Reglas No-GGCC */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3">
            <h2 className="text-sm font-bold text-slate-900">Turnos de Personal / Conserjería</h2>
            <button
              type="button"
              onClick={() =>
                setProfile({
                  ...profile,
                  personalTurnos: [
                    ...profile.personalTurnos,
                    { id: makeId("st"), rol: "Conserjería", nombre: "", turno: "", telefono: "" },
                  ],
                })
              }
              className="rounded bg-[#003F2D] px-2.5 py-1 text-xs font-bold text-white"
            >
              + Turno
            </button>
          </div>
          <div className="space-y-2">
            {profile.personalTurnos.map((s, idx) => (
              <div key={s.id} className="grid grid-cols-4 gap-2 text-xs">
                <input
                  value={s.rol}
                  placeholder="Rol"
                  onChange={(e) => {
                    const next = [...profile.personalTurnos];
                    next[idx] = { ...s, rol: e.target.value };
                    setProfile({ ...profile, personalTurnos: next });
                  }}
                  className="rounded border border-slate-300 px-2 py-1"
                />
                <input
                  value={s.nombre}
                  placeholder="Nombre"
                  onChange={(e) => {
                    const next = [...profile.personalTurnos];
                    next[idx] = { ...s, nombre: e.target.value };
                    setProfile({ ...profile, personalTurnos: next });
                  }}
                  className="rounded border border-slate-300 px-2 py-1"
                />
                <input
                  value={s.turno}
                  placeholder="Horario"
                  onChange={(e) => {
                    const next = [...profile.personalTurnos];
                    next[idx] = { ...s, turno: e.target.value };
                    setProfile({ ...profile, personalTurnos: next });
                  }}
                  className="rounded border border-slate-300 px-2 py-1"
                />
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      personalTurnos: profile.personalTurnos.filter((_, i) => i !== idx),
                    })
                  }
                  className="rounded border border-rose-200 text-rose-600"
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Reglas de Cartola (Pasarelas & Ingresos No-GGCC)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Palabras clave separadas por coma para clasificar automáticamente pasarelas y cobros especiales.
          </p>
          <label className="mt-3 block text-xs">
            <span className="font-semibold text-slate-700">Pasarelas Automáticas</span>
            <input
              value={profile.gatewayKeywords.join(", ")}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  gatewayKeywords: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </label>
          <div className="mt-3 space-y-2">
            {profile.nonGgccRules.map((r, idx) => (
              <div key={r.id} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={r.active}
                  onChange={(e) => {
                    const next = [...profile.nonGgccRules];
                    next[idx] = { ...r, active: e.target.checked };
                    setProfile({ ...profile, nonGgccRules: next });
                  }}
                />
                <span className="w-40 font-semibold">{r.category}</span>
                <input
                  value={r.keywords.join(", ")}
                  onChange={(e) => {
                    const next = [...profile.nonGgccRules];
                    next[idx] = {
                      ...r,
                      keywords: e.target.value
                        .split(",")
                        .map((x) => x.trim())
                        .filter(Boolean),
                    };
                    setProfile({ ...profile, nonGgccRules: next });
                  }}
                  className="flex-1 rounded border border-slate-300 px-2 py-1"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </form>
  );
}
