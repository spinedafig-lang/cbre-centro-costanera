import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUploadsRoot } from "@/lib/db";
import { todayIso } from "@/lib/format";

export const dynamic = "force-dynamic";

const ALLOWED_FOLDERS = new Set([
  "mantenciones",
  "tickets",
  "rondas",
  "cotizaciones",
  "documentos",
  "actas",
]);

function sanitizeFilename(name: string): string {
  const base = path.basename(name || "archivo").replace(/[^a-zA-Z0-9._-]/g, "_");
  return base || "archivo.bin";
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const folderRaw = String(formData.get("folder") || "documentos").toLowerCase();
    const dateSub = String(formData.get("date") || todayIso()).replace(/[^0-9-]/g, "");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No se recibió archivo" }, { status: 400 });
    }
    if (!ALLOWED_FOLDERS.has(folderRaw)) {
      return NextResponse.json({ error: "Carpeta de destino no permitida" }, { status: 400 });
    }

    const uploadsRoot = getUploadsRoot();
    const relFolder =
      folderRaw === "rondas" ? path.join("rondas", dateSub || todayIso()) : folderRaw;
    const targetDir = path.resolve(uploadsRoot, relFolder);
    if (!targetDir.startsWith(path.resolve(uploadsRoot) + path.sep)) {
      return NextResponse.json({ error: "Ruta inválida" }, { status: 403 });
    }
    fs.mkdirSync(targetDir, { recursive: true });

    const safeName = `${Date.now()}_${sanitizeFilename(file.name)}`;
    const destPath = path.resolve(targetDir, safeName);
    if (!destPath.startsWith(targetDir + path.sep)) {
      return NextResponse.json({ error: "Nombre de archivo inválido" }, { status: 403 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(destPath, buf);

    const relUrlPath = [...relFolder.split(path.sep), safeName].join("/");
    return NextResponse.json({
      url: `/api/uploads/${relUrlPath}`,
      fileName: file.name,
      storedName: safeName,
      size: buf.length,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error subiendo archivo" },
      { status: 500 }
    );
  }
}
