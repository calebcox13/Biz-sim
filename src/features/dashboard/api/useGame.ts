"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { advanceGameDay, fetchGame } from "@/lib/api/games";

export function useGameQuery(gameSessionId: string) {
  return useQuery({
    queryKey: ["game", gameSessionId],
    queryFn: () => fetchGame(gameSessionId),
  });
}

export function useAdvanceDayMutation(gameSessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (days: number) => advanceGameDay(gameSessionId, days),
    onSuccess: (result) => {
      queryClient.setQueryData(["game", gameSessionId], result);
      // Advancing days changes transaction history and asset/loan state,
      // so every finance statement and review feed for this session is
      // now stale.
      queryClient.invalidateQueries({ queryKey: ["finance", gameSessionId] });
      queryClient.invalidateQueries({ queryKey: ["reviews", gameSessionId] });
    },
  });
}
