/**
 * Draws the icons of the native bars, which take images and not components, from the same drawings
 * as the web: our area icons in the tab bar, lucide's utility glyphs at the top. The system's own
 * symbols come larger than the page asks for, and their size cannot be chosen.
 * Run `npm run native-icons` after changing one of them.
 */
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
import {
  iconGrid,
  iconLine,
  iconShapes,
  type IconShape,
} from "../../src/components/icons/shapes.ts";

type Marks = string;
const ours = (list: readonly IconShape[]): Marks =>
  list
    .map((shape) => {
      const paint = shape.solid ? 'fill="#000" stroke="none"' : "";
      return "circle" in shape
        ? `<circle cx="${shape.circle[0]}" cy="${shape.circle[1]}" r="${shape.circle[2]}" ${paint}/>`
        : `<path d="${shape.path}" ${paint}/>`;
    })
    .join("");
const lucide = async (name: string): Promise<Marks> => {
  const { __iconData } = await import(
    `../../node_modules/lucide-react/dist/esm/icons/${name}.mjs`
  );
  return (__iconData.node as [string, Record<string, string>][])
    .map(
      ([tag, { key: _key, ...attributes }]) =>
        `<${tag} ${Object.entries(attributes)
          .map(([attribute, value]) => `${attribute}="${value}"`)
          .join(" ")}/>`,
    )
    .join("");
};
const dots: Marks = ours(
  [5, 12, 19].map((x) => ({ circle: [x, 12, 1.6], solid: true })),
);

/** Sizes in points; `air` is the space kept between the drawing and the label under it. */
const sets: Record<
  string,
  { drawing: number; air: number; icons: Record<string, Marks> }
> = {
  tabs: {
    drawing: 20,
    air: 4,
    icons: {
      overview: ours(iconShapes.overview),
      transactions: ours(iconShapes.transactions),
      cards: ours(iconShapes.cards),
      planning: ours(iconShapes.planning),
      more: dots,
    },
  },
  bar: {
    drawing: 19,
    air: 0,
    icons: {
      more: dots,
      show: await lucide("eye"),
      hide: await lucide("eye-off"),
      search: await lucide("search"),
      filter: await lucide("list-filter"),
      remove: await lucide("trash"),
      edit: await lucide("pencil"),
      settings: await lucide("sliders-horizontal"),
      close: await lucide("x"),
      back: await lucide("chevron-left"),
      check: await lucide("check"),
    },
  },
};

for (const [set, { drawing, air, icons }] of Object.entries(sets)) {
  const folder = new URL(`../assets/${set}/`, import.meta.url).pathname;
  await mkdir(folder, { recursive: true });
  const height = (iconGrid * (drawing + air)) / drawing;
  for (const [name, marks] of Object.entries(icons))
    for (const scale of [1, 2, 3]) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${drawing * scale}" height="${(drawing + air) * scale}" viewBox="0 0 ${iconGrid} ${height}" fill="none" stroke="#000" stroke-width="${iconLine}" stroke-linecap="round" stroke-linejoin="round">${marks}</svg>`;
      await sharp(Buffer.from(svg))
        .png()
        .toFile(`${folder}${name}${scale === 1 ? "" : `@${scale}x`}.png`);
    }
}
