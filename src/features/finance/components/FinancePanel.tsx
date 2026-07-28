"use client";

import { Card } from "@/components/ui/Card";
import { formatCurrency, formatPercent } from "@/lib/format";
import {
  useBalanceSheetQuery,
  useCashFlowStatementQuery,
  useIncomeStatementQuery,
} from "@/features/finance/api/useFinance";
import { StatementTable, type StatementRow } from "@/features/finance/components/StatementTable";
import { TakeLoanForm } from "@/features/finance/components/TakeLoanForm";
import { BuyEquipmentForm } from "@/features/finance/components/BuyEquipmentForm";
import type { FixedAsset, Loan } from "@/engine";

const STATEMENT_PERIOD_DAYS = 30;

export function FinancePanel({
  gameSessionId,
  companyId,
  currentDay,
  currentInterestRate,
  loans,
  fixedAssets,
}: {
  gameSessionId: string;
  companyId: string;
  currentDay: number;
  currentInterestRate: number;
  loans: Loan[];
  fixedAssets: FixedAsset[];
}) {
  const periodStartDay = Math.max(0, currentDay - (STATEMENT_PERIOD_DAYS - 1));
  const periodEndDay = currentDay;

  const incomeStatement = useIncomeStatementQuery(gameSessionId, companyId, periodStartDay, periodEndDay);
  const cashFlow = useCashFlowStatementQuery(gameSessionId, companyId, periodStartDay, periodEndDay);
  const balanceSheet = useBalanceSheetQuery(gameSessionId, companyId);

  const incomeRows: StatementRow[] = incomeStatement.data
    ? [
        { label: "Revenue", value: incomeStatement.data.revenue },
        { label: "COGS", value: -incomeStatement.data.cogs },
        { label: "Gross profit", value: incomeStatement.data.grossProfit, emphasis: true },
        { label: "Payroll", value: -incomeStatement.data.payroll },
        { label: "Operating expenses", value: -incomeStatement.data.operatingExpenses },
        { label: "Depreciation", value: -incomeStatement.data.depreciation },
        { label: "Operating income (EBIT)", value: incomeStatement.data.operatingIncome, emphasis: true },
        { label: "Interest expense", value: -incomeStatement.data.interestExpense },
        { label: "Pretax income", value: incomeStatement.data.pretaxIncome },
        { label: "Tax expense", value: -incomeStatement.data.taxExpense },
        { label: "Net income", value: incomeStatement.data.netIncome, emphasis: true },
      ]
    : [];

  const cashFlowRows: StatementRow[] = cashFlow.data
    ? [
        { label: "Operating", value: cashFlow.data.operatingCashFlow },
        { label: "Investing", value: cashFlow.data.investingCashFlow },
        { label: "Financing", value: cashFlow.data.financingCashFlow },
        { label: "Net change in cash", value: cashFlow.data.netCashChange, emphasis: true },
      ]
    : [];

  const balanceRows: StatementRow[] = balanceSheet.data
    ? [
        { label: "Cash", value: balanceSheet.data.cash },
        { label: "Fixed assets (net)", value: balanceSheet.data.fixedAssetsNet },
        { label: "Total assets", value: balanceSheet.data.totalAssets, emphasis: true },
        { label: "Loans payable", value: balanceSheet.data.loansPayable },
        { label: "Total liabilities", value: balanceSheet.data.totalLiabilities, emphasis: true },
        { label: "Paid-in capital", value: balanceSheet.data.paidInCapital },
        { label: "Retained earnings", value: balanceSheet.data.retainedEarnings },
        { label: "Total equity", value: balanceSheet.data.totalEquity, emphasis: true },
      ]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <h3 className="text-sm font-semibold mb-3">
            Income statement <span className="text-muted font-normal">(last {STATEMENT_PERIOD_DAYS}d)</span>
          </h3>
          {incomeStatement.isPending ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : (
            <StatementTable rows={incomeRows} />
          )}
        </Card>

        <Card>
          <h3 className="text-sm font-semibold mb-3">
            Cash flow <span className="text-muted font-normal">(last {STATEMENT_PERIOD_DAYS}d)</span>
          </h3>
          {cashFlow.isPending ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : (
            <StatementTable rows={cashFlowRows} />
          )}
        </Card>

        <Card>
          <h3 className="text-sm font-semibold mb-3">
            Balance sheet <span className="text-muted font-normal">(day {currentDay})</span>
          </h3>
          {balanceSheet.isPending ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : (
            <StatementTable rows={balanceRows} />
          )}
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <h3 className="text-sm font-semibold mb-3">Loans</h3>
          {loans.length === 0 ? (
            <p className="text-sm text-muted mb-3">No loans yet.</p>
          ) : (
            <ul className="flex flex-col gap-2 mb-4 text-sm">
              {loans.map((loan) => (
                <li key={loan.id} className="flex items-center justify-between">
                  <span className="text-muted">
                    {formatCurrency(loan.remainingPrincipal)} left of {formatCurrency(loan.principal)} @{" "}
                    {formatPercent(loan.annualRate)}
                  </span>
                  <span className={loan.status === "paidOff" ? "text-success" : ""}>
                    {loan.status === "paidOff" ? "Paid off" : "Active"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <TakeLoanForm
            gameSessionId={gameSessionId}
            companyId={companyId}
            currentInterestRate={currentInterestRate}
          />
        </Card>

        <Card>
          <h3 className="text-sm font-semibold mb-3">Equipment</h3>
          {fixedAssets.length === 0 ? (
            <p className="text-sm text-muted mb-3">No equipment yet.</p>
          ) : (
            <ul className="flex flex-col gap-2 mb-4 text-sm">
              {fixedAssets.map((asset) => (
                <li key={asset.id} className="flex items-center justify-between">
                  <span className="text-muted">{asset.name}</span>
                  <span>
                    {formatCurrency(asset.cost - asset.accumulatedDepreciation)} book value
                  </span>
                </li>
              ))}
            </ul>
          )}
          <BuyEquipmentForm gameSessionId={gameSessionId} companyId={companyId} />
        </Card>
      </div>
    </div>
  );
}
