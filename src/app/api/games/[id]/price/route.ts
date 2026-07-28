import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { setPrice } from "@/server/services/GameService";

const BodySchema = z.object({
  companyId: z.string().min(1),
  newPrice: z.number().positive(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const result = await setPrice({ gameSessionId: id, ...parsed.data });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
