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
    },
  });
}
