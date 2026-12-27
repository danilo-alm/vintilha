import { defineConfig, globalIgnores } from "eslint/config";
import expo from "eslint-config-expo/flat.js";

export default defineConfig([
  ...expo,
  {
    files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
    rules: {
      // TypeScript and Metro resolve the aliases.
      "import/no-unresolved": "off",
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "decimal.js",
              message:
                "O app não calcula valores: use o modelo de leitura de src/modules.",
            },
          ],
          patterns: [
            {
              group: ["**/domain/ledger"],
              importNames: ["Money"],
              message: "O app não calcula valores: use o modelo de leitura.",
            },
            {
              group: [
                "@/adapters/*",
                "@/bootstrap/*",
                "@/entrypoints/*",
                "@/app/*",
              ],
              message: "Código do servidor ou da web.",
            },
          ],
        },
      ],
    },
  },
  globalIgnores(["ios/**", "android/**", ".expo/**", "node_modules/**"]),
]);
