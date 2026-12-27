import { timingSafeEqual } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createVercelMcpServer } from "../src/mcp/vercel-server.js";

function isAuthorized(req) {
  const expected = process.env.MCP_AUTH_TOKEN;
  const authorization = req.headers.authorization || "";
  if (typeof expected !== "string" || expected.length < 32) return false;
  if (!authorization.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(authorization.slice(7));
  const configured = Buffer.from(expected);
  return supplied.length === configured.length && timingSafeEqual(supplied, configured);
}

export default async function handler(req, res) {
  if (typeof process.env.MCP_AUTH_TOKEN !== "string" || process.env.MCP_AUTH_TOKEN.length < 32) {
    res.status(503).json({ error: "MCP endpoint is not configured" });
    return;
  }

  if (!isAuthorized(req)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const mcp = createVercelMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });

  try {
    await mcp.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    if (!res.headersSent) res.status(500).json({ error: "MCP request failed" });
    else if (!res.writableEnded) res.end();
  } finally {
    await transport.close().catch(() => {});
    await mcp.close().catch(() => {});
  }
}

export const config = {
  api: {
    bodyParser: { sizeLimit: "32kb" }
  }
};
