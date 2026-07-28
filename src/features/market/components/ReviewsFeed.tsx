"use client";

import { Card } from "@/components/ui/Card";
import { clsx } from "@/lib/clsx";
import { useReviewsQuery } from "@/features/market/api/useMarket";

function Stars({ rating }: { rating: number }) {
  return (
    <span className="tabular-nums" aria-label={`${rating} out of 5 stars`}>
      {"★".repeat(rating)}
      <span className="text-muted">{"★".repeat(5 - rating)}</span>
    </span>
  );
}

export function ReviewsFeed({ gameSessionId, companyId }: { gameSessionId: string; companyId: string }) {
  const reviews = useReviewsQuery(gameSessionId, companyId);

  return (
    <Card>
      <h3 className="text-sm font-semibold mb-3">Reviews</h3>
      {reviews.isPending && <p className="text-sm text-muted">Loading…</p>}
      {reviews.isError && <p className="text-sm text-danger">{(reviews.error as Error).message}</p>}
      {reviews.data && reviews.data.length === 0 && (
        <p className="text-sm text-muted">No reviews yet — they show up once you have customers.</p>
      )}
      {reviews.data && reviews.data.length > 0 && (
        <ul className="flex flex-col gap-3">
          {reviews.data.map((review) => (
            <li key={review.id} className="text-sm border-b border-card-border last:border-0 pb-3 last:pb-0">
              <div className="flex items-center justify-between">
                <span className={clsx("font-medium", review.rating <= 2 && "text-danger")}>
                  {review.authorName}
                </span>
                <Stars rating={review.rating} />
              </div>
              <p className="text-muted mt-0.5">{review.text}</p>
              <p className="text-xs text-muted mt-0.5">Day {review.day}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
