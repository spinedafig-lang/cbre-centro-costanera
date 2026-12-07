import { NextResponse } from "next/server";
import { loadAppState } from "@/lib/db";
import { todayIso } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = loadAppState();
    const filename = `cbre-centro-costanera-backup-${todayIso()}.json`;
    return new NextResponse(JSON.stringify(state, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error exportando respaldo" },
      { status: 500 }
    );
  }
}
