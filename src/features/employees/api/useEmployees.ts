"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchCandidatePool,
  fireEmployeeRequest,
  giveRaiseRequest,
  hireEmployeeRequest,
  promoteEmployeeRequest,
  trainEmployeeRequest,
  type CandidateProfile,
  type HireEmployeeInput,
} from "@/lib/api/employees";

export function useCandidatePoolQuery(
  gameSessionId: string,
  role: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["candidates", gameSessionId, role],
    queryFn: () => fetchCandidatePool(gameSessionId, role),
    enabled,
  });
}

function useInvalidateGame(gameSessionId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["game", gameSessionId] });
    queryClient.invalidateQueries({ queryKey: ["finance", gameSessionId] });
  };
}

export function useHireEmployeeMutation(gameSessionId: string) {
  const invalidate = useInvalidateGame(gameSessionId);
  return useMutation({
    mutationFn: (input: HireEmployeeInput) => hireEmployeeRequest(gameSessionId, input),
    onSuccess: invalidate,
  });
}

export function useFireEmployeeMutation(gameSessionId: string) {
  const invalidate = useInvalidateGame(gameSessionId);
  return useMutation({
    mutationFn: ({ employeeId, companyId }: { employeeId: string; companyId: string }) =>
      fireEmployeeRequest(gameSessionId, employeeId, companyId),
    onSuccess: invalidate,
  });
}

export function useGiveRaiseMutation(gameSessionId: string) {
  const invalidate = useInvalidateGame(gameSessionId);
  return useMutation({
    mutationFn: ({
      employeeId,
      companyId,
      newWage,
    }: {
      employeeId: string;
      companyId: string;
      newWage: number;
    }) => giveRaiseRequest(gameSessionId, employeeId, companyId, newWage),
    onSuccess: invalidate,
  });
}

export function usePromoteEmployeeMutation(gameSessionId: string) {
  const invalidate = useInvalidateGame(gameSessionId);
  return useMutation({
    mutationFn: ({
      employeeId,
      companyId,
      newRole,
      newWage,
    }: {
      employeeId: string;
      companyId: string;
      newRole: string;
      newWage: number;
    }) => promoteEmployeeRequest(gameSessionId, employeeId, companyId, newRole, newWage),
    onSuccess: invalidate,
  });
}

export function useTrainEmployeeMutation(gameSessionId: string) {
  const invalidate = useInvalidateGame(gameSessionId);
  return useMutation({
    mutationFn: ({
      employeeId,
      companyId,
      cost,
    }: {
      employeeId: string;
      companyId: string;
      cost: number;
    }) => trainEmployeeRequest(gameSessionId, employeeId, companyId, cost),
    onSuccess: invalidate,
  });
}

export type { CandidateProfile };
