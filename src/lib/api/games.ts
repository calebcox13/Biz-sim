// Thin fetch client shared by the dashboard and new-game features. Type-only
// imports from the engine keep the client bundle free of any server code.
import type { Company, DomainEvent, EconomyState, Employee, FixedAsset, Loan } from "@/engine";

export interface GameSummaryDTO {
  gameSessionId: string;
  day: number;
  economy: EconomyState;
  companies: Company[];
  loans: Loan[];
  fixedAssets: FixedAsset[];
  employees: Employee[];
}

export interface AdvanceDayResultDTO extends GameSummaryDTO {
  events: DomainEvent[];
}

export interface CreateGameInput {
  userEmail: string;
  slotName: string;
  companyName: string;
  industryId: string;
  startingCash?: number;
}

async function parseOrThrow<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const message = body?.error ? JSON.stringify(body.error) : fallbackMessage;
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function createGameRequest(input: CreateGameInput): Promise<GameSummaryDTO> {
  const res = await fetch("/api/games", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseOrThrow(res, "Failed to create game");
}

export async function fetchGame(gameSessionId: string): Promise<GameSummaryDTO> {
  const res = await fetch(`/api/games/${gameSessionId}`);
  return parseOrThrow(res, "Failed to load game");
}

export async function advanceGameDay(
  gameSessionId: string,
  days: number,
): Promise<AdvanceDayResultDTO> {
  const res = await fetch(`/api/games/${gameSessionId}/advance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ days }),
  });
  return parseOrThrow(res, "Failed to advance day");
}
