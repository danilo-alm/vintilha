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
  width: number;
  height: number;
}
/** A density-1 capture looks blurred on the screens this page is viewed on. */
const minimumWidth = (filename: string) => {
  if (filename.endsWith("-1280.webp")) return 1280;
  if (filename.endsWith("-tablet.webp")) return 1536;
  if (filename.endsWith("-mobile.webp")) return 1170;
  return 2560;
};
const problems = (
  capture: Capture,
  actual: { width?: number; height?: number },
) => [
  ...(actual.width === capture.width && actual.height === capture.height
    ? []
    : [
        `${capture.filename}: declared ${capture.width}x${capture.height}, is ${actual.width}x${actual.height}`,
      ]),
  ...((actual.width ?? 0) >= minimumWidth(capture.filename)
    ? []
    : [
        `${capture.filename}: ${actual.width}px wide, needs ${minimumWidth(capture.filename)}px`,
      ]),
];

describe("landing captures", () => {
  it("rejects an image with the density that made the old captures blurry", async () => {
    const old = await sharp({
      create: {
        width: 1280,
        height: 800,
        channels: 3,
        background: "#ffffff",
      },
    })
      .webp()
      .toBuffer();
    const { width, height } = await sharp(old).metadata();
    expect(
      problems(
        { filename: "accounts-pt-BR-light.webp", width: 1280, height: 800 },
        { width, height },
      ),
    ).toEqual(["accounts-pt-BR-light.webp: 1280px wide, needs 2560px"]);
    expect(
      problems(
        {
          filename: "accounts-pt-BR-light-mobile.webp",
          width: 390,
          height: 844,
        },
        { width: 390, height: 844 },
      ),
    ).toEqual(["accounts-pt-BR-light-mobile.webp: 390px wide, needs 1170px"]);
  });

  it("has every listed image at the declared high-density pixels", async () => {
    expect(manifest.captures.length).toBeGreaterThan(0);
    for (const capture of manifest.captures) {
      const file = readFileSync(join(directory, capture.filename));
      const { width, height, format } = await sharp(file).metadata();
      expect(format).toBe("webp");
      expect(problems(capture, { width, height })).toEqual([]);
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

  it("covers both languages, both themes and the three screen sizes for every screen", () => {
    const screens = new Set(
      manifest.captures.map((capture: { screen: string }) => capture.screen),
    );
    expect(screens).toContain("overview-private");
    expect(screens).not.toContain("organization");
    for (const screen of screens)
      for (const locale of ["pt-BR", "en"])
        for (const theme of ["light", "dark"])
          for (const suffix of ["", "-1280", "-tablet", "-mobile"])
            expect(
              manifest.captures.map((capture: Capture) => capture.filename),
            ).toContain(`${screen}-${locale}-${theme}${suffix}.webp`);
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
