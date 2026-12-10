/**
 * A stateless MCP server with no dependencies: one JSON-RPC message in, one JSON answer out. It speaks
 * Streamable HTTP through `handle(request)` (Netlify, Vercel, Cloudflare Workers, Deno, Bun, Node 18+)
 * and stdio through `receive(line)`.
 */

export const PROTOCOL_VERSIONS: readonly string[] = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

/** A refusal the assistant should read and act on (a bad argument), returned as the tool's answer. */
export class ToolRefusal extends Error {}

/** A problem with the protocol itself, such as an unknown method or tool. */
export class RpcError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

export interface ToolResult {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface ToolAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: ToolAnnotations;
  run: (args: Record<string, unknown>) => ToolResult | Promise<ToolResult>;
  /** Left out of the list but still answered, for assistants holding an older list. */
  hidden?: boolean;
}

export interface McpServerOptions {
  name: string;
  version: string;
  title?: string;
  instructions: string;
  tools: Tool[];
  /** Web origins a browser may call from. Assistants call from their servers and send none. */
  origins?: string[];
  maxBody?: number;
}

export interface McpServer {
  /** Answers one Streamable HTTP request. */
  handle: (request: Request) => Promise<Response>;
  /** Answers one JSON-RPC message given as text, as stdio does. Null when there is nothing to send back. */
  receive: (raw: string) => Promise<Record<string, unknown> | null>;
}

/** A tool's answer: words the assistant can repeat as they are, and the same facts as fields. */
export function answer(text: string, structured?: Record<string, unknown>): ToolResult {
  return { content: [{ type: "text", text }], ...(structured ? { structuredContent: structured } : {}) };
}

type JsonRpcId = string | number | null;
const failure = (id: JsonRpcId, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });

export function createMcpServer({
  name,
  version,
  title = name,
  instructions,
  tools,
  origins = [],
  maxBody = 262_144,
}: McpServerOptions): McpServer {
  const byName = new Map(tools.map((t) => [t.name, t]));
  const listed = tools
    .filter((t) => !t.hidden)
    .map(({ name: n, title: t, description, inputSchema, annotations }) => ({ name: n, title: t, description, inputSchema, annotations }));

  async function dispatch(method: string, params: Record<string, unknown>): Promise<unknown> {
    switch (method) {
      case "initialize":
        return {
          protocolVersion: PROTOCOL_VERSIONS.includes(params.protocolVersion as string) ? params.protocolVersion : PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name, title, version },
          instructions,
        };
      case "ping":
        return {};
      case "tools/list":
        return { tools: listed };
      case "tools/call": {
        const tool = byName.get(params.name as string);
        if (!tool) throw new RpcError(-32602, `Unknown tool: ${String(params.name).slice(0, 60)}`);
        const args = typeof params.arguments === "object" && params.arguments !== null ? (params.arguments as Record<string, unknown>) : {};
        try {
          return await tool.run(args);
        } catch (error) {
          if (error instanceof ToolRefusal) return { ...answer(error.message), isError: true };
          throw error;
        }
      }
      default:
        throw new RpcError(-32601, `Method not found: ${String(method).slice(0, 60)}`);
    }
  }

  /** One parsed message in, one reply out (or null for a notification). */
  async function reply(message: unknown): Promise<Record<string, unknown> | null> {
    if (Array.isArray(message) || typeof message !== "object" || message === null) {
      return failure(null, -32600, "Send one JSON-RPC message at a time.");
    }
    const m = message as Record<string, unknown>;
    // A notification, or an answer to a question this server never asks: nothing to say.
    if (typeof m.method !== "string" || m.id === undefined) return null;
    const id: JsonRpcId = typeof m.id === "string" || typeof m.id === "number" ? m.id : null;
    const params = typeof m.params === "object" && m.params !== null ? (m.params as Record<string, unknown>) : {};
    try {
      return { jsonrpc: "2.0", id, result: await dispatch(m.method, params) };
    } catch (error) {
      if (error instanceof RpcError) return failure(id, error.code, error.message);
      // What went wrong inside is for the log, never for the model.
      console.error("mcp tool failed", error);
      return failure(id, -32603, "Something went wrong on our side. Try again in a moment.");
    }
  }

  async function receive(raw: string): Promise<Record<string, unknown> | null> {
    let message: unknown;
    try {
      message = JSON.parse(raw);
    } catch {
      return failure(null, -32700, "Parse error");
    }
    return reply(message);
  }

  async function handle(request: Request): Promise<Response> {
    const origin = request.headers.get("origin");
    if (origin && !origins.includes(origin)) return json(403, failure(null, -32600, "That origin may not call this server."));
    // No sessions and no streams, so there's nothing to GET or DELETE.
    if (request.method !== "POST") return json(405, failure(null, -32600, "Send JSON-RPC messages by POST."), { allow: "POST" });
    const spoken = request.headers.get("mcp-protocol-version");
    if (spoken && !PROTOCOL_VERSIONS.includes(spoken)) return json(400, failure(null, -32600, `Unsupported protocol version: ${spoken.slice(0, 20)}`));
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > maxBody) return json(413, failure(null, -32600, "That message is too large."));
    let message: unknown;
    try {
      message = JSON.parse(raw);
    } catch {
      return json(400, failure(null, -32700, "Parse error"));
    }
    if (Array.isArray(message) || typeof message !== "object" || message === null) {
      return json(400, failure(null, -32600, "Send one JSON-RPC message per request."));
    }
    const result = await reply(message);
    return result === null ? new Response(null, { status: 202 }) : json(200, result);
  }

  return { handle, receive };
}
