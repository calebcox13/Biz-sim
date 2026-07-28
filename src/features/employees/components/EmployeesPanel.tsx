"use client";

import { Card } from "@/components/ui/Card";
import { StatTile } from "@/components/ui/StatTile";
import { formatCurrency } from "@/lib/format";
import type { Employee } from "@/engine";
import { EmployeeCard } from "@/features/employees/components/EmployeeCard";
import { HirePanel } from "@/features/employees/components/HirePanel";

export function EmployeesPanel({
  gameSessionId,
  companyId,
  employees,
}: {
  gameSessionId: string;
  companyId: string;
  employees: Employee[];
}) {
  const active = employees.filter((e) => e.status === "active");
  const avgHappiness = active.length
    ? active.reduce((sum, e) => sum + e.happiness, 0) / active.length
    : null;
  const dailyPayroll = active.reduce((sum, e) => sum + e.wage, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-4">
        <StatTile label="Headcount" value={String(active.length)} />
        <StatTile
          label="Team Morale"
          value={avgHappiness === null ? "—" : Math.round(avgHappiness).toString()}
          tone={avgHappiness !== null && avgHappiness < 40 ? "negative" : "neutral"}
        />
        <StatTile label="Daily Payroll" value={formatCurrency(dailyPayroll)} />
      </div>

      {active.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">No employees yet. Hire your first below.</p>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {active.map((employee) => (
            <EmployeeCard key={employee.id} gameSessionId={gameSessionId} employee={employee} />
          ))}
        </div>
      )}

      <HirePanel gameSessionId={gameSessionId} companyId={companyId} />
    </div>
  );
}
