import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";

let server;
let baseUrl;
const originalToken = process.env.MCP_AUTH_TOKEN;

before(async () => {
  delete process.env.MCP_AUTH_TOKEN;
  const { default: handler } = await import("../api/mcp.js");
  server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", async () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      req.body = raw ? JSON.parse(raw) : undefined;
      res.status = (code) => {
        res.statusCode = code;
        return res;
      };
      res.json = (payload) => {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(payload));
      };
      await handler(req, res);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (originalToken === undefined) delete process.env.MCP_AUTH_TOKEN;
  else process.env.MCP_AUTH_TOKEN = originalToken;
});

test("Vercel MCP route is disabled without a configured token", async () => {
  const response = await fetch(`${baseUrl}/api/mcp`, { method: "POST" });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "MCP endpoint is not configured");
});

test("Vercel MCP route rejects an invalid bearer token", async () => {
  process.env.MCP_AUTH_TOKEN = "a".repeat(48);
  const response = await fetch(`${baseUrl}/api/mcp`, {
    method: "POST",
    headers: { authorization: `Bearer ${"b".repeat(48)}` }
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, "Unauthorized");
  delete process.env.MCP_AUTH_TOKEN;
});

test("Vercel MCP route initializes, lists, and calls the read-only health tool", async () => {
  process.env.MCP_AUTH_TOKEN = "c".repeat(48);
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: `Bearer ${process.env.MCP_AUTH_TOKEN}`
  };

  const initialize = await fetch(`${baseUrl}/api/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test-client", version: "1.0.0" } }
    })
  });
  assert.equal(initialize.status, 200);
  assert.match(await initialize.text(), /ooosec-u2dpn/);

  const list = await fetch(`${baseUrl}/api/mcp`, {
    method: "POST",
    headers: { ...headers, "mcp-protocol-version": "2025-03-26" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })
  });
  assert.equal(list.status, 200);
  const listBody = await list.text();
  assert.match(listBody, /agent_health/);
  assert.doesNotMatch(listBody, /privy_list_wallets/);

  const call = await fetch(`${baseUrl}/api/mcp`, {
    method: "POST",
    headers: { ...headers, "mcp-protocol-version": "2025-03-26" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 3, method: "tools/call",
      params: { name: "agent_health", arguments: {} }
    })
  });
  assert.equal(call.status, 200);
  const event = (await call.text()).match(/^data: (.+)$/m);
  assert.ok(event);
  const rpc = JSON.parse(event[1]);
  const result = JSON.parse(rpc.result.content[0].text);
  assert.equal(result.status, "ok");
  assert.equal(result.runtime, "vercel");
  delete process.env.MCP_AUTH_TOKEN;
});
