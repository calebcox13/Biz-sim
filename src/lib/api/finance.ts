// Thin fetch client for the finance API routes. Type-only engine imports
// keep the client bundle free of server code (same pattern as lib/api/games.ts).
import type {
  BalanceSheet,
  CashFlowStatement,
  Company,
  FixedAsset,
  IncomeStatement,
  Loan,
} from "@/engine";

export type { BalanceSheet, CashFlowStatement, IncomeStatement, Loan, FixedAsset };

export interface FinanceActionResultDTO {
  gameSessionId: string;
  day: number;
  companies: Company[];
  loans: Loan[];
  fixedAssets: FixedAsset[];
}

async function parseOrThrow<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const message = body?.error ? JSON.stringify(body.error) : fallbackMessage;
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function fetchIncomeStatement(
  gameSessionId: string,
  companyId: string,
  startDay: number,
  endDay: number,
): Promise<IncomeStatement> {
  const params = new URLSearchParams({ companyId, startDay: String(startDay), endDay: String(endDay) });
  const res = await fetch(`/api/games/${gameSessionId}/finance/income-statement?${params}`);
  return parseOrThrow(res, "Failed to load income statement");
}

export async function fetchCashFlowStatement(
  gameSessionId: string,
  companyId: string,
  startDay: number,
  endDay: number,
): Promise<CashFlowStatement> {
  const params = new URLSearchParams({ companyId, startDay: String(startDay), endDay: String(endDay) });
  const res = await fetch(`/api/games/${gameSessionId}/finance/cash-flow?${params}`);
  return parseOrThrow(res, "Failed to load cash flow statement");
}

export async function fetchBalanceSheet(
  gameSessionId: string,
  companyId: string,
): Promise<BalanceSheet> {
  const params = new URLSearchParams({ companyId });
  const res = await fetch(`/api/games/${gameSessionId}/finance/balance-sheet?${params}`);
  return parseOrThrow(res, "Failed to load balance sheet");
}

export interface TakeLoanInput {
  companyId: string;
  amount: number;
  termDays?: number;
}

export async function takeLoanRequest(
  gameSessionId: string,
  input: TakeLoanInput,
): Promise<FinanceActionResultDTO> {
  const res = await fetch(`/api/games/${gameSessionId}/loans`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseOrThrow(res, "Failed to take loan");
}

export interface BuyEquipmentInput {
  companyId: string;
  name: string;
  cost: number;
  usefulLifeDays: number;
  salvageValue?: number;
}

export async function buyEquipmentRequest(
  gameSessionId: string,
  input: BuyEquipmentInput,
): Promise<FinanceActionResultDTO> {
  const res = await fetch(`/api/games/${gameSessionId}/equipment`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseOrThrow(res, "Failed to buy equipment");
}
