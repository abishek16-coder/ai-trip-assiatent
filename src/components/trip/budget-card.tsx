import { CircleDollarSign, Info, TriangleAlert, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BudgetSummary } from "@/lib/schemas";
import { formatInr } from "@/lib/utils";

// Ink tints in steps of emphasis, with the single amber accent for food & drink.
const LINE_COLORS: Record<string, string> = {
  stay: "bg-foreground",
  food: "bg-accent",
  activities: "bg-foreground/60",
  localTransport: "bg-foreground/40",
  miscellaneous: "bg-foreground/25",
};

/**
 * Code-computed budget breakdown. Shows totals, per-person share for the whole
 * group, and a clear warning when the estimate exceeds the traveller's budget.
 */
export function BudgetCard({ budget, travellers }: { budget: BudgetSummary; travellers: number }) {
  const lineTotal = budget.lines.reduce((sum, line) => sum + line.estimatedCost, 0);
  const over = !budget.withinBudget;

  return (
    <Card
      className={`gap-0 rounded-2xl border py-0 paper-shadow ${over ? "border-destructive/40" : "border-border"}`}
      data-testid="budget-card"
    >
      <CardHeader className="gap-1.5 border-b border-border/70 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 font-heading text-lg font-semibold">
            <span className="flex size-8 items-center justify-center rounded-full border border-border bg-background text-primary">
              <Wallet className="size-4" aria-hidden="true" />
            </span>
            Estimated budget
          </CardTitle>
          <Badge
            variant={over ? "destructive" : "secondary"}
            className="h-auto px-2.5 py-1 text-xs"
            data-testid="budget-status"
          >
            {over ? (
              <>
                <TriangleAlert aria-hidden="true" /> Over budget
              </>
            ) : (
              "Within budget"
            )}
          </Badge>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          All amounts are estimates for {travellers} traveller{travellers === 1 ? "" : "s"} combined, in Indian Rupees.
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-5 px-5 py-5">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div>
            <p className="eyebrow text-muted-foreground">Estimated total</p>
            <p className="mt-1 font-heading text-3xl font-semibold tracking-tight text-foreground" data-testid="budget-total">
              {formatInr(budget.totalEstimatedCost)}
            </p>
          </div>
          <div className="text-right">
            <p className="eyebrow text-muted-foreground">Your budget</p>
            <p className="mt-1 font-heading text-xl font-semibold text-foreground" data-testid="budget-limit">
              {formatInr(budget.totalBudget)}
            </p>
          </div>
        </div>

        <div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={budget.budgetUsedPercent}
            aria-label={`Budget used: ${budget.budgetUsedPercent}%`}
          >
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${over ? "bg-destructive" : "bg-accent"}`}
              style={{ width: `${Math.max(2, budget.budgetUsedPercent)}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{budget.budgetUsedPercent}% of your budget used</span>
            {over ? (
              <span className="font-medium text-destructive">Over by {formatInr(budget.overBy)}</span>
            ) : (
              <span className="font-medium text-foreground">{formatInr(budget.remaining)} left over</span>
            )}
          </div>
        </div>

        {over ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/35 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
            data-testid="budget-over-warning"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              <span className="font-semibold">
                This plan is estimated to cost {formatInr(budget.overBy)} more than your budget.
              </span>{" "}
              You can lower the budget-heavy choices by regenerating expensive days, or edit the trip to raise your
              budget. Prices are estimates, so treat this as a planning warning, not a bill.
            </p>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border/70 bg-muted/40 px-3.5 py-3 text-sm">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <CircleDollarSign className="size-4" aria-hidden="true" /> Per person
          </span>
          <span className="font-heading text-lg font-semibold text-foreground" data-testid="budget-per-person">
            {formatInr(budget.perPersonCost)}
          </span>
          <span className="basis-full text-xs text-muted-foreground">
            ≈ {formatInr(budget.totalEstimatedCost)} ÷ {travellers} rounded to the nearest rupee
          </span>
        </div>

        <div>
          <div className="eyebrow flex items-center justify-between text-muted-foreground">
            <span>Where the money goes</span>
            <span>Estimate</span>
          </div>
          <ul className="mt-2 divide-y divide-border/70" data-testid="budget-lines">
            {budget.lines.map((line) => {
              const share = lineTotal > 0 ? Math.round((line.estimatedCost / lineTotal) * 100) : 0;
              return (
                <li key={line.key} className="py-3" data-testid={`budget-line-${line.key}`}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-foreground">{line.label}</span>
                    <span className="shrink-0 font-mono text-sm tabular-nums text-foreground">
                      {formatInr(line.estimatedCost)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <div
                        className={`h-full rounded-full ${LINE_COLORS[line.key] ?? LINE_COLORS.stay}`}
                        style={{ width: `${Math.max(line.estimatedCost > 0 ? 3 : 0, share)}%` }}
                      />
                    </div>
                    <span className="w-9 text-right text-[11px] tabular-nums text-muted-foreground">{share}%</span>
                  </div>
                  {line.note ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{line.note}</p> : null}
                </li>
              );
            })}
          </ul>
        </div>

        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          Totals and the per-person share are calculated by Payanam in code from category and activity estimates. They
          are planning estimates, not quotes, and exclude travel from your starting city.
        </p>
      </CardContent>
    </Card>
  );
}
