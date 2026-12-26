import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  ...next,
  ...ts,
  { ignores: [".next/**", "out/**", "out-pages/**", "node_modules/**", "next-env.d.ts", "scripts/art/**", "playwright-report/**", "test-results/**"] },
];
export default config;
