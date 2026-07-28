import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCandidatePool } from "@/server/services/GameService";

const QuerySchema = z.object({
  role: z.string().min(1).max(80),
  count: z.coerce.number().int().min(1).max(10).optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const parsed = QuerySchema.safeParse(Object.fromEntries(searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const candidates = await getCandidatePool(id, parsed.data.role, parsed.data.count);
    return NextResponse.json({ candidates });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
