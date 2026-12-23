import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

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
  sha256: string;
}
/** Phones show a crop up to 30rem wide; from there on it keeps the width it was captured at. */
const minimumWidth = { wide: 360 * 2, phone: 480 * 1.9 };
/** A density-1 image looks blurred on the screens this page is viewed on. */
const density = { wide: 2, phone: 3 };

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
      expect(capture.dpr).toBe(density[capture.size]);
      expect(width, capture.filename).toBeGreaterThanOrEqual(
        minimumWidth[capture.size],
      );
      // A component, not a full page: nobody downloads megabytes to read five answers.
      expect(file.length, capture.filename).toBeLessThan(120_000);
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

  it("covers both languages, both themes and both sizes for every screen of the page", () => {
    const expected = [
      "free",
      "month",
      "invoices",
      "budgets",
      "goals",
      "net-worth",
    ]
      .flatMap((screen) =>
        ["pt-BR", "en"].flatMap((locale) =>
          ["light", "dark"].flatMap((theme) =>
            ["wide", "phone"].map(
              (size) => `${screen}-${locale}-${theme}-${size}.webp`,
            ),
          ),
        ),
      )
      .sort();
    expect(
      manifest.captures.map((capture: Capture) => capture.filename).sort(),
    ).toEqual(expected);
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
    } of manifest.captures as Capture[])
      expect(spaces[`${screen}-${locale}-${theme}-${size}`]).toEqual([
        width,
        height,
      ]);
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
