import type {
  PdfDocument,
  PdfRenderer,
} from "@/modules/reports/application/reports";

const page = { width: 595, height: 842, margin: 44 };
/** Standard Helvetica widths for the WinAnsi range, per 1000 units, for layout only. */
const narrow = new Set("iljtfI.,;:'!|() ".split(""));
const wide = new Set("mwMW@%".split(""));
function widthOf(text: string, size: number) {
  let units = 0;
  for (const ch of text)
    units += narrow.has(ch)
      ? 300
      : wide.has(ch)
        ? 830
        : ch === ch.toUpperCase() && /\p{L}/u.test(ch)
          ? 680
          : 540;
  return (units / 1000) * size;
}
function fit(text: string, size: number, max: number) {
  if (widthOf(text, size) <= max) return text;
  let out = text;
  while (out.length > 1 && widthOf(`${out}...`, size) > max)
    out = out.slice(0, -1);
  return `${out}...`;
}
/** Encodes to WinAnsi. Characters outside it, which fonts cannot draw, become "?". */
function literal(text: string) {
  const windows1252: Record<string, number> = {
    "€": 128,
    "‚": 130,
    ƒ: 131,
    "„": 132,
    "…": 133,
    "†": 134,
    "‡": 135,
    ˆ: 136,
    "‰": 137,
    Š: 138,
    "‹": 139,
    Œ: 140,
    Ž: 142,
    "‘": 145,
    "’": 146,
    "“": 147,
    "”": 148,
    "•": 149,
    "–": 150,
    "—": 151,
    "˜": 152,
    "™": 153,
    š: 154,
    "›": 155,
    œ: 156,
    ž: 158,
    Ÿ: 159,
  };
  let out = "";
  for (const ch of text.normalize("NFC")) {
    const code = windows1252[ch] ?? ch.codePointAt(0)!;
    if (ch === "(" || ch === ")" || ch === "\\") out += `\\${ch}`;
    else if (code >= 32 && code <= 126) out += ch;
    else if (code <= 255 && code >= 128)
      out += `\\${code.toString(8).padStart(3, "0")}`;
    else out += "?";
  }
  return `(${out})`;
}
/**
 * Dependency-free report PDF: text and tables with the standard fonts, deterministic for one input.
 * Sits behind `PdfRenderer`; the Playwright renderer planned in the architecture can replace it once
 * a worker with Chromium exists, without touching the report use cases.
 */
export class SimplePdfRenderer implements PdfRenderer {
  render(document: PdfDocument): Uint8Array {
    const pages: string[][] = [[]];
    let y = page.height - page.margin;
    const content = () => pages[pages.length - 1]!;
    const text = (
      value: string,
      x: number,
      size: number,
      bold = false,
      right = false,
    ) => {
      const position = right ? x - widthOf(value, size) : x;
      content().push(
        `BT /${bold ? "F2" : "F1"} ${size} Tf ${position.toFixed(2)} ${y.toFixed(2)} Td ${literal(value)} Tj ET`,
      );
    };
    const line = (height: number) => {
      y -= height;
      if (y < page.margin + 24) {
        pages.push([]);
        y = page.height - page.margin;
      }
    };
    const rule = () =>
      content().push(
        `0.8 G 0.5 w ${page.margin} ${(y - 3).toFixed(2)} m ${page.width - page.margin} ${(y - 3).toFixed(2)} l S 0 G`,
      );
    const usable = page.width - page.margin * 2;
    text(fit(document.title, 16, usable), page.margin, 16, true);
    line(20);
    for (const item of document.meta) {
      text(fit(item, 9, usable), page.margin, 9);
      line(12);
    }
    line(8);
    for (const section of document.sections) {
      line(10);
      text(fit(section.title, 11, usable), page.margin, 11, true);
      line(16);
      const count = section.columns.length;
      const first = count === 1 ? usable : usable * (count > 3 ? 0.4 : 0.5);
      const other = count > 1 ? (usable - first) / (count - 1) : 0;
      const right = (index: number) => page.margin + first + other * index;
      section.columns.forEach((column, index) =>
        index === 0
          ? text(fit(column, 8, first - 6), page.margin, 8, true)
          : text(fit(column, 8, other - 4), right(index), 8, true, true),
      );
      rule();
      line(13);
      for (const row of section.rows) {
        row.forEach((value, index) =>
          index === 0
            ? text(fit(value, 9, first - 6), page.margin, 9)
            : text(fit(value, 9, other - 4), right(index), 9, false, true),
        );
        line(13);
      }
      if (!section.rows.length) {
        text(document.emptyLabel, page.margin, 9);
        line(13);
      }
    }
    const objects: string[] = [];
    const add = (body: string) => objects.push(body) - 1 + 1;
    add("<< /Type /Catalog /Pages 2 0 R >>");
    add("");
    add(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    );
    add(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    );
    const kids: number[] = [];
    pages.forEach((commands, index) => {
      const footer = `BT /F1 8 Tf ${page.margin} 26 Td ${literal(`${document.footer} - ${index + 1}/${pages.length}`)} Tj ET`;
      const stream = [...commands, footer].join("\n");
      const contents = add(
        `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
      );
      kids.push(
        add(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Contents ${contents} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`,
        ),
      );
    });
    objects[1] = `<< /Type /Pages /Kids [${kids.map((id) => `${id} 0 R`).join(" ")}] /Count ${kids.length} >>`;
    let output = "%PDF-1.4\n";
    const offsets: number[] = [];
    objects.forEach((body, index) => {
      offsets.push(Buffer.byteLength(output, "latin1"));
      output += `${index + 1} 0 obj\n${body}\nendobj\n`;
    });
    const start = Buffer.byteLength(output, "latin1");
    output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets)
      output += `${String(offset).padStart(10, "0")} 00000 n \n`;
    output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
    return new Uint8Array(Buffer.from(output, "latin1"));
  }
}
