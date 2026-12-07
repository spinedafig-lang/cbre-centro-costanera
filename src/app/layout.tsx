import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppStateProvider } from "@/context/AppStateContext";
import { AppShell } from "@/components/AppShell";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "CBRE — Edificio Centro Costanera | Gestión Local",
  description:
    "Plataforma de gestión financiera, conciliación bancaria, operaciones en terreno y cumplimiento MINVU para Edificio Centro Costanera (CBRE).",
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  icons: {
    icon: `${BASE_PATH}/icons/icon-192.png`,
    apple: `${BASE_PATH}/icons/apple-touch-icon.png`,
  },
  appleWebApp: {
    capable: true,
    title: "CBRE Costanera",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#003F2D",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased">
        <AppStateProvider>
          <AppShell>{children}</AppShell>
        </AppStateProvider>
      </body>
    </html>
  );
}
