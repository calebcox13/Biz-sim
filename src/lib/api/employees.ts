// Thin fetch client for the employee API routes. Type-only engine imports
// keep the client bundle free of server code (same pattern as
// lib/api/games.ts and lib/api/finance.ts).
import type { CandidateProfile, Company, Employee, FixedAsset, Loan } from "@/engine";

export type { CandidateProfile, Employee };

export interface EmployeeActionResultDTO {
  gameSessionId: string;
  day: number;
  companies: Company[];
  loans: Loan[];
  fixedAssets: FixedAsset[];
  employees: Employee[];
}

async function parseOrThrow<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const message = body?.error ? JSON.stringify(body.error) : fallbackMessage;
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function fetchCandidatePool(
  gameSessionId: string,
  role: string,
  count?: number,
): Promise<CandidateProfile[]> {
  const params = new URLSearchParams({ role });
  if (count) params.set("count", String(count));
  const res = await fetch(`/api/games/${gameSessionId}/candidates?${params}`);
  const body = await parseOrThrow<{ candidates: CandidateProfile[] }>(res, "Failed to load candidates");
  return body.candidates;
}

export interface HireEmployeeInput {
  companyId: string;
  candidate: CandidateProfile;
  offeredWage: number;
}

export async function hireEmployeeRequest(
  gameSessionId: string,
  input: HireEmployeeInput,
): Promise<EmployeeActionResultDTO> {
  const res = await fetch(`/api/games/${gameSessionId}/employees`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseOrThrow(res, "Failed to hire employee");
}

export async function fireEmployeeRequest(
  gameSessionId: string,
  employeeId: string,
  companyId: string,
): Promise<EmployeeActionResultDTO> {
  const res = await fetch(`/api/games/${gameSessionId}/employees/${employeeId}/fire`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companyId }),
  });
  return parseOrThrow(res, "Failed to fire employee");
}

export async function giveRaiseRequest(
  gameSessionId: string,
  employeeId: string,
  companyId: string,
  newWage: number,
): Promise<EmployeeActionResultDTO> {
  const res = await fetch(`/api/games/${gameSessionId}/employees/${employeeId}/raise`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companyId, newWage }),
  });
  return parseOrThrow(res, "Failed to give raise");
}

export async function promoteEmployeeRequest(
  gameSessionId: string,
  employeeId: string,
  companyId: string,
  newRole: string,
  newWage: number,
): Promise<EmployeeActionResultDTO> {
  const res = await fetch(`/api/games/${gameSessionId}/employees/${employeeId}/promote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companyId, newRole, newWage }),
  });
  return parseOrThrow(res, "Failed to promote employee");
}

export async function trainEmployeeRequest(
  gameSessionId: string,
  employeeId: string,
  companyId: string,
  cost: number,
): Promise<EmployeeActionResultDTO> {
  const res = await fetch(`/api/games/${gameSessionId}/employees/${employeeId}/train`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companyId, cost }),
  });
  return parseOrThrow(res, "Failed to train employee");
}
