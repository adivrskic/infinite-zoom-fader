// `npx infinite-zoom-fader` runs the MCP server over stdio, for assistants that start local servers.
import { createInterface } from "node:readline";
import { version } from "../package.json";
import { createFaderMcpServer } from "./mcp/tools";

const args = process.argv.slice(2);

if (args.includes("--version") || args.includes("-v")) {
  process.stdout.write(`${version}\n`);
} else if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(
    [
      `infinite-zoom-fader ${version}`,
      "",
      "Runs the infinite-zoom-fader MCP server over stdio, so an AI assistant can read the",
      "component's docs and write code with it. Add it to an assistant, for example:",
      "",
      "  claude mcp add infinite-zoom-fader -- npx -y infinite-zoom-fader",
      "",
      'or in an mcp.json file: { "command": "npx", "args": ["-y", "infinite-zoom-fader"] }',
      "",
    ].join("\n"),
  );
} else {
  if (process.stdin.isTTY) {
    process.stderr.write("infinite-zoom-fader MCP server is waiting for an assistant on stdin. Run with --help to see how to add it.\n");
  }
  const mcp = createFaderMcpServer();
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  lines.on("line", (line) => {
    if (!line.trim()) return;
    void mcp.receive(line).then((reply) => {
      if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
    });
  });
}
