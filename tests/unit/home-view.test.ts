import { describe, expect, it } from "vitest";
import { axisMarks, trailPath } from "@/lib/trail-path";
import {
  balanceTrail,
  freeTrail,
  type TrailStep,
} from "@/modules/balances/read-models/trail";
import type { BalanceSources } from "@/modules/balances/read-models/balances";
import { spentBy } from "@/modules/overview/read-models/home";
import { freeLines } from "@/modules/planning/read-models/planning";

describe("what was spent, wherever it was paid", () => {
  it("adds accounts and cards of one key and keeps each part exact", () => {
    const items = spentBy(
      [
        { key: "market", amount: "139.85" },
        { key: "health", amount: "86.40" },
      ],
      [
        { key: "market", amount: "0.10" },
        { key: "market", amount: "0.20" },
        { key: null, amount: "500.00" },
      ],
    );
    expect(items.map(({ key, amount }) => [key, amount])).toEqual([
      [null, "500.00"],
      ["market", "140.15"],
      ["health", "86.40"],
    ]);
    expect(items[1]).toMatchObject({ accounts: "139.85", cards: "0.30" });
    expect(items[0]!.shares.cards).toBe(100);
  });
  it("leaves out what a refund brought to zero or below", () => {
    expect(
      spentBy(
        [
          { key: "a", amount: "10.00" },
          { key: "a", amount: "-10.00" },
        ],
        [{ key: "b", amount: "-1.00" }],
      ),
    ).toEqual([]);
  });
});

const free = {
  until: "2026-12-31",
  balance: "1000.00",
  reserved: "100.00",
  amount: "400.00",
  dues: [
    {
      kind: "bill" as const,
      refId: "b",
      name: "Aluguel",
      date: "2026-12-28",
      amount: "300.00",
    },
    {
      kind: "invoice" as const,
      refId: "c",
      name: "",
      date: "2026-12-30",
      amount: "200.00",
    },
  ],
};

describe("the trail of what is free", () => {
  const past: TrailStep[] = [
    { date: "2026-12-01", at: 0, value: "900.00", kind: "past" },
    { date: "2026-12-21", at: 20 / 30, value: "999.00", kind: "today" },
  ];
  it("takes each due on its date and ends exactly at what is free", () => {
    const trail = freeTrail(past, free, {
      from: "2026-12-01",
      today: "2026-12-21",
    });
    expect(trail.map(({ value, kind }) => [value, kind])).toEqual([
      ["900.00", "past"],
      ["1000.00", "today"],
      ["700.00", "expected"],
      ["500.00", "expected"],
      ["400.00", "expected"],
      ["400.00", "end"],
    ]);
    const places = trail.map(({ at }) => at);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(places.at(-1)).toBe(1);
  });
  it("draws what is late on today, never back in the days that passed", () => {
    const trail = freeTrail(
      past,
      {
        ...free,
        reserved: "0.00",
        amount: "700.00",
        dues: [{ ...free.dues[0]!, date: "2026-12-10" }],
      },
      { from: "2026-12-01", today: "2026-12-21" },
    );
    const [today, late] = trail.slice(1);
    expect(late!.at).toBe(today!.at);
    expect(trail.at(-1)!.value).toBe("700.00");
  });
});

describe("the trail of a balance", () => {
  const sources = {
    accounts: [
      { id: "a", currency: "BRL" },
      { id: "b", currency: "BRL" },
    ],
    references: [
      { accountId: "a", date: "2026-12-01", amount: "100.00" },
      { accountId: "b", date: "2026-12-03", amount: "50.00" },
    ],
    entries: [],
    rates: [],
  } as unknown as BalanceSources;
  const period = { from: "2026-12-01", to: "2026-12-31", today: "2026-12-05" };
  it("waits for every account to have a balance and stops today", () => {
    const trail = balanceTrail(sources, ["a", "b"], period);
    expect(trail.map(({ date, value }) => [date, value])).toEqual([
      ["2026-12-03", "150.00"],
      ["2026-12-05", "150.00"],
    ]);
    expect(trail.at(-1)!.kind).toBe("today");
  });
  it("has nothing to draw without accounts or in a month that has not begun", () => {
    expect(balanceTrail(sources, [], period)).toEqual([]);
    expect(
      balanceTrail(sources, ["a"], {
        from: "2027-01-01",
        to: "2027-01-31",
        today: "2026-12-05",
      }),
    ).toEqual([]);
  });
});

describe("the account under what is free", () => {
  it("names a few dues and groups many, and always closes", () => {
    const cards = [{ id: "c", institutionId: "itau" }];
    const view = (dues: typeof free.dues) =>
      freeLines(
        { ...free, dues } as unknown as Parameters<typeof freeLines>[0],
        cards as unknown as Parameters<typeof freeLines>[1],
      );
    expect(
      view(free.dues).map(({ kind, count, amount }) => [kind, count, amount]),
    ).toEqual([
      ["bill", 1, "300.00"],
      ["invoice", 1, "200.00"],
      ["reserved", 1, "100.00"],
    ]);
    const many = view([...free.dues, ...free.dues]);
    expect(
      many.map(({ kind, count, amount }) => [kind, count, amount]),
    ).toEqual(
      expect.arrayContaining([
        ["bill", 2, "600.00"],
        ["invoice", 2, "400.00"],
        ["reserved", 1, "100.00"],
      ]),
    );
    expect(many).toHaveLength(3);
  });
});

describe("drawing coordinates", () => {
  it("steps on the day of a change and joins readings with a line", () => {
    const points = [
      { x: 0, y: 100 },
      { x: 100, y: 20 },
    ];
    expect(trailPath(points)).toMatch(/^M0 100L\d+ 100C.* 100 20$/u);
    expect(trailPath(points, true)).toBe("M0 100L100 20");
  });
  it("marks a scale of round steps that holds the largest value", () => {
    expect(axisMarks(11400)).toEqual([0, 4000, 8000, 12000]);
    expect(axisMarks(0)).toEqual([0]);
  });
});
