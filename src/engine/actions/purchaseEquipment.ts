// Player action: purchase equipment (docs/ARCHITECTURE.md §11 Phase 2 —
// "Purchase equipment"). Creates a depreciable FixedAsset; unlike the
// systemic accruals in FinanceSystem, a deliberate purchase the player
// can't afford is rejected outright rather than silently overdrawing cash.

import type { ActionResult } from "@/engine/actions/types";
import type { FixedAsset, GameState } from "@/engine/state/types";

export interface PurchaseEquipmentInput {
  companyId: string;
  name: string;
  cost: number;
  usefulLifeDays: number;
  salvageValue?: number;
  day: number;
}

export function purchaseEquipment(
  state: GameState,
  input: PurchaseEquipmentInput,
  newAssetId: string,
): ActionResult {
  if (input.cost <= 0) throw new Error("purchaseEquipment: cost must be positive");
  if (input.usefulLifeDays <= 0) throw new Error("purchaseEquipment: usefulLifeDays must be positive");

  const salvageValue = input.salvageValue ?? 0;
  if (salvageValue < 0 || salvageValue >= input.cost) {
    throw new Error("purchaseEquipment: salvageValue must be between 0 and cost");
  }

  const company = state.companies.find((c) => c.id === input.companyId);
  if (!company) throw new Error(`purchaseEquipment: unknown company ${input.companyId}`);
  if (company.cash < input.cost) {
    throw new Error("purchaseEquipment: insufficient cash");
  }

  const asset: FixedAsset = {
    id: newAssetId,
    companyId: input.companyId,
    name: input.name,
    cost: input.cost,
    salvageValue,
    purchaseDay: input.day,
    usefulLifeDays: input.usefulLifeDays,
    accumulatedDepreciation: 0,
  };

  const companies = state.companies.map((c) =>
    c.id === company.id ? { ...c, cash: c.cash - input.cost } : c,
  );

  return {
    state: { ...state, companies, fixedAssets: [...state.fixedAssets, asset] },
    events: [
      {
        type: "finance.equipmentPurchased",
        day: input.day,
        companyId: company.id,
        assetId: asset.id,
        name: asset.name,
        cost: asset.cost,
      },
      {
        type: "finance.transactionRecorded",
        day: input.day,
        companyId: company.id,
        category: "equipmentPurchase",
        amount: input.cost,
        cashImpact: -input.cost,
        memo: `Purchased ${input.name}`,
      },
    ],
  };
}
