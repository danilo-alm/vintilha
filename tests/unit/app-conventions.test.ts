import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";

const root = join(import.meta.dirname, "../..");
const src = join(root, "src");
function walk(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
const files = walk(src);
const code = files.filter((file) => /\.tsx?$/u.test(file));
const read = (file: string) => readFileSync(file, "utf8");
const name = (file: string) => relative(root, file);

type Tree = { [key: string]: string | Tree };
function leaves(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string"
      ? [[path, value] as [string, string]]
      : leaves(value, path);
  });
}
const ptLeaves = new Map(leaves(pt as Tree));
const enLeaves = new Map(leaves(en as Tree));

/** The ICU arguments of a message, including those inside plural and select branches. */
function placeholders(message: string): string[] {
  const found = new Set<string>();
  const blocks = (text: string) => {
    const result: string[] = [];
    let depth = 0,
      start = 0;
    for (let index = 0; index < text.length; index++) {
      if (text[index] === "{" && depth++ === 0) start = index + 1;
      else if (text[index] === "}" && --depth === 0)
        result.push(text.slice(start, index));
    }
    return result;
  };
  const visit = (text: string) => {
    for (const block of blocks(text)) {
      const [argument, type] = block.split(",").map((part) => part.trim());
      found.add(argument!);
      if (type && /^(plural|select|selectordinal)$/u.test(type))
        for (const branch of blocks(block)) visit(branch);
    }
  };
  visit(message);
  for (const [, tag] of message.matchAll(/<(\w+)>/gu)) found.add(`<${tag}>`);
  return [...found].sort();
}

describe("message catalogs", () => {
  it("cover the same keys", () => {
    expect([...enLeaves.keys()].sort()).toEqual([...ptLeaves.keys()].sort());
  });
  it("have no empty message", () => {
    const empty = [...ptLeaves, ...enLeaves]
      .filter(([, value]) => !value.trim())
      .map(([key]) => key);
    expect(empty).toEqual([]);
  });
  // A placeholder present in only one language crashes or prints raw braces for that language only.
  it("use the same placeholders in both languages", () => {
    const different = [...ptLeaves]
      .filter(
        ([key, value]) =>
          enLeaves.has(key) &&
          JSON.stringify(placeholders(value)) !==
            JSON.stringify(placeholders(enLeaves.get(key)!)),
      )
      .map(([key]) => key);
    expect(different).toEqual([]);
  });
  it("define every literal key the code asks for", () => {
    const binding =
      /(?:const|let|,)\s*(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*"([\w.]+)"\s*\)/gu;
    const missing: string[] = [];
    for (const file of code) {
      const text = read(file);
      const bindings = [...text.matchAll(binding)].map((match) => ({
        at: match.index,
        variable: match[1]!,
        namespace: match[2]!,
      }));
      for (const variable of new Set(bindings.map((item) => item.variable))) {
        const use = new RegExp(
          `(?<![\\w.])${variable}(?:\\.rich|\\.markup)?\\(\\s*"([\\w.]+)"`,
          "gu",
        );
        for (const match of text.matchAll(use)) {
          // A file may reuse the name per component: the nearest declaration above is the one in scope.
          const scope = bindings
            .filter(
              (item) => item.variable === variable && item.at < match.index,
            )
            .at(-1);
          if (scope && !ptLeaves.has(`${scope.namespace}.${match[1]}`))
            missing.push(`${name(file)}: ${scope.namespace}.${match[1]}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("routes under /app (D-46)", () => {
  const pages = files.filter(
    (file) =>
      file.endsWith("/page.tsx") && file.startsWith(join(src, "app", "app")),
  );
  it("exist", () => {
    expect(pages.length).toBeGreaterThan(30);
  });
  it.each(pages.map((page) => [name(dirname(page)), page]))(
    "%s has its own skeleton",
    (_, page) => {
      const loading = join(dirname(page!), "loading.tsx");
      expect(statSync(loading, { throwIfNoEntry: false })?.isFile()).toBe(true);
      // A screen that reads in the browser keeps its skeleton in the module, so that the route
      // fallback and the first read share one frame: follow that import.
      const shared = [
        ...read(loading).matchAll(
          /import\s*\{\s*\w+Skeleton\s*\}\s*from\s*"@\/(modules\/[^"]+)"/gu,
        ),
      ].map((match) => join(src, `${match[1]}.tsx`));
      // A page that only redirects shows the skeleton of the page it goes to.
      if (/\bredirect\(/u.test(read(page!)))
        shared.push(
          ...[
            ...read(loading).matchAll(
              /export \{ default \} from "(\.\/[\w/-]+\/loading)"/gu,
            ),
          ].map((match) => join(dirname(page!), `${match[1]}.tsx`)),
        );
      expect(
        [loading, ...shared].some((file) =>
          /from\s+"@\/components\/ui\/page-skeleton"/u.test(read(file)),
        ),
      ).toBe(true);
    },
  );
});

describe("architecture boundaries", () => {
  // Domain and use cases depend on internal interfaces; vendors stay in adapters and bootstrap.
  const vendors =
    /from\s+"(pg|drizzle-orm[^"]*|@aws-sdk\/[^"]*|@google-cloud\/[^"]*|better-auth[^"]*|next(?:\/[^"]*)?|next-intl[^"]*|react(?:-dom)?)"/u;
  const inner = code.filter((file) =>
    /\/modules\/[^/]+\/(domain|application)\//u.test(file),
  );
  it("find the inner layers", () => {
    expect(inner.length).toBeGreaterThan(30);
  });
  it("keep vendors out of domain and application", () => {
    expect(
      inner
        .filter((file) => vendors.test(read(file)))
        .map((file) => name(file)),
    ).toEqual([]);
  });
  it("keep adapters out of domain and application", () => {
    const offending = inner.filter((file) =>
      /from\s+"@\/(adapters|bootstrap|entrypoints|app)\//u.test(read(file)),
    );
    expect(offending.map((file) => name(file))).toEqual([]);
  });
  it("keep server-only code out of client components", () => {
    const clients = code.filter((file) =>
      /^\s*["']use client["']/u.test(read(file)),
    );
    expect(clients.length).toBeGreaterThan(30);
    const offending = clients.filter((file) =>
      /from\s+"@\/(adapters|bootstrap|entrypoints)\/|from\s+"(pg|server-only|node:[^"]+)"/u.test(
        read(file),
      ),
    );
    expect(offending.map((file) => name(file))).toEqual([]);
  });
  it("mark the client screens a page renders as client modules", () => {
    // A page under src/app renders these directly; without the directive the hook runs on the
    // server and the screen fails before reading anything.
    const pages = files.filter((file) => /\/page\.tsx$/u.test(file));
    const rendered = new Set(
      pages.flatMap((page) =>
        [
          ...read(page).matchAll(
            /from\s+"@\/(modules\/[^"]+\/components\/[^"]+)"/gu,
          ),
        ].map((match) => join(src, `${match[1]}.tsx`)),
      ),
    );
    const clientOnly =
      /\buse(State|Effect|Reducer|Ref|Router|SearchParams|Pathname|Query|PrivatePageQuery|EntityStore|SyncedState)\(|from\s+"@\/lib\/(entity-selectors|private-query|private-page-query)"/u;
    const offending = [...rendered].filter(
      (file) =>
        files.includes(file) &&
        clientOnly.test(read(file)) &&
        !/^\s*["']use client["']/u.test(read(file)),
    );
    expect(rendered.size).toBeGreaterThan(20);
    expect(offending.map((file) => name(file))).toEqual([]);
  });
  it("never connects to infrastructure through a hard-coded address", () => {
    const connection =
      /["'`](?:postgres(?:ql)?|s3|redis|mysql):\/\/[^"'`\s$]*@/u;
    const offending = code.filter((file) => connection.test(read(file)));
    expect(offending.map((file) => name(file))).toEqual([]);
  });
});

describe("institution logos (D-38)", () => {
  it("point to files that exist", () => {
    const catalog = read(join(src, "modules/institutions/catalog.ts"));
    const logos = [...catalog.matchAll(/"(\/institutions\/[^"]+)"/gu)].map(
      (match) => match[1]!,
    );
    const absent = logos.filter(
      (logo) =>
        !statSync(join(root, "public", logo), { throwIfNoEntry: false }),
    );
    expect(absent).toEqual([]);
  });
});
