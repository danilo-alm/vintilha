// Joins the pictures of `npm run capture:screens` four by four, each under its name, so that a
// reviewer reads dozens of files instead of hundreds. Usage: node scripts/screen-sheets.mjs <in> <out>
import { mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const [from, to] = process.argv.slice(2);
if (!from || !to) throw new Error("Usage: screen-sheets.mjs <in> <out>");
mkdirSync(to, { recursive: true });
const each = 4,
  gap = 16,
  caption = 30,
  height = 844;
const pictures = readdirSync(from)
  .filter((name) => name.endsWith(".png"))
  .sort();
for (const width of [390, 320]) {
  const files = pictures.filter((name) => name.includes(`-${width}-`));
  for (let start = 0; start < files.length; start += each) {
    const group = files.slice(start, start + each);
    const total = each * (width + gap) + gap;
    const left = (index) => gap + index * (width + gap);
    const names = group
      .map(
        (name, index) =>
          `<text x="${left(index)}" y="20" font-size="12" font-family="Arial">${name.slice(0, -4).slice(0, 58)}</text>`,
      )
      .join("");
    await sharp({
      create: {
        width: total,
        height: height + caption + gap,
        channels: 3,
        background: "#bbb",
      },
    })
      .composite([
        {
          input: Buffer.from(
            `<svg width="${total}" height="${caption}">${names}</svg>`,
          ),
          left: 0,
          top: 0,
        },
        ...group.map((name, index) => ({
          input: join(from, name),
          left: left(index),
          top: caption,
        })),
      ])
      .png()
      .toFile(
        join(to, `${width}-${String(start / each + 1).padStart(2, "0")}.png`),
      );
  }
}
