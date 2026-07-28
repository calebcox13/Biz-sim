import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hireEmployee } from "@/server/services/GameService";

const CandidateSchema = z.object({
  name: z.string().min(1).max(80),
  role: z.string().min(1).max(80),
  skill: z.number().min(0).max(100),
  personality: z.enum(["diligent", "ambitious", "sociable", "steady", "restless"]),
  ambition: z.number().min(0).max(100),
  reliability: z.number().min(0).max(100),
  wageExpectation: z.number().positive(),
});

const HireEmployeeSchema = z.object({
  companyId: z.string().min(1),
  candidate: CandidateSchema,
  offeredWage: z.number().positive(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = HireEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const result = await hireEmployee({ gameSessionId: id, ...parsed.data });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
