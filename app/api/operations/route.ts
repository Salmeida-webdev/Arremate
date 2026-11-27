import { NextResponse } from "next/server";
import { loadOperations } from "../../lib/demo-data";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await loadOperations(), {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error("operations-load-failed", error);
    return NextResponse.json(
      { error: "Não foi possível carregar a operação demonstrativa." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
