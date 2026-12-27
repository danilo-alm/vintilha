import { describe, expect, it } from "vitest";
import {
  axisMarks,
  labelBelow,
  nearestPoint,
  trailPath,
} from "@/lib/trail-path";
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
    { date: "2026-12-01", at: 0, value: "900.00", kind: "past", events: [] },
    {
      date: "2026-12-21",
      at: 20 / 30,
      value: "999.00",
      kind: "today",
      events: [],
    },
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
  it("says what leaves on each date, and what goals keep", () => {
    const moved = {
      kind: "movement" as const,
      name: "Padaria",
      institutionId: null,
      amount: "-1.00",
    };
    const trail = freeTrail(
      [past[0]!, { ...past[1]!, events: [moved] }],
      {
        ...free,
        amount: "390.00",
        dues: [
          ...free.dues,
          {
            kind: "pending",
            refId: "a",
            name: "Pix",
            date: "2026-12-30",
            amount: "10.00",
          },
        ],
      },
      {
        from: "2026-12-01",
        today: "2026-12-21",
        cards: [{ id: "c", institutionId: "itau" }],
      },
    );
    expect(
      trail.map(({ events }) =>
        events.map(({ kind, name, institutionId, amount }) => [
          kind,
          name,
          institutionId,
          amount,
        ]),
      ),
    ).toEqual([
      [],
      [["movement", "Padaria", null, "-1.00"]],
      [["bill", "Aluguel", null, "-300.00"]],
      [
        ["invoice", null, "itau", "-200.00"],
        ["pending", "Pix", null, "-10.00"],
      ],
      [["reserved", null, null, "-100.00"]],
      [],
    ]);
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
  it("names what moved each day, the largest first, without own transfers", () => {
    const entry = (more: object) => ({
      kind: "expense",
      status: "posted",
      amount: "10.00",
      currency: "BRL",
      accountId: "a",
      destinationAccountId: null,
      destinationDate: null,
      date: "2026-12-04",
      description: "Compra sintética",
      payee: "",
      ...more,
    });
    const trail = balanceTrail(
      {
        ...sources,
        entries: [
          entry({ description: "", payee: "Mercado sintético" }),
          entry({ kind: "income", amount: "80.00", accountId: "b" }),
          entry({ status: "pending", amount: "999.00" }),
          entry({ accountId: "outside", amount: "5.00" }),
          entry({
            kind: "transfer",
            amount: "30.00",
            destinationAccountId: "b",
            destinationDate: "2026-12-04",
          }),
        ],
      } as unknown as BalanceSources,
      ["a", "b"],
      period,
    );
    expect(trail.map(({ date, value }) => [date, value])).toEqual([
      ["2026-12-03", "150.00"],
      ["2026-12-04", "220.00"],
      ["2026-12-05", "220.00"],
    ]);
    expect(
      trail.map(({ events }) =>
        events.map(({ name, amount }) => [name, amount]),
      ),
    ).toEqual([
      [],
      [
        ["Compra sintética", "80.00"],
        ["Mercado sintético", "-10.00"],
      ],
      [],
    ]);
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
  it("finds the mark under the pointer, or else the closest day", () => {
    const points = [
      { x: 0, y: 50 },
      { x: 100, y: 20, mark: true },
      // Late: drawn on today, under it.
      { x: 100, y: 60, mark: true },
      { x: 110, y: 90 },
      { x: 200, y: 90, mark: true },
      { x: 200, y: 90 },
    ];
    expect(nearestPoint(points, { x: 101, y: 25 })).toBe(1);
    expect(nearestPoint(points, { x: 101, y: 62 })).toBe(2);
    expect(nearestPoint(points, { x: 109, y: 64 })).toBe(2);
    expect(nearestPoint(points, { x: 30, y: 200 })).toBe(0);
    // Two at the same place: the one that says something.
    expect(nearestPoint(points, { x: 190, y: 10 })).toBe(4);
    expect(nearestPoint([], { x: 1, y: 1 })).toBe(-1);
  });
  it("writes the last name under the line when the line comes down to it", () => {
    const fell = [
      { x: 0, y: 90 },
      { x: 200, y: 40 },
      { x: 300, y: 70 },
    ];
    expect(labelBelow(fell, 2)).toBe(true);
    // Only the last name is written towards the inside.
    expect(labelBelow(fell, 1)).toBe(false);
    // Two marks of the same day do not hide the fall right before them.
    expect(labelBelow([...fell, { x: 302, y: 70 }], 3)).toBe(true);
    expect(labelBelow([...fell, { x: 400, y: 70 }], 3)).toBe(false);
    expect(
      labelBelow(
        [
          { x: 0, y: 40 },
          { x: 300, y: 20 },
        ],
        1,
      ),
    ).toBe(false);
    expect(labelBelow([{ x: 0, y: 40 }], 0)).toBe(false);
  });
  it("marks a scale of round steps that holds the largest value", () => {
    expect(axisMarks(11400)).toEqual([0, 4000, 8000, 12000]);
    expect(axisMarks(0)).toEqual([0]);
  });
});
