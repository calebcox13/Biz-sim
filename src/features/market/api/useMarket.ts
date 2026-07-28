"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchReviews, setPriceRequest } from "@/lib/api/market";

export function useReviewsQuery(gameSessionId: string, companyId: string) {
  return useQuery({
    queryKey: ["reviews", gameSessionId, companyId],
    queryFn: () => fetchReviews(gameSessionId, companyId),
  });
}

export function useSetPriceMutation(gameSessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ companyId, newPrice }: { companyId: string; newPrice: number }) =>
      setPriceRequest(gameSessionId, companyId, newPrice),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["game", gameSessionId] });
      queryClient.invalidateQueries({ queryKey: ["finance", gameSessionId] });
    },
  });
}
