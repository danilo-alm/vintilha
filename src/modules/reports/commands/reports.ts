import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import type { scheduleSchema } from "../contracts/validation";
import type {
  PeriodClosing,
  ReportDocument,
  ReportSchedule,
  ReportsState,
  ReportVersion,
} from "../domain/state";

type NewId = Pick<CommandContext, "newId">;

/** Sequential per type and period: regenerating adds a version, never replaces one. */
export function appendReportVersion(
  state: ReportsState,
  input: { document: ReportDocument; origin: ReportVersion["origin"] },
  context: NewId,
): ReportVersion {
  const { document, origin } = input;
  if (state.versions.length >= 2000) throw new ApplicationFailure("capacity");
  const number =
    state.versions
      .filter(
        (v) =>
          v.type === document.type &&
          v.from === document.from &&
          v.to === document.to,
      )
      .reduce((max, v) => Math.max(max, v.number), 0) + 1;
  const version: ReportVersion = {
    id: context.newId(),
    version: 0,
    type: document.type,
    from: document.from,
    to: document.to,
    number,
    generatedAt: document.generatedAt,
    origin,
    document,
  };
  state.versions.push(version);
  return version;
}

export function createSchedule(
  state: ReportsState,
  input: z.infer<typeof scheduleSchema>,
  context: NewId,
): ReportSchedule {
  if (state.schedules.length >= 20) throw new ApplicationFailure("capacity");
  const schedule: ReportSchedule = {
    ...input,
    id: context.newId(),
    version: 0,
    active: true,
  };
  state.schedules.push(schedule);
  return schedule;
}

export function setScheduleActive(
  state: ReportsState,
  input: { id: string; active: boolean },
) {
  const schedule = state.schedules.find((item) => item.id === input.id);
  if (!schedule) throw new ApplicationFailure("notFound");
  schedule.active = input.active;
  return schedule;
}

/**
 * Generates one due occurrence of a schedule and advances it. Rechecked under the lock: two
 * deliveries of the same occurrence generate one version.
 */
export function runScheduleOccurrence(
  state: ReportsState,
  input: {
    schedule: Pick<ReportSchedule, "id" | "version" | "nextRun">;
    document: ReportDocument;
    nextRun: string;
  },
  context: NewId,
): string | null {
  const current = state.schedules.find((item) => item.id === input.schedule.id);
  if (
    !current ||
    !current.active ||
    current.version !== input.schedule.version ||
    current.nextRun !== input.schedule.nextRun
  )
    return null;
  const version = appendReportVersion(
    state,
    { document: input.document, origin: "schedule" },
    context,
  );
  current.nextRun = input.nextRun;
  return version.id;
}

/** Closes a month with its totals and report; later changes show as a difference. */
export function closePeriod(
  state: ReportsState,
  input: {
    month: string;
    note: string;
    document: ReportDocument;
    totals: { income: string; expense: string; result: string };
  },
  context: NewId,
): PeriodClosing {
  const previous = state.closings.find((item) => item.month === input.month);
  if (previous?.status === "closed") throw new ApplicationFailure("conflict");
  const version = appendReportVersion(
    state,
    { document: input.document, origin: "closing" },
    context,
  );
  const values = {
    status: "closed" as const,
    closedAt: input.document.generatedAt,
    note: input.note,
    reportVersionId: version.id,
    totals: input.totals,
  };
  if (previous) return Object.assign(previous, values);
  const closing: PeriodClosing = {
    ...values,
    id: context.newId(),
    version: 0,
    month: input.month,
  };
  state.closings.push(closing);
  return closing;
}

export function reopenPeriod(state: ReportsState, input: { id: string }) {
  const closing = state.closings.find((item) => item.id === input.id);
  if (!closing) throw new ApplicationFailure("notFound");
  closing.status = "reopened";
  return closing;
}
