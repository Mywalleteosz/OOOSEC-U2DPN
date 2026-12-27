import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

/**
 * Minimal serverless MCP surface. Privy wallet inventory is intentionally not
 * registered here: the existing adapter depends on a local Privy CLI session,
 * which is not available in a Vercel Function runtime.
 */
export function createVercelMcpServer() {
  const server = new McpServer({
    name: "ooosec-u2dpn",
    version: "1.0.0"
  });

  server.registerTool(
    "agent_health",
    {
      title: "OOOSEC Agent health",
      description: "Read-only health check for the OOOSEC MCP service hosted on Vercel.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
    },
    async () => ({
      content: [{ type: "text", text: JSON.stringify({ status: "ok", service: "ooosec-u2dpn-mcp", runtime: "vercel" }) }]
    })
  );

  return server;
}
