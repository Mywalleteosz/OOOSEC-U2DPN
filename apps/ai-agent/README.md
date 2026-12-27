# OOOSEC AI Agent

Existing OpenAI Agents API client, Telegram integration, and read-only Privy wallet adapter.

## HTTP security (self-hosted Express)

- `GET /health` is a public liveness check and exposes no account data.
- `POST /chat` requires a valid Vestauth-signed request before any OpenAI call.
- `GET /wallets` and `GET /whoami` require Vestauth verification.
- `/mcp` uses MCP Streamable HTTP and a bearer token. It is disabled unless `MCP_AUTH_TOKEN` is configured with at least 32 characters.

## Vercel MCP deployment

Set the Vercel project's Root Directory to `apps/ai-agent`. The serverless MCP endpoint is `/api/mcp` and is implemented independently of the long-running Telegram bot process.

Configure `MCP_AUTH_TOKEN` as a Vercel environment variable for Preview and Production. Generate a dedicated token locally:

```bash
openssl rand -hex 32
```

Enter the generated value directly in Vercel Project Settings → Environment Variables. Do not commit it, put it in a URL, or paste it into source files. The endpoint returns HTTP 503 until a sufficiently long token is configured, and HTTP 401 for invalid bearer credentials.

The Vercel deployment currently exposes only `agent_health`. The existing `privy_list_wallets` implementation depends on an authenticated local Privy CLI session and is deliberately excluded from Vercel Functions; it must be migrated to a server-compatible Privy authentication method before it can safely be exposed from Vercel.

## MCP tools

- `agent_health` — read-only service health.
- `privy_list_wallets` — available only in the self-hosted Express MCP server; read-only inventory of Ethereum/Solana wallets.

No signing, funding, transfers, arbitrary RPC, shell execution, or paid AI chat tool is exposed through MCP.

## Tests

```bash
npm test
npm audit
```
