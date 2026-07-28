import { describe, expect, it } from "vitest";
import {
  buildBalanceSheet,
  buildCashFlowStatement,
  buildIncomeStatement,
} from "@/engine/finance/statements";
import type { TransactionLine } from "@/engine/finance/types";
import type { Company, FixedAsset, Loan } from "@/engine/state/types";

const COMPANY_ID = "co-1";

function line(overrides: Partial<TransactionLine>): TransactionLine {
  return {
    companyId: COMPANY_ID,
    day: 1,
    category: "operatingExpense",
    amount: 0,
    cashImpact: 0,
    memo: "",
    ...overrides,
  };
}

describe("buildIncomeStatement", () => {
  it("computes gross profit, operating income, pretax income, and net income", () => {
    const lines: TransactionLine[] = [
      line({ category: "revenue", amount: 1000, cashImpact: 1000 }),
      line({ category: "cogs", amount: 300, cashImpact: -300 }),
      line({ category: "operatingExpense", amount: 200, cashImpact: -200 }),
      line({ category: "depreciation", amount: 50, cashImpact: 0 }),
      line({ category: "interestExpense", amount: 40, cashImpact: -40 }),
      line({ category: "taxExpense", amount: 82, cashImpact: -82 }),
    ];

    const statement = buildIncomeStatement(COMPANY_ID, lines, 1, 1);

    expect(statement.revenue).toBe(1000);
    expect(statement.cogs).toBe(300);
    expect(statement.grossProfit).toBe(700);
    expect(statement.operatingIncome).toBe(450); // 700 - 200 - 50
    expect(statement.pretaxIncome).toBe(410); // 450 - 40
    expect(statement.netIncome).toBe(328); // 410 - 82
  });

  it("only includes transactions within [periodStartDay, periodEndDay]", () => {
    const lines: TransactionLine[] = [
      line({ day: 1, category: "operatingExpense", amount: 10 }),
      line({ day: 15, category: "operatingExpense", amount: 20 }),
      line({ day: 31, category: "operatingExpense", amount: 40 }),
    ];

    const statement = buildIncomeStatement(COMPANY_ID, lines, 1, 30);
    expect(statement.operatingExpenses).toBe(30);
  });

  it("breaks payroll out as its own line, separate from other opex", () => {
    const lines: TransactionLine[] = [
      line({ category: "revenue", amount: 2000, cashImpact: 2000 }),
      line({ category: "payroll", amount: 600, cashImpact: -600 }),
      line({ category: "operatingExpense", amount: 100, cashImpact: -100 }),
      line({ category: "employeeMistake", amount: 50, cashImpact: -50 }),
      line({ category: "training", amount: 75, cashImpact: -75 }),
    ];

    const statement = buildIncomeStatement(COMPANY_ID, lines, 1, 1);

    expect(statement.payroll).toBe(600);
    // employeeMistake + training fold into the generic opex bucket, not payroll.
    expect(statement.operatingExpenses).toBe(225); // 100 + 50 + 75
    expect(statement.operatingIncome).toBe(2000 - 600 - 225); // grossProfit - payroll - opex
  });

  it("ignores transactions belonging to a different company", () => {
    const lines: TransactionLine[] = [
      line({ companyId: "other-co", category: "revenue", amount: 5000 }),
      line({ companyId: COMPANY_ID, category: "revenue", amount: 100 }),
    ];
    const statement = buildIncomeStatement(COMPANY_ID, lines, 1, 1);
    expect(statement.revenue).toBe(100);
  });
});

describe("buildCashFlowStatement", () => {
  it("buckets cash impacts into operating / investing / financing", () => {
    const lines: TransactionLine[] = [
      line({ category: "revenue", amount: 500, cashImpact: 500 }),
      line({ category: "operatingExpense", amount: 100, cashImpact: -100 }),
      line({ category: "equipmentPurchase", amount: 2000, cashImpact: -2000 }),
      line({ category: "loanProceeds", amount: 5000, cashImpact: 5000 }),
      line({ category: "loanPrincipalRepayment", amount: 50, cashImpact: -50 }),
    ];

    const cf = buildCashFlowStatement(COMPANY_ID, lines, 1, 1);

    expect(cf.operatingCashFlow).toBe(400);
    expect(cf.investingCashFlow).toBe(-2000);
    expect(cf.financingCashFlow).toBe(4950);
    expect(cf.netCashChange).toBe(400 - 2000 + 4950);
  });

  it("treats payroll and employee mistakes as operating cash flow", () => {
    const lines: TransactionLine[] = [
      line({ category: "revenue", amount: 1000, cashImpact: 1000 }),
      line({ category: "payroll", amount: 300, cashImpact: -300 }),
      line({ category: "employeeMistake", amount: 40, cashImpact: -40 }),
      line({ category: "training", amount: 60, cashImpact: -60 }),
    ];

    const cf = buildCashFlowStatement(COMPANY_ID, lines, 1, 1);
    expect(cf.operatingCashFlow).toBe(600); // 1000 - 300 - 40 - 60
  });
});

describe("buildBalanceSheet", () => {
  function company(overrides: Partial<Company> = {}): Company {
    return {
      id: COMPANY_ID,
      isPlayer: true,
      aiArchetype: null,
      name: "Test Co",
      industryId: "window-cleaning",
      cash: 10_000,
      brandReputation: 50,
      foundedDay: 0,
      paidInCapital: 15_000,
      retainedEarnings: -5_000,
      dailyOverhead: 40,
      price: 90,
      ...overrides,
    };
  }

  it("balances: totalAssets == totalLiabilities + totalEquity", () => {
    const loans: Loan[] = [
      {
        id: "loan-1",
        companyId: COMPANY_ID,
        principal: 5000,
        remainingPrincipal: 3000,
        annualRate: 0.08,
        dailyPayment: 20,
        startDay: 0,
        termDays: 365,
        status: "active",
      },
    ];
    const fixedAssets: FixedAsset[] = [
      {
        id: "asset-1",
        companyId: COMPANY_ID,
        name: "Van",
        cost: 4000,
        salvageValue: 0,
        purchaseDay: 0,
        usefulLifeDays: 400,
        accumulatedDepreciation: 1000,
      },
    ];

    const sheet = buildBalanceSheet(company(), loans, fixedAssets, 30);

    expect(sheet.fixedAssetsNet).toBe(3000); // 4000 - 1000
    expect(sheet.totalAssets).toBe(13_000); // 10000 cash + 3000 net fixed assets
    expect(sheet.loansPayable).toBe(3000);
    expect(sheet.totalEquity).toBe(10_000); // 15000 + (-5000)
    expect(sheet.totalAssets).toBeCloseTo(sheet.totalLiabilities + sheet.totalEquity, 6);
  });

  it("excludes paid-off loans from liabilities", () => {
    const loans: Loan[] = [
      {
        id: "loan-1",
        companyId: COMPANY_ID,
        principal: 5000,
        remainingPrincipal: 0,
        annualRate: 0.08,
        dailyPayment: 20,
        startDay: 0,
        termDays: 250,
        status: "paidOff",
      },
    ];
    const sheet = buildBalanceSheet(company(), loans, [], 300);
    expect(sheet.loansPayable).toBe(0);
  });
});
