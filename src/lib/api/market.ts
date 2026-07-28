// Thin fetch client for the market API routes. Type-only engine imports
// keep the client bundle free of server code (same pattern as
// lib/api/games.ts and lib/api/finance.ts).
import type { Company, Employee, FixedAsset, Loan } from "@/engine";

export interface MarketActionResultDTO {
  gameSessionId: string;
  day: number;
  companies: Company[];
  loans: Loan[];
  fixedAssets: FixedAsset[];
  employees: Employee[];
}

export interface ReviewDTO {
  id: string;
  companyId: string;
  day: number;
  authorName: string;
  rating: number;
  text: string;
}

async function parseOrThrow<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const message = body?.error ? JSON.stringify(body.error) : fallbackMessage;
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function setPriceRequest(
  gameSessionId: string,
  companyId: string,
  newPrice: number,
): Promise<MarketActionResultDTO> {
  const res = await fetch(`/api/games/${gameSessionId}/price`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companyId, newPrice }),
  });
  return parseOrThrow(res, "Failed to set price");
}

export async function fetchReviews(
  gameSessionId: string,
  companyId: string,
  limit?: number,
): Promise<ReviewDTO[]> {
  const params = new URLSearchParams({ companyId });
  if (limit) params.set("limit", String(limit));
  const res = await fetch(`/api/games/${gameSessionId}/reviews?${params}`);
  const body = await parseOrThrow<{ reviews: ReviewDTO[] }>(res, "Failed to load reviews");
  return body.reviews;
}
