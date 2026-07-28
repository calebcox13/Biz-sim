"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  buyEquipmentRequest,
  fetchBalanceSheet,
  fetchCashFlowStatement,
  fetchIncomeStatement,
  takeLoanRequest,
  type BuyEquipmentInput,
  type TakeLoanInput,
} from "@/lib/api/finance";

// Every finance query key starts with ["finance", gameSessionId, ...] so
// the dashboard's advance-day mutation can invalidate all of them at once
// without knowing each statement's specific params (see useGame.ts).
export function financeQueryKey(gameSessionId: string, ...rest: unknown[]) {
  return ["finance", gameSessionId, ...rest] as const;
}

export function useIncomeStatementQuery(
  gameSessionId: string,
  companyId: string,
  startDay: number,
  endDay: number,
) {
  return useQuery({
    queryKey: financeQueryKey(gameSessionId, "incomeStatement", companyId, startDay, endDay),
    queryFn: () => fetchIncomeStatement(gameSessionId, companyId, startDay, endDay),
  });
}

export function useCashFlowStatementQuery(
  gameSessionId: string,
  companyId: string,
  startDay: number,
  endDay: number,
) {
  return useQuery({
    queryKey: financeQueryKey(gameSessionId, "cashFlowStatement", companyId, startDay, endDay),
    queryFn: () => fetchCashFlowStatement(gameSessionId, companyId, startDay, endDay),
  });
}

export function useBalanceSheetQuery(gameSessionId: string, companyId: string) {
  return useQuery({
    queryKey: financeQueryKey(gameSessionId, "balanceSheet", companyId),
    queryFn: () => fetchBalanceSheet(gameSessionId, companyId),
  });
}

function useInvalidateFinance(gameSessionId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["game", gameSessionId] });
    queryClient.invalidateQueries({ queryKey: ["finance", gameSessionId] });
  };
}

export function useTakeLoanMutation(gameSessionId: string) {
  const invalidate = useInvalidateFinance(gameSessionId);
  return useMutation({
    mutationFn: (input: TakeLoanInput) => takeLoanRequest(gameSessionId, input),
    onSuccess: invalidate,
  });
}

export function useBuyEquipmentMutation(gameSessionId: string) {
  const invalidate = useInvalidateFinance(gameSessionId);
  return useMutation({
    mutationFn: (input: BuyEquipmentInput) => buyEquipmentRequest(gameSessionId, input),
    onSuccess: invalidate,
  });
}
