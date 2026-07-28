import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buyEquipment } from "@/server/services/GameService";

const BuyEquipmentSchema = z.object({
  companyId: z.string().min(1),
  name: z.string().min(1).max(80),
  cost: z.number().positive(),
  usefulLifeDays: z.number().int().min(1).max(36500),
  salvageValue: z.number().min(0).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = BuyEquipmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const result = await buyEquipment({ gameSessionId: id, ...parsed.data });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
