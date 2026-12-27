import { Money } from "@/modules/transactions/domain/ledger";
import { institutions } from "@/modules/institutions/catalog";
import {
  mostUsedInstitutions,
  searchInstitutions,
} from "@/modules/institutions/suggestions";
import type { FinanceResource } from "../ports";
import type { ConnectionsView } from "./connections";

/** Where the person connects the banks and creates the keys. */
export const pluggyAddress = "https://passport.pluggy.ai";

/** The `itemId` of Pluggy. */
export const itemIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
/** The identifier in what was pasted, also with a label or spaces around; null when it is not whole. */
export function itemIdIn(typed: string): string | null {
  const found = typed
    .toLowerCase()
    .match(
      /(?<![0-9a-f-])[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?![0-9a-f-])/gu,
    );
  return found?.length === 1 ? found[0]! : null;
}

export type KeysOutcome = "saved" | "refused";
/** What came of a bank's identifier. Only `linked` changed something. */
export type LinkOutcome =
  | { outcome: "linked"; id: string }
  /** It is already the identifier of this bank. */
  | { outcome: "taken"; bank: string }
  | { outcome: "not-found" }
  | { outcome: "test-only" }
  /** Pluggy no longer accepts the keys. */
  | { outcome: "refused" };

export interface ImportPreview {
  id: string;
  revision: string;
  queriedAt: string;
  status: string;
  warnings: string[];
  issues?: {
    resourceId: string;
    externalId: string;
    date: string;
    description: string;
    reason:
      | "missing-fields"
      | "possible-duplicate"
      | "manual-conflict"
      | "unsupported-movement";
  }[];
  resources: PreviewResource[];
}
export interface PreviewResource {
  externalId: string;
  kind: FinanceResource["kind"];
  name: string;
  currency: string;
  balance: string | null;
  /** The record it was linked to before; null when it is new here. */
  localId?: string | null;
  /** Records the person already keeps by hand that may be this same one. */
  candidates?: { id: string; nickname: string }[];
  /** Closing and due days the bank reports for a card. */
  terms?: { closingDay: number; dueDay: number } | null;
  /** Positions behind the single investments choice. */
  count?: number;
  transactions?: number;
  from?: string | null;
}

/** Which bank: what is offered before anything is typed. */
const offered = 6;

/**
 * The likely banks (D-67) until a name is typed; then every one that it can mean. One that is
 * already here is left out.
 */
export function banksToAdd(
  { connections }: Pick<ConnectionsView, "connections">,
  typed: string,
) {
  const here = new Set(
    connections
      .filter(({ status }) => status !== "revoked")
      .map(({ catalogId }) => catalogId),
  );
  const free = ({ id }: { id: string }) => !here.has(id);
  if (typed.trim()) return searchInstitutions(typed).filter(free);
  const likely = mostUsedInstitutions.filter(free);
  return [
    ...likely,
    ...institutions.filter((bank) => free(bank) && !likely.includes(bank)),
  ].slice(0, offered);
}

/** What the person answered about a resource; `localId` null means it is another one. */
export interface ImportAnswers {
  known: Record<string, string | null>;
  days: Record<string, { closingDay: number; dueDay: number }>;
}
export const noAnswers: ImportAnswers = { known: {}, days: {} };

export const importable = (preview: ImportPreview) =>
  preview.resources.filter((resource) => resource.currency === "BRL");

/** Records that may be this resource and that no other one was already said to be. */
export const candidatesFor = (
  resource: PreviewResource,
  answers: ImportAnswers,
) =>
  resource.localId
    ? []
    : (resource.candidates ?? []).filter(({ id }) =>
        Object.entries(answers.known).every(
          ([externalId, localId]) =>
            externalId === resource.externalId || localId !== id,
        ),
      );

const placeOf = (resource: PreviewResource, answers: ImportAnswers) =>
  resource.localId ?? answers.known[resource.externalId] ?? null;

export interface ImportQuestion {
  key: string;
  type: "known" | "days";
  resource: PreviewResource;
}

/** Only what nobody else can tell: whether it is already here, and the days of a new card. */
export const importQuestions = (
  preview: ImportPreview,
  answers: ImportAnswers,
): ImportQuestion[] =>
  importable(preview).flatMap((resource) => [
    ...(candidatesFor(resource, answers).length
      ? [
          {
            key: `known:${resource.externalId}`,
            type: "known" as const,
            resource,
          },
        ]
      : []),
    ...(resource.kind === "card" &&
    !resource.terms &&
    !placeOf(resource, answers)
      ? [
          {
            key: `days:${resource.externalId}`,
            type: "days" as const,
            resource,
          },
        ]
      : []),
  ]);

const answered = (
  { type, resource }: ImportQuestion,
  { known, days }: ImportAnswers,
) => resource.externalId in (type === "known" ? known : days);

export const nextQuestion = (preview: ImportPreview, answers: ImportAnswers) =>
  importQuestions(preview, answers).find(
    (question) => !answered(question, answers),
  ) ?? null;

/** The body that `confirm` takes: everything in reais, where the person said it goes. */
export const importSelections = (
  preview: ImportPreview,
  answers: ImportAnswers,
) =>
  importable(preview).map((resource) => {
    const localId = placeOf(resource, answers);
    const days = answers.days[resource.externalId];
    return {
      externalId: resource.externalId,
      localId,
      create: localId === null,
      ...(localId === null && !resource.terms && days),
    };
  });

/** What came from the bank, as a sum; without a total when the bank left a value out. */
export function arrivalOf(preview: ImportPreview) {
  const resources = importable(preview);
  const lines = (["account", "investment", "card"] as const).flatMap((kind) => {
    const own = resources.filter((resource) => resource.kind === kind);
    if (!own.length) return [];
    const values = own.map(({ balance }) => balance);
    return [
      {
        kind,
        count: own.reduce((sum, { count }) => sum + (count ?? 1), 0),
        value: values.includes(null)
          ? null
          : values
              .reduce((sum, value) => sum.plus(value!), new Money(0))
              .toFixed(2),
      },
    ];
  });
  const total = lines.some(({ value }) => value === null)
    ? null
    : lines
        .reduce(
          (sum, { kind, value }) =>
            kind === "card" ? sum.minus(value!) : sum.plus(value!),
          new Money(0),
        )
        .toFixed(2);
  return {
    lines,
    total,
    entries: resources.reduce(
      (sum, { transactions }) => sum + (transactions ?? 0),
      0,
    ),
    since: resources.flatMap(({ from }) => from ?? []).sort()[0] ?? null,
  };
}
