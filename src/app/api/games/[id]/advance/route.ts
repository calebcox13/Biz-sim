import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { advanceDay } from "@/server/services/GameService";

const AdvanceSchema = z.object({ days: z.number().int().min(1).max(365).optional() });

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const parsed = AdvanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const result = await advanceDay(id, parsed.data.days ?? 1);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
