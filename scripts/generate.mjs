// Writes the files generated from the props list in src/docs.ts: dist/schema.json, llms.txt and the
// props table in README.md. Runs after the build, from the built output.
import { readFileSync, writeFileSync } from "node:fs";
import { imageFieldsTable, llmsTxt, propsJsonSchema, propsTable } from "../dist/config.js";

const root = new URL("../", import.meta.url);

writeFileSync(new URL("dist/schema.json", root), `${JSON.stringify(propsJsonSchema(), null, 2)}\n`);
writeFileSync(new URL("llms.txt", root), llmsTxt());

const readmeUrl = new URL("README.md", root);
const readme = readFileSync(readmeUrl, "utf8");
const replaceBlock = (text, name, body) =>
  text.replace(new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`), `$1\n\n${body}\n\n$2`);
const next = replaceBlock(replaceBlock(readme, "props", propsTable()), "image-fields", imageFieldsTable());
if (next !== readme) writeFileSync(readmeUrl, next);

console.log("Wrote dist/schema.json, llms.txt and the README tables.");
