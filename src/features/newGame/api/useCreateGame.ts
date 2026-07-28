"use client";

import { useMutation } from "@tanstack/react-query";
import { createGameRequest, type CreateGameInput } from "@/lib/api/games";

export function useCreateGameMutation() {
  return useMutation({
    mutationFn: (input: CreateGameInput) => createGameRequest(input),
  });
}
