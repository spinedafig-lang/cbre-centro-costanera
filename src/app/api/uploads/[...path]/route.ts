import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUploadsRoot } from "@/lib/db";

export const dynamic = "force-dynamic";

const MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function resolveSafeUploadPath(segments: string[]): string | null {
  const root = path.resolve(getUploadsRoot());
  const resolved = path.resolve(root, ...segments);
  if (!resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  const fullPath = resolveSafeUploadPath(segments || []);
  if (!fullPath || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
  }
  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME_MAP[ext] || "application/octet-stream";
  const data = fs.readFileSync(fullPath);
  return new NextResponse(data, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Cache-Control": "private, max-age=3600",
    },
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  const fullPath = resolveSafeUploadPath(segments || []);
  if (!fullPath || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
  }
  fs.unlinkSync(fullPath);
  return NextResponse.json({ ok: true });
}
