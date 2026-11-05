import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";

/** Every string in the Landing namespace, with its path for useful failures. */
const strings = (value: unknown, path = ""): [string, string][] =>
  typeof value === "string"
    ? [[path, value]]
    : Object.entries(value as Record<string, unknown>).flatMap(([key, item]) =>
        strings(item, path ? `${path}.${key}` : key),
      );

describe.each([
  ["pt-BR", pt.Landing, /dados sintéticos/iu],
  ["en", en.Landing, /synthetic data/iu],
])("landing copy (%s)", (_, landing, synthetic) => {
  it("keeps the hero free of financial metrics", () => {
    for (const text of [
      landing.heroTitle,
      landing.heroAccent,
      landing.heroDescription,
      landing.heroAlt,
    ])
      expect(text).not.toMatch(/R\$|US\$|\d/u);
  });
  it("identifies every capture description as synthetic", () => {
    const descriptions = strings(landing).filter(([path]) =>
      /(^|\.)(heroAlt|alt)$/u.test(path),
    );
    expect(descriptions).toHaveLength(8);
    for (const [path, text] of descriptions)
      expect(text, path).toMatch(synthetic);
    expect(landing.fictionalCaption).toMatch(synthetic);
  });
  it("makes no financial promise or unsupported claim", () => {
    const forbidden =
      /100\s?%|garant|guarante|tempo real|real[- ]time|lucr|profit|economi[zs]e|save money|melhor|the best|clientes|customers|depoiment|testimonial|parceir|partner/iu;
    for (const [path, text] of strings(landing))
      expect(text, path).not.toMatch(forbidden);
  });
  it("states the limits the product still has", () => {
    const limits = Object.values(landing.limits).join(" ");
    // Stated only as what the product is not.
    expect(landing.limits.e2ee).toMatch(/não é|isn't/iu);
    expect(limits).toMatch(/IA|AI/u);
    expect(landing.accessNote).toMatch(/cadastro|sign-up/iu);
  });
});
