// infinite-zoom-fader/mcp: a Model Context Protocol server for the component, with no dependencies.
//
//   // Netlify, Vercel, Cloudflare Workers, Deno or Bun
//   import { createFaderMcpServer } from "infinite-zoom-fader/mcp";
//   const mcp = createFaderMcpServer();
//   export default (request: Request) => mcp.handle(request);
export {
  answer,
  createMcpServer,
  type McpServer,
  type McpServerOptions,
  PROTOCOL_VERSIONS,
  RpcError,
  type Tool,
  type ToolAnnotations,
  ToolRefusal,
  type ToolResult,
} from "./mcp/server";
export { createFaderMcpServer, type FaderMcpOptions, faderTools, SERVER_INSTRUCTIONS } from "./mcp/tools";
