import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import { Money } from "@/modules/transactions/domain/ledger";
import type {
  budgetChangeSchema,
  budgetDetailsSchema,
  dismissSchema,
  envelopeAllocationSchema,
  envelopeSchema,
  goalActionSchema,
  goalDetailsSchema,
  recurrenceActionSchema,
  recurrenceDetailsSchema,
  scenarioChangeSchema,
  scenarioDetailsSchema,
} from "../contracts/validation";
import type { Budget, Envelope } from "../domain/budget";
import { addDays } from "../domain/calendar";
import { reserved, type Goal } from "../domain/goal";
import { seriesDates, type Recurrence } from "../domain/recurrence";
import type { PlanningState, Scenario } from "../domain/state";

type NewId = Pick<CommandContext, "newId">;
const conflict = (
  collection:
    | "planning.budgets"
    | "planning.goals"
    | "planning.recurrences"
    | "planning.scenarios"
    | "planning.envelopes",
  id: string,
) => new ApplicationFailure("conflict", { collection, id });

// ---- budgets ----

export function createBudget(
  state: PlanningState,
  input: z.infer<typeof budgetDetailsSchema>,
  context: NewId,
): Budget {
  if (state.budgets.length >= 200) throw new ApplicationFailure("capacity");
  const budget: Budget = {
    ...input,
    id: context.newId(),
    version: 0,
    archived: false,
  };
  state.budgets.push(budget);
  return budget;
}

export function changeBudget(
  state: PlanningState,
  input: { id: string; change: z.infer<typeof budgetChangeSchema> },
): Budget {
  const { id, change } = input;
  const budget = state.budgets.find((item) => item.id === id);
  if (!budget) throw new ApplicationFailure("notFound");
  if (budget.version !== change.version) throw conflict("planning.budgets", id);
  if (change.action === "edit") Object.assign(budget, change.details);
  else budget.archived = change.archived;
  return budget;
}

// ---- recurrences ----

export function createRecurrence(
  state: PlanningState,
  input: z.infer<typeof recurrenceDetailsSchema>,
  context: NewId,
): Recurrence {
  if (state.recurrences.length >= 300) throw new ApplicationFailure("capacity");
  const recurrence: Recurrence = {
    ...input,
    id: context.newId(),
    version: 0,
    exceptions: [],
    links: [],
  };
  state.recurrences.push(recurrence);
  return recurrence;
}

/**
 * Edits a series, starts new terms from a date, skips, overrides or restores one occurrence,
 * links or unlinks its payment, or (de)activates it. `entry` is the posted movement to link.
 */
export function changeRecurrence(
  state: PlanningState,
  input: {
    id: string;
    change: z.infer<typeof recurrenceActionSchema>;
    entry?: { status: string; kind: string; accountId: string };
  },
  context: NewId,
): Recurrence {
  const { id, change, entry } = input;
  const recurrence = state.recurrences.find((item) => item.id === id);
  if (!recurrence) throw new ApplicationFailure("notFound");
  if (recurrence.version !== change.version)
    throw conflict("planning.recurrences", id);
  const inSeries = (date: string) =>
    seriesDates(recurrence, date, date).length === 1;
  switch (change.action) {
    case "edit":
      Object.assign(recurrence, change.details);
      return recurrence;
    case "changeFuture": {
      // The past stays as it was; a new series starts at `from` with the new terms.
      const start =
        change.details.startDate >= change.from
          ? change.details.startDate
          : change.from;
      if (change.from <= recurrence.startDate) recurrence.active = false;
      else recurrence.endDate = addDays(change.from, -1);
      const next: Recurrence = {
        ...change.details,
        startDate: start,
        id: context.newId(),
        version: 0,
        exceptions: [],
        links: [],
      };
      state.recurrences.push(next);
      return next;
    }
    case "skip":
    case "override":
      if (!inSeries(change.date)) throw new ApplicationFailure("invalid");
      recurrence.exceptions = [
        ...recurrence.exceptions.filter((e) => e.date !== change.date),
        change.action === "skip"
          ? { date: change.date, action: "skip" }
          : { date: change.date, action: "override", amount: change.amount },
      ];
      return recurrence;
    case "restoreOccurrence":
      recurrence.exceptions = recurrence.exceptions.filter(
        (e) => e.date !== change.date,
      );
      return recurrence;
    case "link": {
      if (!inSeries(change.date)) throw new ApplicationFailure("invalid");
      if (!entry || entry.status !== "posted" || entry.kind !== recurrence.kind)
        throw new ApplicationFailure("invalid");
      // One payment realizes one obligation: never linked twice anywhere.
      if (
        state.recurrences.some((r) =>
          r.links.some(
            (l) =>
              l.entryId === change.entryId &&
              !(r.id === id && l.date === change.date),
          ),
        )
      )
        throw new ApplicationFailure("conflict");
      recurrence.links = [
        ...recurrence.links.filter((l) => l.date !== change.date),
        { date: change.date, entryId: change.entryId },
      ];
      return recurrence;
    }
    case "unlink":
      recurrence.links = recurrence.links.filter((l) => l.date !== change.date);
      return recurrence;
    case "setActive":
      recurrence.active = change.active;
      if (change.endDate !== undefined) recurrence.endDate = change.endDate;
      if (recurrence.endDate && recurrence.endDate < recurrence.startDate)
        throw new ApplicationFailure("invalid");
      return recurrence;
  }
}

/** Links the movement that paid an occurrence, replacing a previous link on that date. */
export function linkPaidOccurrence(
  state: PlanningState,
  input: { id: string; date: string; entryId: string },
) {
  const target = state.recurrences.find((item) => item.id === input.id);
  if (!target) throw new ApplicationFailure("notFound");
  target.links = [
    ...target.links.filter((link) => link.date !== input.date),
    { date: input.date, entryId: input.entryId },
  ];
}

export function dismissSuggestion(
  state: PlanningState,
  input: z.infer<typeof dismissSchema>,
  context: NewId,
) {
  const found = state.dismissals.find((d) => d.key === input.key);
  if (found) found.signature = input.signature;
  else {
    if (state.dismissals.length >= 500)
      throw new ApplicationFailure("capacity");
    state.dismissals.push({ id: context.newId(), version: 0, ...input });
  }
  return { dismissed: true as const };
}

// ---- goals ----

export function createGoal(
  state: PlanningState,
  input: z.infer<typeof goalDetailsSchema>,
  context: NewId,
): Goal {
  if (state.goals.length >= 200) throw new ApplicationFailure("capacity");
  const goal: Goal = {
    ...input,
    id: context.newId(),
    version: 0,
    status: "active",
    contributions: [],
  };
  state.goals.push(goal);
  return goal;
}

/**
 * Edits a goal, changes its status or records a contribution once per `requestId`. A withdrawal
 * never takes the reserved amount below zero.
 */
export function changeGoal(
  state: PlanningState,
  input: { id: string; change: z.infer<typeof goalActionSchema> },
): Goal {
  const { id, change } = input;
  const goal = state.goals.find((item) => item.id === id);
  if (!goal) throw new ApplicationFailure("notFound");
  if (change.action === "contribute") {
    // A repeated request returns the contribution already recorded.
    if (goal.contributions.some((c) => c.id === change.requestId)) return goal;
  }
  if (goal.version !== change.version) throw conflict("planning.goals", id);
  if (change.action === "edit") Object.assign(goal, change.details);
  else if (change.action === "contribute") {
    if (goal.status !== "active") throw new ApplicationFailure("invalid");
    if (goal.contributions.length >= 1000)
      throw new ApplicationFailure("capacity");
    if (reserved(goal).plus(change.amount).lt(0))
      throw new ApplicationFailure("invalid");
    goal.contributions.push({
      id: change.requestId,
      date: change.date,
      amount: change.amount,
      note: change.note,
    });
  } else goal.status = change.status;
  return goal;
}

// ---- scenarios ----

export function createScenario(
  state: PlanningState,
  input: z.infer<typeof scenarioDetailsSchema>,
  context: NewId,
): Scenario {
  if (state.scenarios.length >= 100) throw new ApplicationFailure("capacity");
  const scenario: Scenario = {
    ...input,
    id: context.newId(),
    version: 0,
    archived: false,
  };
  state.scenarios.push(scenario);
  return scenario;
}

export function changeScenario(
  state: PlanningState,
  input: { id: string; change: z.infer<typeof scenarioChangeSchema> },
): Scenario {
  const { id, change } = input;
  const scenario = state.scenarios.find((item) => item.id === id);
  if (!scenario) throw new ApplicationFailure("notFound");
  if (scenario.version !== change.version)
    throw conflict("planning.scenarios", id);
  if (change.action === "edit") Object.assign(scenario, change.details);
  else scenario.archived = change.archived;
  return scenario;
}

// ---- envelopes ----

export function createEnvelope(
  state: PlanningState,
  input: z.infer<typeof envelopeSchema>,
  context: NewId,
): Envelope {
  if (state.envelopes.length >= 100) throw new ApplicationFailure("capacity");
  const envelope: Envelope = {
    ...input,
    id: context.newId(),
    version: 0,
    archived: false,
    allocations: {},
  };
  state.envelopes.push(envelope);
  return envelope;
}

/**
 * Allocates, renames, archives or moves money between envelopes. Moving changes no total: both
 * envelopes change in the same operation.
 */
export function changeEnvelope(
  state: PlanningState,
  input: { id: string; change: z.infer<typeof envelopeAllocationSchema> },
): Envelope {
  const { id, change } = input;
  const envelope = state.envelopes.find((item) => item.id === id);
  if (!envelope) throw new ApplicationFailure("notFound");
  if (envelope.version !== change.version)
    throw conflict("planning.envelopes", id);
  if (change.action === "allocate")
    envelope.allocations[change.month] = change.amount;
  else if (change.action === "edit") {
    envelope.name = change.name;
    envelope.categoryIds = change.categoryIds;
  } else if (change.action === "move") {
    const other = state.envelopes.find((item) => item.id === change.toId);
    if (!other || other.id === id) throw new ApplicationFailure("notFound");
    const value = new Money(change.amount);
    envelope.allocations[change.month] = new Money(
      envelope.allocations[change.month] ?? "0",
    )
      .minus(value)
      .toFixed(2);
    other.allocations[change.month] = new Money(
      other.allocations[change.month] ?? "0",
    )
      .plus(value)
      .toFixed(2);
  } else envelope.archived = change.archived;
  return envelope;
}
