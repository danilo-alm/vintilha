import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** Layers shared by server, worker, web and app (docs/sincronizacao-por-entidades.md). */
const sharedLayers = [
  "src/modules/*/domain/**/*.{ts,tsx}",
  "src/modules/*/contracts/**/*.{ts,tsx}",
  "src/modules/*/commands/**/*.{ts,tsx}",
  "src/modules/*/read-models/**/*.{ts,tsx}",
];

/**
 * Financial arithmetic belongs to the read models. Components and pages only format values.
 * Graphic scale from numbers already computed is not money arithmetic and needs none of these.
 */
const moneyArithmetic = {
  paths: [
    {
      name: "decimal.js",
      message: "Componentes não calculam valores: use o modelo de leitura.",
    },
  ],
  patterns: [
    {
      group: ["**/domain/ledger"],
      importNames: ["Money"],
      message: "Componentes não calculam valores: use o modelo de leitura.",
    },
    {
      group: ["**/domain/portfolio"],
      importNames: ["qty"],
      message: "Componentes não calculam valores: use o modelo de leitura.",
    },
  ],
};

/**
 * Pending in phase 3: interface files that still compute money. Each module removes its own
 * entries when its read models take over the arithmetic; the list only shrinks.
 */
const pendingMoneyArithmetic = [];

const impure = "Código compartilhado é puro: o valor chega por parâmetro.";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: sharedLayers,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "next",
                "next/*",
                "next-intl",
                "next-intl/*",
                "react",
                "react/*",
                "react-dom",
                "react-dom/*",
                "pg",
                "drizzle-orm",
                "drizzle-orm/*",
                "server-only",
                "node:*",
                "better-auth",
                "better-auth/*",
                "@/adapters/*",
                "@/bootstrap/*",
                "@/entrypoints/*",
                "@/app/*",
                "@/lib/*",
                "**/application/*",
                "**/components/*",
              ],
              message:
                "Camadas compartilhadas não importam framework, adaptadores, servidor nem I/O.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: impure },
        { name: "process", message: impure },
        { name: "window", message: impure },
        { name: "document", message: impure },
        { name: "localStorage", message: impure },
        { name: "sessionStorage", message: impure },
        { name: "crypto", message: impure },
        { name: "setTimeout", message: impure },
        { name: "setInterval", message: impure },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: ":function[async=true]", message: impure },
        { selector: "AwaitExpression", message: impure },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: "A data de hoje e o instante chegam por parâmetro.",
        },
        {
          selector:
            "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: "A data de hoje e o instante chegam por parâmetro.",
        },
        {
          selector:
            "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message: impure,
        },
        {
          selector: "CallExpression[callee.name='randomUUID']",
          message: "IDs novos chegam por parâmetro (newId).",
        },
      ],
    },
  },
  {
    files: [
      "src/modules/*/components/**/*.{ts,tsx}",
      "src/components/**/*.{ts,tsx}",
      "src/app/**/*.{ts,tsx}",
    ],
    ignores: pendingMoneyArithmetic,
    rules: { "no-restricted-imports": ["error", moneyArithmetic] },
  },
  globalIgnores([
    // Checkouts of other sessions, with their own build output.
    ".claude/**",
    // The app has its own dependencies and rules (mobile/eslint.config.mjs).
    "mobile/**",
    ".next/**",
    "dist/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
  ]),
]);
