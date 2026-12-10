import { describe, expect, it, vi } from "vitest";
import { createFaderMcpServer } from "../src/entry-mcp";

const mcp = createFaderMcpServer({ origins: ["http://localhost:5173"] });

function post(body: unknown, headers: Record<string, string> = {}) {
  return mcp.handle(
    new Request("https://example.test/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

async function call(name: string, args: Record<string, unknown> = {}) {
  const res = await post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  expect(res.status).toBe(200);
  return (await res.json()).result;
}

describe("MCP over HTTP", () => {
  it("introduces itself with instructions", async () => {
    const res = await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
    const { result } = await res.json();
    expect(result.protocolVersion).toBe("2025-06-18");
    expect(result.serverInfo.name).toBe("infinite-zoom-fader");
    expect(result.instructions).toMatch(/Ken Burns/);
  });

  it("answers with the newest version it knows when asked for an unknown one", async () => {
    const { result } = await (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } })).json();
    expect(result.protocolVersion).toBe("2025-11-25");
  });

  it("lists three read-only tools", async () => {
    const { result } = await (await post({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
    expect(result.tools.map((t: { name: string }) => t.name)).toEqual(["describe_component", "generate_snippet", "check_settings"]);
    for (const tool of result.tools) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
      expect(tool.inputSchema.type).toBe("object");
    }
  });

  it("returns the docs for a topic", async () => {
    const result = await call("describe_component", { topic: "props" });
    expect(result.content[0].text).toContain("| `zoomTime` |");
    expect(result.structuredContent.props.length).toBeGreaterThan(10);
  });

  it("writes a snippet with a preview link and lists corrections", async () => {
    const result = await call("generate_snippet", { zoom: "in", zoomTime: 2, transitionTime: 4, heading: "Welcome", images: [{ src: "/a.webp" }, { src: "/b.webp" }] });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent.code).toContain("<h1>Welcome</h1>");
    expect(result.structuredContent.warnings).toHaveLength(1);
    expect(result.content[0].text).toContain("https://infinite-zoom-fader.netlify.app/?zoom=in&zoomTime=2&transitionTime=1.5#playground");
  });

  it("explains settings and the length of a loop", async () => {
    const result = await call("check_settings", { zoomTime: 6, photoCount: 5 });
    expect(result.content[0].text).toContain("the whole loop takes 25 s");
  });

  it("refuses bad arguments in words the assistant can act on", async () => {
    const result = await call("generate_snippet", { images: [{ alt: "no src" }] });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toBe("images[0] needs a src.");
    expect((await call("check_settings", { photoCount: 0 })).isError).toBe(true);
    expect((await call("describe_component", { topic: "pricing" })).isError).toBe(true);
  });

  it("treats an unknown tool or method as a protocol error", async () => {
    const tool = await (await post({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "delete_everything" } })).json();
    expect(tool.error.code).toBe(-32602);
    const method = await (await post({ jsonrpc: "2.0", id: 4, method: "resources/list" })).json();
    expect(method.error.code).toBe(-32601);
  });

  it("accepts notifications without a reply", async () => {
    const res = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(res.status).toBe(202);
  });

  it("refuses batches, GET, bad JSON, huge bodies, unknown versions and other web origins", async () => {
    expect((await post([{ jsonrpc: "2.0", id: 1, method: "ping" }])).status).toBe(400);
    expect((await mcp.handle(new Request("https://example.test/mcp"))).status).toBe(405);
    expect((await post("{not json")).status).toBe(400);
    expect((await post("x".repeat(300_000))).status).toBe(413);
    expect((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { "mcp-protocol-version": "2030-01-01" })).status).toBe(400);
    expect((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { origin: "https://infinite-zoom-fader.netlify.app" })).status).toBe(200);
    expect((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { origin: "http://localhost:5173" })).status).toBe(200);
  });

  it("hides internal errors from the model", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { createMcpServer } = await import("../src/entry-mcp");
    const broken = createMcpServer({
      name: "t",
      version: "1",
      instructions: "",
      tools: [{ name: "boom", title: "", description: "", inputSchema: { type: "object" }, annotations: {}, run: () => { throw new Error("secret detail"); } }],
    });
    const res = await broken.handle(new Request("https://x.test/", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "boom" } }) }));
    const body = await res.json();
    expect(body.error.message).not.toContain("secret");
    expect(error).toHaveBeenCalled();
  });
});

describe("MCP over stdio", () => {
  it("answers lines and stays quiet for notifications", async () => {
    expect(await mcp.receive('{"jsonrpc":"2.0","id":7,"method":"ping"}')).toEqual({ jsonrpc: "2.0", id: 7, result: {} });
    expect(await mcp.receive('{"jsonrpc":"2.0","method":"notifications/initialized"}')).toBeNull();
    expect(await mcp.receive("nope")).toMatchObject({ error: { code: -32700 } });
  });
});
