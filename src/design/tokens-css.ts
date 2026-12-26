import {
  colors,
  mainOnDarkColors,
  motion,
  nightColors,
  pageColors,
  radii,
  type ColorToken,
  type Contrast,
} from "./tokens";

/** The content of `src/app/tokens.css`. A unit test compares both. */
export function tokensCss() {
  const names = Object.keys(colors.light) as ColorToken[];
  const list = (palette: Record<ColorToken, string>) =>
    names.map((name) => `  --${name}: ${palette[name]};`).join("\n");
  const indent = (text: string) => text.replace(/^(?=.)/gmu, "  ");
  // Each block lists every token, so none depends on what a less specific one left behind.
  const blocks = (contrast: Contrast) => {
    const more = contrast === "more" ? '[data-contrast="more"]' : "";
    const within = more && `${more} `;
    const rule = (selector: string, palette: Record<ColorToken, string>) =>
      `${selector} {\n${list(palette)}\n}`;
    const scheme = (text: string, value: keyof typeof colors) =>
      more ? text : text.replace("{\n", `{\n  color-scheme: ${value};\n`);
    const nights = (name: string) => [
      scheme(rule(`${within}${name}`, nightColors("light", contrast)), "dark"),
      rule(`.dark${more} ${name}`, nightColors("dark", contrast)),
    ];
    return `${[
      scheme(rule(`:root${more}`, pageColors("light", contrast)), "light"),
      scheme(rule(`.dark${more}`, pageColors("dark", contrast)), "dark"),
      ...nights(".night"),
      rule(`.dark${more} .night[data-anchor]`, mainOnDarkColors(contrast)),
    ].join("\n\n")}

/* Night only where the bottom navigation exists (below lg). */
@media (max-width: 63.999rem) {
${indent(nights(".night-narrow").join("\n\n"))}
}`;
  };
  return `/* Generated from src/design/tokens.ts by \`npm run tokens\`. Do not edit. */
${blocks("standard")}

/* More contrast: \`data-contrast\` on <html>, set by src/lib/contrast.ts. */
${blocks("more")}

@theme inline {
${names.map((name) => `  --color-${name}: var(--${name});`).join("\n")}
}

@theme {
${Object.entries(radii)
  .map(([name, value]) => `  --radius-${name}: ${value}px;`)
  .join("\n")}
  --default-transition-duration: var(--motion-feedback);
}

:root {
${Object.entries(motion.durations)
  .map(([name, value]) => `  --motion-${name}: ${value}ms;`)
  .join("\n")}
${Object.entries(motion.distances)
  .map(([name, value]) => `  --motion-distance-${name}: ${value}px;`)
  .join("\n")}
}

@theme static {
${Object.entries(motion.curves)
  .map(
    ([name, points]) => `  --ease-${name}: cubic-bezier(${points.join(", ")});`,
  )
  .join("\n")}
}
`;
}
