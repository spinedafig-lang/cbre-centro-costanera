"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Printer, X } from "lucide-react";
import { EquipmentItem } from "@/types/domain";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

interface QrSheetModalProps {
  items: EquipmentItem[];
  buildingName: string;
  onClose: () => void;
}

export function QrSheetModal({ items, buildingName, onClose }: QrSheetModalProps) {
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const generate = async () => {
      const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3100";
      const map: Record<string, string> = {};
      for (const eq of items) {
        const targetUrl = `${origin}/equipos?equipo=${encodeURIComponent(eq.id)}`;
        map[eq.id] = await QRCode.toDataURL(targetUrl, {
          errorCorrectionLevel: "H",
          width: 260,
          margin: 2,
          color: { dark: "#012A2D", light: "#FFFFFF" },
        });
      }
      if (active) setQrDataUrls(map);
    };
    void generate();
    return () => {
      active = false;
    };
  }, [items]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Láminas QR Imprimibles (Nivel H · Marca CBRE)
            </h2>
            <p className="text-xs text-slate-500">
              {items.length} etiqueta(s) listas para imprimir y plastificar en salas técnicas.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#003F2D] px-4 py-2 text-xs font-bold text-white hover:bg-[#012A2D]"
            >
              <Printer className="h-4 w-4" />
              Imprimir Láminas
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {items.map((eq) => (
            <div
              key={eq.id}
              className="print-break-avoid flex flex-col items-center rounded-xl border-2 border-[#003F2D] bg-white p-4 text-center"
            >
              <div className="flex w-full items-center justify-between rounded bg-[#012A2D] px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-white">
                <span className="rounded bg-white px-1.5 py-0.5">
                  <img src={`${BASE_PATH}/logo-cbre.png`} alt="CBRE" className="h-3 w-auto object-contain" />
                </span>
                <span className="truncate pl-2 text-[#17E88F]">{buildingName.toUpperCase()}</span>
              </div>

              <div className="relative my-3 h-40 w-40">
                {qrDataUrls[eq.id] ? (
                  <img src={qrDataUrls[eq.id]} alt={eq.codigoQr} className="h-full w-full" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-slate-100 text-xs">
                    Generando QR...
                  </div>
                )}
                {/* Marca de agua centrada nivel H */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="rounded bg-white px-1.5 py-1 shadow-xs ring-1 ring-[#003F2D]">
                    <img src={`${BASE_PATH}/logo-cbre.png`} alt="CBRE" className="h-3 w-auto object-contain" />
                  </span>
                </div>
              </div>

              <div className="text-xs font-extrabold text-slate-900">{eq.nombre}</div>
              <div className="mt-0.5 text-[11px] text-slate-500">{eq.ubicacion}</div>
              <div className="mt-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#003F2D] tabular-nums">
                {eq.codigoQr}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
