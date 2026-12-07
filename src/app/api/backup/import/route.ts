import { NextResponse } from "next/server";
import { saveAppState } from "@/lib/db";
import { createInitialState } from "@/lib/demo-data";
import { AppState } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const incoming = (await request.json()) as Partial<AppState>;
    if (!incoming || typeof incoming !== "object" || !incoming.buildingProfile) {
      return NextResponse.json(
        { error: "Archivo .json no corresponde a un respaldo válido de Centro Costanera" },
        { status: 400 }
      );
    }
    const base = createInitialState();
    const merged: AppState = {
      ...base,
      ...incoming,
      buildingProfile: { ...base.buildingProfile, ...incoming.buildingProfile },
      minvu: { ...base.minvu, ...(incoming.minvu || {}) },
      resolvedSignatures: incoming.resolvedSignatures || {},
    };
    const saved = saveAppState(merged, true);
    return NextResponse.json(saved);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error importando respaldo" },
      { status: 500 }
    );
  }
}
