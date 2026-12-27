import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "@/design/contrast";
import {
  entranceColors,
  mainOnDarkColors,
  nightColors,
  pageColors,
  typography,
  type ColorToken,
} from "@/design/tokens";
import { tokensCss } from "@/design/tokens-css";

const surfaces: ColorToken[] = ["background", "card", "subtle"];
const readable: [ColorToken, ColorToken[]][] = [
  [
    "foreground",
    [
      ...surfaces,
      "primary-soft",
      "info-soft",
      "warning-soft",
      "danger-soft",
      "success-soft",
      "data-soft",
    ],
  ],
  ["muted-foreground", [...surfaces, "data-soft"]],
  ["primary", [...surfaces, "primary-soft"]],
  ["success", [...surfaces, "success-soft"]],
  ["warning", [...surfaces, "warning-soft"]],
  ["danger", [...surfaces, "danger-soft"]],
  ["info", [...surfaces, "info-soft"]],
  ["primary-foreground", ["primary", "action-hover", "action-pressed"]],
  ["card", ["danger"]],
];
const graphic: [ColorToken, ColorToken[]][] = [
  ["input", surfaces],
  ["ring", surfaces],
  ["data", surfaces],
  ["data-1", surfaces],
  ["data-2", surfaces],
  // The fourth step is always beside its label and value; the second and third stand alone.
  ["data-3", ["card"]],
  ["trail", surfaces],
  ["today", ["background", "card"]],
  ["chart-income", ["card"]],
  ["chart-expense", ["card"]],
  ["chart-category", ["card"]],
  ["chart-audit-accounts", ["card"]],
  ["chart-audit-security", ["card"]],
  ["chart-audit-access", ["card"]],
];

it("keeps the stylesheet equal to the tokens (run `npm run tokens`)", () => {
  expect(readFileSync("src/app/tokens.css", "utf8")).toBe(tokensCss());
});

it.each(["standard", "more"] as const)(
  "reads everything on the violet entrance (%s)",
  (level) => {
    const palette = entranceColors(level);
    const pairs: [ColorToken, ColorToken[]][] = [
      ["foreground", ["background", "card", "danger-soft"]],
      ["muted-foreground", ["background", "card"]],
      ["danger", ["danger-soft"]],
      ["primary", ["background", "subtle"]],
      ["primary-foreground", ["primary", "action-pressed"]],
    ];
    for (const [front, backs] of pairs)
      for (const back of backs)
        expect(
          contrast(palette[front], palette[back]),
          `${front} on ${back}`,
        ).toBeGreaterThanOrEqual(4.5);
    for (const front of ["input", "ring", "trail", "today"] as const)
      for (const back of [palette.background, nightColors("light").card])
        expect(
          contrast(palette[front], back),
          `${front} on ${back}`,
        ).toBeGreaterThanOrEqual(3);
  },
);

it("computes the reference ratios", () => {
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
});

describe.each([
  ["light", pageColors("light")],
  ["dark", pageColors("dark")],
  ["night on light", nightColors("light")],
  ["night on dark", nightColors("dark")],
  ["main block on dark", mainOnDarkColors()],
] as const)("%s contrast (WCAG 2.2 AA)", (_, palette) => {
  const cases = (list: typeof readable) =>
    list.flatMap(([front, backs]) =>
      backs.map((back) => [front, back] as const),
    );
  it.each(cases(readable))("reads %s on %s at 4.5:1", (front, back) => {
    expect(contrast(palette[front], palette[back])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(cases(graphic))("tells %s from %s at 3:1", (front, back) => {
    expect(contrast(palette[front], palette[back])).toBeGreaterThanOrEqual(3);
  });
  it.each([
    ["data-1", "data-2"],
    ["data-2", "data-3"],
    ["data-3", "data-4"],
  ] as const)("tells the neighbours %s and %s apart", (one, other) => {
    expect(contrast(palette[one], palette[other])).toBeGreaterThanOrEqual(1.6);
  });
});

const more = (theme: "light" | "dark") =>
  [
    [`${theme} page`, pageColors(theme, "more")],
    [`night on ${theme}`, nightColors(theme, "more")],
  ] as const;
describe.each([...more("light"), ...more("dark")])(
  "%s with more contrast",
  (_, palette) => {
    const at = (front: ColorToken, back: ColorToken) =>
      contrast(palette[front], palette[back]);
    it.each(
      readable
        .filter(([front]) => front !== "card")
        .flatMap(([front, backs]) =>
          backs
            .filter((back) => surfaces.includes(back))
            .map((back) => [front, back] as const),
        ),
    )("reads %s on %s at 7:1", (front, back) => {
      expect(at(front, back)).toBeGreaterThanOrEqual(7);
    });
    it.each(
      readable.flatMap(([front, backs]) =>
        backs.map((back) => [front, back] as const),
      ),
    )("reads %s on %s at 4.5:1 or more", (front, back) => {
      expect(at(front, back)).toBeGreaterThanOrEqual(4.5);
    });
    it.each([
      ["outline", "background"],
      ["outline", "card"],
      ["outline", "subtle"],
      ["divider", "card"],
      ["input", "subtle"],
      ["ring", "background"],
      ["data-1", "track"],
      ["data-2", "track"],
      ["data-3", "track"],
      ["data-4", "track"],
      ["data-4", "card"],
      ["success", "track"],
      ["warning", "track"],
      ["danger", "track"],
      ["chart-income", "card"],
      ["chart-expense", "card"],
      ["chart-category", "card"],
      ["chart-audit-accounts", "card"],
      ["chart-audit-security", "card"],
      ["chart-audit-access", "card"],
    ] as const)("tells %s from %s at 3:1", (front, back) => {
      expect(at(front, back)).toBeGreaterThanOrEqual(3);
    });
    it.each([
      ["data-1", "data-2"],
      ["data-2", "data-3"],
      ["data-3", "data-4"],
    ] as const)("tells the neighbours %s and %s apart", (one, other) => {
      expect(at(one, other)).toBeGreaterThanOrEqual(1.6);
    });
  },
);

it("draws the edge of a card only with more contrast", () => {
  for (const theme of ["light", "dark"] as const)
    for (const palette of [pageColors(theme), nightColors(theme)])
      expect(palette.outline).toBe("transparent");
});

it.each(["light", "dark"] as const)(
  "reads on the wide band of the public page (%s)",
  (theme) => {
    for (const contrastLevel of ["standard", "more"] as const) {
      const palette = nightColors(theme, contrastLevel);
      for (const front of [
        "foreground",
        "muted-foreground",
        "primary",
        "ring",
      ] as const)
        expect(contrast(palette[front], palette.band)).toBeGreaterThanOrEqual(
          contrastLevel === "more" ? 7 : 4.5,
        );
    }
  },
);

it("sets the main block apart from a dark page by being lighter (D-80)", () => {
  const light = (hex: string) => contrast(hex, "#000000");
  const block = light(mainOnDarkColors().card);
  expect(block).toBeGreaterThan(light(pageColors("dark").card));
  expect(block).toBeGreaterThan(light(pageColors("dark").background));
  // The navigation is night too, and stays the darkest.
  expect(light(nightColors("dark").background)).toBeLessThan(
    light(pageColors("dark").background),
  );
});

it("never sets text below 12 px", () => {
  for (const { size } of Object.values(typography.sizes))
    expect(size).toBeGreaterThanOrEqual(12);
});
