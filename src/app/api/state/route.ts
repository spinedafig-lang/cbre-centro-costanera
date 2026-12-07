import { NextResponse } from "next/server";
import { loadAppState, saveAppState } from "@/lib/db";
import { AppState } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = loadAppState();
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error cargando SQLite" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as AppState;
    if (!body || typeof body !== "object" || !body.buildingProfile) {
      return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
    }
    const saved = saveAppState(body, true);
    return NextResponse.json(saved);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error guardando SQLite" },
      { status: 500 }
    );
  }
}
