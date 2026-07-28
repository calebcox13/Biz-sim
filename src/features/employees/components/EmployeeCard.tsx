"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatBar } from "@/components/ui/StatBar";
import { formatCurrency } from "@/lib/format";
import type { Employee } from "@/engine";
import {
  useFireEmployeeMutation,
  useGiveRaiseMutation,
  usePromoteEmployeeMutation,
  useTrainEmployeeMutation,
} from "@/features/employees/api/useEmployees";

type ActiveAction = "raise" | "promote" | "train" | null;

export function EmployeeCard({
  gameSessionId,
  employee,
}: {
  gameSessionId: string;
  employee: Employee;
}) {
  const [active, setActive] = useState<ActiveAction>(null);
  const [newWage, setNewWage] = useState(Math.round(employee.wage * 1.1));
  const [newRole, setNewRole] = useState(employee.role);
  const [trainingCost, setTrainingCost] = useState(200);

  const giveRaise = useGiveRaiseMutation(gameSessionId);
  const promote = usePromoteEmployeeMutation(gameSessionId);
  const train = useTrainEmployeeMutation(gameSessionId);
  const fire = useFireEmployeeMutation(gameSessionId);

  const wageGap = (employee.wage - employee.wageExpectation) / employee.wageExpectation;
  const underpaid = wageGap < -0.1;

  function toggle(action: ActiveAction) {
    setActive((prev) => (prev === action ? null : action));
  }

  async function submitRaise(e: React.FormEvent) {
    e.preventDefault();
    await giveRaise.mutateAsync({ employeeId: employee.id, companyId: employee.companyId, newWage });
    setActive(null);
  }

  async function submitPromote(e: React.FormEvent) {
    e.preventDefault();
    if (!newRole.trim()) return;
    await promote.mutateAsync({
      employeeId: employee.id,
      companyId: employee.companyId,
      newRole: newRole.trim(),
      newWage,
    });
    setActive(null);
  }

  async function submitTrain(e: React.FormEvent) {
    e.preventDefault();
    await train.mutateAsync({ employeeId: employee.id, companyId: employee.companyId, cost: trainingCost });
    setActive(null);
  }

  async function handleFire() {
    await fire.mutateAsync({ employeeId: employee.id, companyId: employee.companyId });
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-semibold">{employee.name}</p>
          <p className="text-xs text-muted">
            {employee.role} · {employee.personality} · skill {Math.round(employee.skill)}
          </p>
        </div>
        <div className="text-right">
          <p className="tabular-nums">{formatCurrency(employee.wage)}/day</p>
          {underpaid && <p className="text-xs text-danger">wants more pay</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <StatBar label="Happiness" value={employee.happiness} />
        <StatBar label="Loyalty" value={employee.loyalty} />
        <StatBar label="Stress" value={employee.stress} invert />
        <StatBar label="Burnout" value={employee.burnout} invert />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => toggle("raise")}>
          Raise
        </Button>
        <Button variant="secondary" onClick={() => toggle("promote")}>
          Promote
        </Button>
        <Button variant="secondary" onClick={() => toggle("train")}>
          Train
        </Button>
        <Button variant="ghost" onClick={handleFire} disabled={fire.isPending}>
          {fire.isPending ? "Firing…" : "Fire"}
        </Button>
      </div>

      {active === "raise" && (
        <form onSubmit={submitRaise} className="flex items-end gap-2 pt-2 border-t border-card-border">
          <label className="flex flex-col gap-1 text-xs flex-1">
            <span>New daily wage</span>
            <input
              type="number"
              min={employee.wage + 1}
              step="any"
              className="rounded-md border border-card-border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-accent"
              value={newWage}
              onChange={(e) => setNewWage(Number(e.target.value))}
            />
          </label>
          <Button type="submit" disabled={giveRaise.isPending || newWage <= employee.wage}>
            {giveRaise.isPending ? "Saving…" : "Confirm"}
          </Button>
        </form>
      )}

      {active === "promote" && (
        <form onSubmit={submitPromote} className="flex flex-col gap-2 pt-2 border-t border-card-border">
          <label className="flex flex-col gap-1 text-xs">
            <span>New role</span>
            <input
              className="rounded-md border border-card-border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-accent"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              maxLength={80}
            />
          </label>
          <div className="flex items-end gap-2">
            <label className="flex flex-col gap-1 text-xs flex-1">
              <span>New daily wage</span>
              <input
                type="number"
                min={employee.wage + 1}
                step="any"
                className="rounded-md border border-card-border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-accent"
                value={newWage}
                onChange={(e) => setNewWage(Number(e.target.value))}
              />
            </label>
            <Button type="submit" disabled={promote.isPending || newWage <= employee.wage || !newRole.trim()}>
              {promote.isPending ? "Saving…" : "Confirm"}
            </Button>
          </div>
        </form>
      )}

      {active === "train" && (
        <form onSubmit={submitTrain} className="flex items-end gap-2 pt-2 border-t border-card-border">
          <label className="flex flex-col gap-1 text-xs flex-1">
            <span>Training budget</span>
            <input
              type="number"
              min={1}
              step="any"
              className="rounded-md border border-card-border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-accent"
              value={trainingCost}
              onChange={(e) => setTrainingCost(Number(e.target.value))}
            />
          </label>
          <Button type="submit" disabled={train.isPending || trainingCost <= 0}>
            {train.isPending ? "Saving…" : "Confirm"}
          </Button>
        </form>
      )}

      {(giveRaise.isError || promote.isError || train.isError || fire.isError) && (
        <p className="text-sm text-danger">
          {(
            (giveRaise.error ?? promote.error ?? train.error ?? fire.error) as Error
          ).message}
        </p>
      )}
    </Card>
  );
}
