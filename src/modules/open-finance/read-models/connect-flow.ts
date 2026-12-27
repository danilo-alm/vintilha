import { Money } from "@/modules/transactions/domain/ledger";
import { findInstitution } from "@/modules/institutions/catalog";
import {
  answersTo,
  institutionNamed,
  mostUsedInstitutions,
} from "@/modules/institutions/suggestions";
import type { FinanceInstitution, FinanceResource } from "../ports";
import type { ConnectionsView } from "./connections";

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

/** The banks still to be connected. One that is authorized or being authorized is already here. */
export function banksToConnect({
  institutions,
  connections,
}: Pick<ConnectionsView, "institutions" | "connections">) {
  const taken = new Set(
    connections
      .filter(({ status }) => status === "authorised" || status === "pending")
      .map(({ institutionId }) => institutionId),
  );
  return institutions
    .filter(({ id, type }) => type !== "business" && !taken.has(id))
    .map((institution) => ({
      ...institution,
      catalogId: institutionNamed(institution.name)?.id ?? null,
    }));
}
type Bank = ReturnType<typeof banksToConnect>[number];

const namesOf = (bank: Bank) => {
  const known = findInstitution(bank.catalogId ?? "");
  return [
    bank.name,
    bank.organizationName,
    bank.parentOrganizationName,
    known?.name,
    known?.shortName,
    ...(known?.aliases ?? []),
  ].filter((name): name is string => !!name);
};

/** The likely banks (D-67) until a name is typed; then every one that it can mean. */
export function banksShown(banks: readonly Bank[], typed: string) {
  if (typed.trim())
    return banks.filter((bank) => answersTo(namesOf(bank), typed));
  const likely = mostUsedInstitutions.flatMap(
    ({ id }) => banks.find(({ catalogId }) => catalogId === id) ?? [],
  );
  return [...likely, ...banks.filter((bank) => !likely.includes(bank))].slice(
    0,
    offered,
  );
}

export const productsOf = (institution: FinanceInstitution | undefined) =>
  (["accounts", "cards", "investments"] as const).filter(
    (product) => !institution || institution.products.includes(product),
  );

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
