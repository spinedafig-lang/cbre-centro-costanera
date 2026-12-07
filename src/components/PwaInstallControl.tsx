"use client";

import React, { useEffect, useState } from "react";
import { MonitorDown, X } from "lucide-react";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaInstallControl() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` })
        .catch(() => {});
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setShowHelp(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (isStandalone) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }
    setShowHelp(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#003F2D] hover:bg-emerald-50"
        title="Instalar como aplicación en el Escritorio de Windows o Celular"
      >
        <MonitorDown className="h-3.5 w-3.5 text-[#00A651]" />
        <span className="hidden lg:inline">Instalar en PC</span>
      </button>

      {showHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="font-bold text-slate-900 text-sm">
                Instalar CBRE Centro Costanera como App
              </div>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-slate-600">
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="font-bold text-[#003F2D]">En PC Windows (Chrome o Edge):</div>
                <p className="mt-1">
                  1. Haz clic en el ícono de instalar (pantalla con flecha / <strong>⊕</strong>) al lado derecho de la barra de direcciones, o en el menú <strong>⋮ → Guardar y compartir / Aplicaciones → Instalar esta página como app</strong>.
                </p>
                <p className="mt-1">
                  2. Quedará con ícono propio en tu Escritorio y menú Inicio de Windows.
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="font-bold text-[#003F2D]">En Celular (Android / iPhone):</div>
                <p className="mt-1">
                  Abre la URL en Chrome (Android) o Safari (iPhone) y toca{" "}
                  <strong>Agregar a pantalla de inicio / Instalar aplicación</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
