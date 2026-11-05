import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { institutions } from "@/modules/institutions/catalog";

const publicPath = (logo: string) => join(process.cwd(), "public", logo);
const withLogo = institutions.flatMap((institution) =>
  "logo" in institution && institution.logo
    ? [{ id: institution.id, logo: institution.logo }]
    : [],
);

describe("institution catalog", () => {
  it("points every logo to a file bundled with the application", () => {
    expect(withLogo.length).toBeGreaterThan(0);
    for (const { logo } of withLogo) {
      expect(logo).toMatch(/^\/institutions\/[a-z0-9-]+\.(png|svg)$/);
      expect(existsSync(publicPath(logo)), logo).toBe(true);
    }
  });

  it("ships SVG logos without active content", () => {
    for (const { logo } of withLogo.filter((item) =>
      item.logo.endsWith(".svg"),
    )) {
      // D-38 keeps files unaltered: editor namespaces and comments are inert metadata, not links.
      const content = readFileSync(publicPath(logo), "utf8")
        .replace(/<!--[\s\S]*?-->/gu, "")
        .replace(/\sxmlns(:[\w-]+)?="[^"]*"/gu, "")
        .replace(/<metadata[\s\S]*?<\/metadata>/gu, "");
      expect(content).not.toMatch(
        /<script|\son[a-z]+=|<foreignObject|https?:\/\/(?!www\.w3\.org)/i,
      );
    }
  });

  it("documents the provenance of every bundled logo", () => {
    const provenance = readFileSync(
      join(process.cwd(), "docs/identidade-instituicoes.md"),
      "utf8",
    );
    for (const { logo } of withLogo) {
      expect(provenance, logo).toContain(`public${logo}`);
    }
  });
});
