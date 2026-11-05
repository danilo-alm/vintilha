import { chromium } from "playwright";
import type {
  PdfDocument,
  PdfRenderer,
} from "@/modules/reports/application/reports";

const escape = (text: string) =>
  text.replace(
    /[&<>"']/gu,
    (value) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        value
      ]!,
  );
export function pdfHtml(document: PdfDocument) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src 'none'; img-src 'none'"><style>
    @page{size:A4;margin:18mm}*{box-sizing:border-box}body{font:11px/1.5 Arial,"Liberation Sans",sans-serif;color:#20202c;margin:0}
    h1{font-size:22px;line-height:1.2;margin:0 0 14px;color:#49378b}h2{font-size:14px;margin:22px 0 8px;break-after:avoid}
    .meta{margin:0 0 3px;color:#545461;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}
    th{text-align:left;background:#eeebf6;font-weight:600}th,td{border-bottom:1px solid #ddddE5;padding:7px 6px;vertical-align:top;overflow-wrap:anywhere}
    tr{break-inside:avoid}footer{border-top:1px solid #dddde5;margin-top:20px;padding-top:8px;color:#64646f;font-size:9px}
    </style></head><body><h1>${escape(document.title)}</h1>${document.meta.map((text) => `<p class="meta">${escape(text)}</p>`).join("")}
    ${document.sections.map((section) => `<section><h2>${escape(section.title)}</h2>${section.rows.length ? `<table><thead><tr>${section.columns.map((column) => `<th>${escape(column)}</th>`).join("")}</tr></thead><tbody>${section.rows.map((row) => `<tr>${row.map((cell) => `<td>${escape(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : `<p>${escape(document.emptyLabel)}</p>`}</section>`).join("")}
    <footer>${escape(document.footer)}</footer></body></html>`;
}
/** Private data stays in memory. No network, JS, persistent browser profile or user-supplied HTML. */
export class ChromiumPdfRenderer implements PdfRenderer {
  constructor(private readonly channel?: string) {}
  async render(document: PdfDocument) {
    if (
      document.sections.reduce((sum, section) => sum + section.rows.length, 0) >
      10000
    )
      throw new Error("Report size exceeded");
    const html = pdfHtml(document);
    if (Buffer.byteLength(html) > 5 * 1024 * 1024)
      throw new Error("Report size exceeded");
    const browser = await chromium.launch({
      headless: true,
      chromiumSandbox: true,
      channel: this.channel,
      timeout: 15000,
    });
    const deadline = setTimeout(() => {
      void browser.close().catch(() => {});
    }, 30000);
    try {
      const context = await browser.newContext({
        javaScriptEnabled: false,
        serviceWorkers: "block",
        acceptDownloads: false,
      });
      await context.route("**/*", (route) => route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      await page.setContent(html, { waitUntil: "load" });
      return new Uint8Array(
        await page.pdf({ format: "A4", printBackground: true, tagged: true }),
      );
    } catch {
      throw new Error("PDF rendering unavailable");
    } finally {
      clearTimeout(deadline);
      await browser.close();
    }
  }
}
