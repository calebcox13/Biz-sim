import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fireEmployee } from "@/server/services/GameService";

const BodySchema = z.object({ companyId: z.string().min(1) });

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; employeeId: string }> },
) {
  const { id, employeeId } = await params;
  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const result = await fireEmployee({
      gameSessionId: id,
      employeeId,
      companyId: parsed.data.companyId,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
