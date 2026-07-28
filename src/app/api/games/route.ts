import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createGame } from "@/server/services/GameService";

const CreateGameSchema = z.object({
  userEmail: z.string().email(),
  slotName: z.string().min(1).max(80),
  companyName: z.string().min(1).max(80),
  industryId: z.string().min(1),
  startingCash: z.number().positive().optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = CreateGameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const summary = await createGame(parsed.data);
  return NextResponse.json(summary, { status: 201 });
}
