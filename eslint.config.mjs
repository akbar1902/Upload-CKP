import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // File service worker hasil generate next-pwa (tidak di-commit).
    "public/sw.js",
    "public/workbox-*.js",
    "public/worker-*.js",
    "public/fallback-*.js",
    "public/swe-worker-*.js",
  ]),
  {
    // Skrip utilitas Node (CommonJS) — require() memang wajar di sini.
    files: ["scripts/**/*.js"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    // Sementara: ~220 `any` warisan dibersihkan bertahap (target: generate
    // tipe Supabase). Tetap tampil sebagai warning agar tidak bertambah
    // tanpa terlihat, tapi tidak memblokir CI untuk error yang lebih penting.
    rules: { "@typescript-eslint/no-explicit-any": "warn" },
  },
]);

export default eslintConfig;
