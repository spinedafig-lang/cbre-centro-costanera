import { NextResponse } from "next/server";
import { loadAppState, saveAppState } from "@/lib/db";
import { createDemoState, createInitialState } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { action } = (await request.json()) as { action?: "load" | "clear" };
    const current = loadAppState();
    if (action === "load") {
      const demo = createDemoState(current.buildingProfile);
      const saved = saveAppState(demo, true);
      return NextResponse.json(saved);
    }
    if (action === "clear") {
      const clean = createInitialState();
      clean.buildingProfile = {
        ...current.buildingProfile,
        fondoReservaSaldo: 0,
      };
      const saved = saveAppState(clean, true);
      return NextResponse.json(saved);
    }
    return NextResponse.json({ error: "Acción inválida (use load o clear)" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error procesando demo" },
      { status: 500 }
    );
  }
}
