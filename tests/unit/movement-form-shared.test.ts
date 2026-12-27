import { describe, expect, it, vi } from "vitest";
import { attachmentLimit } from "@/modules/attachments/contracts/files";
import {
  entryFacts,
  relatedHref,
} from "@/modules/transactions/presentation/entry-detail";
import {
  attachmentFailure,
  attachmentRefusal,
  attachmentSize,
  sendAttachment,
} from "@/modules/transactions/presentation/attachments";
import {
  movementView,
  newMovement,
  type MovementAnswers,
  type MovementContext,
} from "@/modules/transactions/read-models/movement-answers";
import {
  endsBeforeOpening,
  extrasOf,
  movementWrite,
  withExtra,
  withInstallments,
  withKind,
} from "@/modules/transactions/read-models/movement-form";

const [bank, wallet, card, food, request] = Array.from(
  { length: 5 },
  (_, index) => `${index + 1}`.repeat(8) + "-1111-4111-8111-111111111111",
) as [string, string, string, string, string];
const context: MovementContext = {
  accounts: [
    { id: bank, nickname: "Banco", currency: "BRL" },
    { id: wallet, nickname: "Carteira", currency: "BRL" },
  ],
  cards: [{ id: card, nickname: "Cartão", closingDay: 10 }],
  categoryIds: [food],
};
const answers = (over: Partial<MovementAnswers> = {}) =>
  newMovement("2026-11-10", {
    amount: "10.00",
    description: "Pão",
    placeId: bank,
    ...over,
  });
const extras = (over: Partial<MovementAnswers> = {}, recorded = false) =>
  extrasOf(answers(over), movementView(answers(over), context), [], recorded);

describe("what the form of a movement shows and what waits", () => {
  it("offers to a card only what a purchase keeps", () => {
    expect(extras({ placeId: card }).waiting).toEqual(["payee"]);
    expect(extras({ placeId: card, installments: 3 }).waiting).toContain(
      "record",
    );
  });
  it("shows what is already answered and offers the rest", () => {
    const { shows, waiting } = extras({ notes: "Com troco", tagIds: [food] });
    expect(shows).toMatchObject({ notes: true, tags: true, split: false });
    expect(waiting).toEqual(["status", "split", "payee"]);
    expect(extras({}, true).shows.status).toBe(true);
  });
  it("opens a detail from what is already said", () => {
    const start = answers({ categoryId: food });
    let key = 0;
    const open = (extra: Parameters<typeof withExtra>[2]) =>
      withExtra(start, movementView(start, context), extra, () => `${++key}`);
    expect(open("split").parts).toEqual([
      { key: "1", categoryId: food, amount: "", note: "" },
      { key: "2", categoryId: "", amount: "", note: "" },
    ]);
    expect(open("arrival").destinationDate).toBe("2026-11-10");
    expect(open("notes")).toBe(start);
  });
  it("drops the division when the kind has no category", () => {
    const parts = [{ key: "a", categoryId: food, amount: "10.00", note: "" }];
    expect(withKind(answers({ parts }), "transfer").parts).toBeNull();
    expect(withKind(answers({ parts }), "income").parts).toBe(parts);
  });
  it("keeps an installment recorded alone within the new count", () => {
    const alone = answers({
      placeId: card,
      installments: 6,
      installmentNumber: 5,
    });
    const view = movementView(alone, context);
    expect(withInstallments(alone, view, 3).installmentNumber).toBe(3);
    expect(withInstallments(alone, view, 1).installmentNumber).toBeNull();
  });
});

it("warns of each end dated before its opening balance", () => {
  const transfer = answers({ kind: "transfer", destinationId: wallet });
  const view = movementView(transfer, context);
  const ends = (openings: [string, string][]) =>
    endsBeforeOpening(transfer, view, context.accounts, new Map(openings));
  expect(
    ends([
      [bank, "2026-11-10"],
      [wallet, "2026-11-11"],
    ]),
  ).toEqual([{ account: wallet, nickname: "Carteira", opening: "2026-11-11" }]);
  expect(ends([])).toEqual([]);
});

it("writes to the ledger or to the card, and corrects with the version read", () => {
  expect(movementWrite(answers(), context, request)).toMatchObject({
    url: "/api/ledger/entries",
    method: "POST",
    body: { requestId: request, details: { accountId: bank } },
  });
  expect(movementWrite(answers({ placeId: card }), context, request).url).toBe(
    `/api/cards/${card}/charges`,
  );
  const fixed = movementWrite(answers(), context, request, {
    id: food,
    version: 4,
  });
  expect(fixed).toMatchObject({
    url: `/api/ledger/entries/${food}`,
    method: "PATCH",
    body: { version: 4 },
  });
  expect(fixed.body).not.toHaveProperty("requestId");
});

describe("the detail of a movement", () => {
  const entry = {
    kind: "expense" as const,
    amount: "31.20",
    direction: undefined,
    status: "posted" as const,
    date: "2026-11-14",
    payee: "Padaria",
    origin: { original: { description: "PAD 01", payee: "PAD" } },
  } as unknown as Parameters<typeof entryFacts>[0];
  it("signs what left, never a transfer between own accounts", () => {
    expect(entryFacts(entry).value).toBe("-31.20");
    expect(entryFacts({ ...entry, kind: "income" }).value).toBe("31.20");
    expect(entryFacts({ ...entry, kind: "transfer" })).toMatchObject({
      transfer: true,
      value: "31.20",
    });
  });
  it("says whether it counts in the balance", () => {
    expect(entryFacts(entry, "2026-11-15").state).toBe("stateBefore");
    expect(entryFacts(entry, "2026-11-14")).toMatchObject({
      state: "stateDone",
      weekend: true,
    });
    expect(entryFacts({ ...entry, status: "pending" }).state).toBe(
      "statePending",
    );
  });
  it("names the original only when a rule renamed it", () => {
    expect(entryFacts(entry).renamedFrom).toBeNull();
    expect(entryFacts({ ...entry, ruleId: food }).renamedFrom).toBe("PAD");
  });
  it("leads to the same records it lists", () => {
    const from = {
      accountId: bank,
      categoryId: food,
      payee: "Padaria",
      kind: "expense" as const,
    } as Parameters<typeof relatedHref>[0];
    expect(
      relatedHref(from, { by: "category", name: "Mercado", month: "2026-02" }),
    ).toBe(
      `/app/transactions?categoryId=${food}&from=2026-02-01&to=2026-02-28`,
    );
    expect(
      relatedHref(from, { by: "account", name: "Banco", month: null }),
    ).toBe(`/app/transactions?accountId=${bank}`);
    expect(
      relatedHref(from, { by: "payee", name: "Padaria", month: null }),
    ).toContain("/app/transactions/payees/view?");
  });
});

it("tells the size of a receipt and why it did not open", () => {
  expect(attachmentSize(200, "pt-BR")).toMatch(/^1\skB$/);
  expect(attachmentSize(1.5 * 1024 * 1024, "pt-BR")).toMatch(/^1,5\sMB$/);
  // An engine that formats the number as it comes, without rounding.
  class Unrounded {
    format(value: number) {
      return String(value);
    }
  }
  vi.stubGlobal("Intl", { NumberFormat: Unrounded });
  expect(attachmentSize(357_542, "pt-BR")).toBe("349");
  expect(attachmentSize(1.26 * 1024 * 1024, "pt-BR")).toBe("1.3");
  vi.unstubAllGlobals();
  expect([503, 400, 429, 500].map(attachmentFailure)).toEqual([
    "storage",
    "invalid",
    "capacity",
    "failed",
  ]);
});

describe("sending a receipt", () => {
  it("refuses before sending what the server would refuse", () => {
    const type = "image/jpeg";
    expect(attachmentRefusal({ type, size: 1 })).toBeNull();
    expect(attachmentRefusal({ type, size: attachmentLimit })).toBeNull();
    expect(attachmentRefusal({ type, size: attachmentLimit + 1 })).toBe("size");
    expect(attachmentRefusal({ type, size: 0 })).toBe("invalid");
    expect(attachmentRefusal({ type: "image/heic", size: 1 })).toBe("type");
  });
  it("returns the item and the changes, without what only the server uses", async () => {
    const item = {
      id: bank,
      fileName: "recibo.pdf",
      contentType: "application/pdf",
      size: 9,
    };
    const sync = { cursor: 3, changes: [] };
    const post = vi.fn(async () =>
      Response.json({ attachment: { ...item, objectKey: "segredo" }, sync }),
    );
    expect(await sendAttachment(wallet, post)).toEqual({
      attachment: item,
      sync,
    });
    expect(post).toHaveBeenCalledWith(
      `/api/ledger/entries/${wallet}/attachments`,
    );
  });
  it("tells a refusal from a lost connection", async () => {
    expect(
      await sendAttachment(
        wallet,
        async () => new Response(null, { status: 503 }),
      ),
    ).toEqual({ failure: "storage" });
    expect(
      await sendAttachment(wallet, async () => {
        throw new TypeError("offline");
      }),
    ).toEqual({ failure: "failed" });
  });
});
