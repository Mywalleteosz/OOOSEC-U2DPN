import { timingSafeEqual } from "node:crypto";
import express from "express";
import vestauth from "vestauth";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { askAI } from "../ai/openai.js";
import { listPrivyWallets } from "../web3/wallet.js";

const app = express();
app.use(express.json({ limit: "32kb" }));

async function isVestauthVerified(req) {
  try {
    await vestauth.tool.verify(
      req.method,
      `${req.protocol}://${req.get("host")}${req.originalUrl}`,
      req.headers
    );
    return true;
  } catch {
    return false;
  }
}

function hasValidMcpToken(req) {
  const expected = process.env.MCP_AUTH_TOKEN;
  const authorization = req.get("authorization") || "";
  if (typeof expected !== "string" || expected.length < 32) return false;
  if (!authorization.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(authorization.slice(7));
  const configured = Buffer.from(expected);
  return supplied.length === configured.length && timingSafeEqual(supplied, configured);
}

function createMcpServer() {
  const server = new McpServer({
    name: "ooosec-u2dpn",
    version: "1.0.0"
  });

  server.registerTool(
    "agent_health",
    {
      title: "OOOSEC Agent health",
      description: "Read-only health check for the existing OOOSEC AI Agent.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
    },
    async () => ({
      content: [{ type: "text", text: JSON.stringify({ status: "ok", service: "ooosec-ai-agent" }) }]
    })
  );

  server.registerTool(
    "privy_list_wallets",
    {
      title: "List connected Privy wallets",
      description: "Read-only inventory of connected Ethereum and Solana wallets. Cannot sign, fund, or send transactions.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
    },
    async () => {
      try {
        const wallets = await listPrivyWallets();
        return { content: [{ type: "text", text: JSON.stringify({ provider: "privy-agent-wallet-cli", wallets }) }] };
      } catch {
        return {
          isError: true,
          content: [{ type: "text", text: "Privy wallet provider is unavailable or not authenticated." }]
        };
      }
    }
  );

  return server;
}

// Public liveness endpoint; it exposes no credentials or account data.
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "ooosec-ai-agent" });
});

// Paid AI execution requires a verified Vestauth caller.
app.post("/chat", async (req, res) => {
  if (!(await isVestauthVerified(req))) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const rawChatId = req.body?.chat_id;
  let chatId = "default";

  if (rawChatId !== undefined) {
    if (
      !(
        (typeof rawChatId === "string" && rawChatId.trim().length > 0) ||
        (typeof rawChatId === "number" && Number.isSafeInteger(rawChatId))
      ) ||
      String(rawChatId).length > 128
    ) {
      res.status(400).json({ error: "chat_id must be a string or safe integer up to 128 characters" });
      return;
    }
    chatId = String(rawChatId).trim();
  }

  if (!message || message.length > 4000) {
    res.status(400).json({ error: "message must be a non-empty string up to 4000 characters" });
    return;
  }

  try {
    const response = await askAI(message, chatId);
    res.json({ response: response || "" });
  } catch {
    res.status(502).json({ error: "AI provider is unavailable" });
  }
});

// Read-only inventory of Privy wallets. Requires a verified Vestauth caller.
app.get("/wallets", async (req, res) => {
  if (!(await isVestauthVerified(req))) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const wallets = await listPrivyWallets();
    res.json({ provider: "privy-agent-wallet-cli", wallets });
  } catch {
    res.status(503).json({ error: "Privy wallet provider is unavailable" });
  }
});

app.get("/whoami", async (req, res) => {
  try {
    const agent = await vestauth.tool.verify(
      req.method,
      `${req.protocol}://${req.get("host")}${req.originalUrl}`,
      req.headers
    );
    res.json({ verified: true, agent });
  } catch {
    res.status(401).json({ verified: false, error: "Unauthorized" });
  }
});

// Stateless MCP Streamable HTTP endpoint. Closed by default until a strong token is configured.
app.all("/mcp", async (req, res) => {
  if (typeof process.env.MCP_AUTH_TOKEN !== "string" || process.env.MCP_AUTH_TOKEN.length < 32) {
    res.status(503).json({ error: "MCP endpoint is not configured" });
    return;
  }
  if (!hasValidMcpToken(req)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const mcp = createMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  try {
    await mcp.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    if (!res.headersSent) res.status(500).json({ error: "MCP request failed" });
    else res.end();
  } finally {
    await transport.close().catch(() => {});
    await mcp.close().catch(() => {});
  }
});

export function startServer(port = 3000) {
  const server = app.listen(port, () => {
    console.log(`API running on port ${port}`);
  });
  server.on("error", (error) => {
    console.error("API server error:", error.code || "UNKNOWN");
  });
  return server;
}
