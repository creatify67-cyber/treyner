import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Chrome has no Uzbek dates, numbers or lists; src/i18n/format.ts does.
    files: ["src/**"],
    rules: {
      "no-restricted-imports": ["error", { paths: [{ name: "next-intl", importNames: ["useFormatter"], message: "Use useFormat from '@/i18n/format'." }] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "spikes/**",
    "test-results/**",
    "playwright-report/**",
    // Scratch files, not in git.
    ".superpowers/**",
  ]),
]);

export default eslintConfig;
