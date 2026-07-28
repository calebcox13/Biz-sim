import { NextRequest, NextResponse } from "next/server";
import { getGameSummary } from "@/server/services/GameService";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const summary = await getGameSummary(id);
    return NextResponse.json(summary);
  } catch {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }
}
