import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { takeLoan } from "@/server/services/GameService";

const TakeLoanSchema = z.object({
  companyId: z.string().min(1),
  amount: z.number().positive(),
  termDays: z.number().int().min(1).max(3650).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = TakeLoanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const result = await takeLoan({ gameSessionId: id, ...parsed.data });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
