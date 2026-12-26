import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import pt from "@/messages/pt-BR.json";

const directory = resolve("public/product");
const read = (path: string) => JSON.parse(readFileSync(resolve(path), "utf8"));
const manifest = read("artifacts/landing/captures.json");
const datasetText = readFileSync(
  resolve("artifacts/landing/synthetic-data.json"),
  "utf8",
);
const dataset = JSON.parse(datasetText);

interface Capture {
  filename: string;
  screen: string;
  locale: string;
  theme: string;
  size: "wide" | "phone";
  dpr: number;
  width: number;
  height: number;
  bytes: number;
  trail?: number[];
  sha256: string;
}
/** The widest the page shows any image of each layout, on a screen of density 2. */
const minimumWidth = { wide: 614 * 2, phone: 400 * 2 };
/** Every screen of the page, in the layouts it is shown in. */
const screens: Record<string, Capture["size"][]> = {
  overview: ["wide"],
  home: ["phone"],
  next: ["phone"],
  review: ["phone"],
  budgets: ["wide", "phone"],
  portfolio: ["wide", "phone"],
  calendar: ["wide", "phone"],
  cards: ["wide", "phone"],
  goals: ["phone"],
  projection: ["wide", "phone"],
};

describe("landing captures", () => {
  it("has every listed image at the declared high-density pixels", async () => {
    for (const capture of manifest.captures as Capture[]) {
      const file = readFileSync(join(directory, capture.filename));
      const { width, height, format } = await sharp(file).metadata();
      expect(format).toBe("webp");
      expect({ width, height }, capture.filename).toEqual({
        width: capture.width,
        height: capture.height,
      });
      // A density-1 image looks blurred on the screens this page is viewed on.
      expect(capture.dpr).toBeGreaterThanOrEqual(2);
      expect(width, capture.filename).toBeGreaterThanOrEqual(
        minimumWidth[capture.size],
      );
      // Only this one is a full desktop screen; everything else has to stay light.
      expect(file.length, capture.filename).toBeLessThan(
        capture.screen === "overview" ? 200_000 : 110_000,
      );
      expect(file.length).toBe(capture.bytes);
      expect(createHash("sha256").update(file).digest("hex")).toBe(
        capture.sha256,
      );
    }
  });

  it("keeps the directory and the manifest identical", () => {
    expect(readdirSync(directory).sort()).toEqual(
      manifest.captures.map((capture: Capture) => capture.filename).sort(),
    );
  });

  it("covers both languages and both themes for every screen of the page", () => {
    const expected = Object.entries(screens)
      .flatMap(([screen, sizes]) =>
        ["pt-BR", "en"].flatMap((locale) =>
          ["light", "dark"].flatMap((theme) =>
            sizes.map((size) => `${screen}-${locale}-${theme}-${size}.webp`),
          ),
        ),
      )
      .sort();
    expect(
      manifest.captures.map((capture: Capture) => capture.filename).sort(),
    ).toEqual(expected);
    // Each one is described, and nothing is described that is not there.
    expect(Object.keys(pt.Landing.screens).sort()).toEqual(
      Object.keys(screens).sort(),
    );
  });

  it("reserves in the page the exact space of each image, so nothing jumps", () => {
    const spaces = read("src/components/landing/captures.json");
    for (const {
      screen,
      locale,
      theme,
      size,
      width,
      height,
      trail = [],
    } of manifest.captures as Capture[])
      expect(spaces[`${screen}-${locale}-${theme}-${size}`]).toEqual([
        width,
        height,
        ...trail,
      ]);
  });

  it("knows where the balance line meets both sides of the opening's screen", () => {
    for (const { filename, screen, trail } of manifest.captures as Capture[]) {
      if (screen !== "home") {
        expect(trail, filename).toBeUndefined();
        continue;
      }
      expect(trail, filename).toHaveLength(2);
      for (const height of trail!) {
        expect(height, filename).toBeGreaterThan(0.2);
        expect(height, filename).toBeLessThan(0.7);
      }
    }
  });
});

describe("landing capture dataset", () => {
  it("declares itself synthetic and identifies its tenants as such", () => {
    expect(dataset.classification).toMatch(/synthetic/iu);
    expect(manifest.classification).toBe(dataset.classification);
    expect(dataset.tenants["pt-BR"]).toEqual({
      email: "landing@synthetic.invalid",
      displayName: "Exemplo sintético",
    });
    expect(dataset.tenants.en.email).toMatch(/@synthetic\.invalid$/u);
    expect(dataset.syntheticNote["pt-BR"]).toMatch(/sintético/iu);
    expect(dataset.syntheticNote.en).toMatch(/synthetic/iu);
  });

  it("contains no personal identifier or address outside a reserved domain", () => {
    expect(datasetText).not.toMatch(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/u);
    expect(datasetText).not.toMatch(/"[^"]*\b\d{11}\b[^"]*"/u);
    expect(datasetText).not.toMatch(/\(?\b\d{2}\)?\s?9?\d{4}-\d{4}\b/u);
    for (const [address] of datasetText.matchAll(/[\w.+-]+@[\w.-]+/gu))
      expect(address).toMatch(/\.invalid$/u);
  });

  it("uses no institution or listed ticker, which could suggest a partnership", () => {
    expect(datasetText).not.toMatch(/institutionId|"ticker"/u);
    for (const asset of dataset.assets)
      expect(asset.assetClass).not.toBe("crypto");
  });
});
