import { defineConfig, type UserConfig } from "tsdown";

const shared: UserConfig = {
  format: ["esm", "cjs"],
  dts: true,
  platform: "neutral",
  fixedExtension: false,
  clean: false,
  sourcemap: true,
  target: "es2022",
  deps: { neverBundle: ["react", "react-dom", "react/jsx-runtime"] },
};

const config: UserConfig[] = defineConfig([
  {
    ...shared,
    entry: { index: "src/index.ts" },
    // Lets Next.js server components render the component without a wrapper.
    banner: { js: '"use client";' },
  },
  {
    ...shared,
    entry: { config: "src/entry-config.ts", mcp: "src/entry-mcp.ts" },
  },
  {
    entry: { cli: "src/cli.ts" },
    format: "esm",
    platform: "node",
    fixedExtension: false,
    clean: false,
    dts: false,
    target: "node20",
    banner: { js: "#!/usr/bin/env node" },
  },
]);

export default config;
