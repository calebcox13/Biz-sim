import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCompanyInSession, getBalanceSheet } from "@/server/services/GameService";

const QuerySchema = z.object({ companyId: z.string().min(1) });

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
    await assertCompanyInSession(id, parsed.data.companyId);
    const statement = await getBalanceSheet(parsed.data.companyId);
    return NextResponse.json(statement);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
