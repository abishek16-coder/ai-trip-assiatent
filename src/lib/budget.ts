import { countTripDays } from "./dates";
import { BUDGET_LINE_LABELS, TRAVEL_TYPE_LABELS } from "./options";
import type { AiBudget, BudgetLine, BudgetSummary, TripDay, TripInput } from "./schemas";

/**
 * Budget totals are always computed here, in code — never by the AI.
 * The AI only supplies category estimates and per-activity costs, all in
 * whole INR for the whole group (all travellers combined).
 */
export function computeBudget(
  aiBudget: AiBudget,
  days: TripDay[],
  travellers: number,
  totalBudget: number,
): BudgetSummary {
  const activitiesTotal = days.reduce(
    (sum, day) => sum + day.activities.reduce((daySum, activity) => daySum + Math.round(activity.estimatedCost), 0),
    0,
  );

  const lines: BudgetLine[] = [
    {
      key: "stay",
      label: BUDGET_LINE_LABELS.stay,
      estimatedCost: Math.round(aiBudget.stay.estimatedCost),
      note: aiBudget.stay.note ?? "",
    },
    {
      key: "food",
      label: BUDGET_LINE_LABELS.food,
      estimatedCost: Math.round(aiBudget.food.estimatedCost),
      note: aiBudget.food.note ?? "",
    },
    {
      key: "activities",
      label: BUDGET_LINE_LABELS.activities,
      estimatedCost: activitiesTotal,
      note: "Calculated from the estimated cost of every activity",
    },
    {
      key: "localTransport",
      label: BUDGET_LINE_LABELS.localTransport,
      estimatedCost: Math.round(aiBudget.localTransport.estimatedCost),
      note: aiBudget.localTransport.note ?? "",
    },
    {
      key: "miscellaneous",
      label: BUDGET_LINE_LABELS.miscellaneous,
      estimatedCost: Math.round(aiBudget.miscellaneous.estimatedCost),
      note: aiBudget.miscellaneous.note ?? "",
    },
  ];

  const totalEstimatedCost = lines.reduce((sum, line) => sum + line.estimatedCost, 0);
  const safeTravellers = Math.max(1, Math.round(travellers));
  const perPersonCost = Math.round(totalEstimatedCost / safeTravellers);
  const remaining = totalBudget - totalEstimatedCost;
  const withinBudget = totalEstimatedCost <= totalBudget;
  const overBy = withinBudget ? 0 : totalEstimatedCost - totalBudget;
  const budgetUsedPercent =
    totalBudget > 0 ? Math.min(100, Math.max(0, Math.round((totalEstimatedCost / totalBudget) * 100))) : 100;

  return {
    currency: "INR",
    lines,
    activitiesTotal,
    totalEstimatedCost,
    perPersonCost,
    totalBudget,
    remaining,
    withinBudget,
    overBy,
    budgetUsedPercent,
  };
}

/** Default trip title derived from the form inputs (users can edit it later). */
export function buildTripTitle(input: Pick<TripInput, "destination" | "startDate" | "endDate" | "travelType">): string {
  const days = countTripDays(input.startDate, input.endDate);
  const style = TRAVEL_TYPE_LABELS[input.travelType].toLowerCase();
  return `${days}-day ${style} trip to ${input.destination}`;
}

export function formatBudgetStatus(budget: BudgetSummary): string {
  if (budget.withinBudget) {
    return `Within budget — ${budget.remaining.toLocaleString("en-IN")} INR left over`;
  }
  return `Over budget by ₹${budget.overBy.toLocaleString("en-IN")}`;
}
