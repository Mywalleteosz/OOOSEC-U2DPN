import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.OPENAI_API_KEY ||= "test-key";

let server;
let baseUrl;
const originalMcpToken = process.env.MCP_AUTH_TOKEN;

before(async () => {
  delete process.env.MCP_AUTH_TOKEN;
  const { startServer } = await import("../src/api/server.js");
  server = startServer(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (originalMcpToken === undefined) delete process.env.MCP_AUTH_TOKEN;
  else process.env.MCP_AUTH_TOKEN = originalMcpToken;
});

test("GET /health returns service status", async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.status, "ok");
  assert.equal(payload.service, "ooosec-ai-agent");
});

test("POST /chat rejects unauthenticated callers before AI execution", async () => {
  const response = await fetch(`${baseUrl}/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "hello" })
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, "Unauthorized");
});

test("GET /wallets rejects callers without Vestauth verification", async () => {
  const response = await fetch(`${baseUrl}/wallets`);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, "Unauthorized");
});

test("POST /mcp is disabled until a strong token is configured", async () => {
  const response = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} })
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "MCP endpoint is not configured");
});

test("POST /mcp rejects requests with an invalid bearer token", async () => {
  process.env.MCP_AUTH_TOKEN = "x".repeat(40);
  const response = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${"y".repeat(40)}`
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} })
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, "Unauthorized");
  delete process.env.MCP_AUTH_TOKEN;
});


test("MCP initializes and lists only the two read-only tools with a valid token", async () => {
  process.env.MCP_AUTH_TOKEN = "m".repeat(48);
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: `Bearer ${process.env.MCP_AUTH_TOKEN}`
  };
  const initialize = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test-client", version: "1.0.0" } }
    })
  });
  assert.equal(initialize.status, 200);
  const initializeBody = await initialize.text();
  assert.match(initializeBody, /serverInfo/);
  assert.match(initializeBody, /ooosec-u2dpn/);

  const tools = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { ...headers, "mcp-protocol-version": "2025-03-26" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })
  });
  assert.equal(tools.status, 200);
  const toolsBody = await tools.text();
  assert.match(toolsBody, /agent_health/);
  assert.match(toolsBody, /privy_list_wallets/);
  assert.doesNotMatch(toolsBody, /privy_send_transaction|shell_exec|chat_completion/);

  const healthTool = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { ...headers, "mcp-protocol-version": "2025-03-26" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 3, method: "tools/call",
      params: { name: "agent_health", arguments: {} }
    })
  });
  assert.equal(healthTool.status, 200);
  const healthBody = await healthTool.text();
  const healthEvent = healthBody.match(/^data: (.+)$/m);
  assert.ok(healthEvent, "MCP tool call should return an SSE JSON-RPC message");
  const healthRpc = JSON.parse(healthEvent[1]);
  const healthResult = JSON.parse(healthRpc.result.content[0].text);
  assert.equal(healthResult.status, "ok");
  delete process.env.MCP_AUTH_TOKEN;
});
