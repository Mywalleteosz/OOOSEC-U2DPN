import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const CLI_PACKAGE = "@privy-io/agent-wallet-cli@0.3.14";
const CLI_TIMEOUT_MS = 20_000;
const CLI_MAX_BUFFER = 64 * 1024;

export function parsePrivyWalletList(output) {
  if (typeof output !== "string") {
    throw new TypeError("Privy wallet output must be a string");
  }

  const wallets = [];
  const pattern = /^\s*(ethereum|solana):\s*(\S+)\s+\(([^)]+)\)\s*$/gim;
  let match;

  while ((match = pattern.exec(output)) !== null) {
    wallets.push({
      chain: match[1].toLowerCase(),
      address: match[2],
      walletId: match[3]
    });
  }

  if (wallets.length === 0) {
    throw new Error("Privy CLI returned no recognized wallets");
  }

  const chains = new Set();
  for (const wallet of wallets) {
    if (chains.has(wallet.chain)) {
      throw new Error("Privy CLI returned duplicate wallet chains");
    }
    chains.add(wallet.chain);
  }

  return wallets;
}

/**
 * Read-only inventory of the wallets provisioned in the local Privy CLI session.
 * Transaction signing, broadcasting, funding and arbitrary RPC are deliberately
 * not exposed through this adapter.
 */
export async function listPrivyWallets({ runner = execFileAsync } = {}) {
  let result;

  try {
    result = await runner(
      "pnpm",
      ["--package=" + CLI_PACKAGE, "dlx", "privy-agent-wallet", "list-wallets"],
      {
        timeout: CLI_TIMEOUT_MS,
        maxBuffer: CLI_MAX_BUFFER,
        windowsHide: true,
        env: process.env
      }
    );
  } catch {
    throw new Error("Privy wallet CLI is unavailable or authentication failed");
  }

  return parsePrivyWalletList(result.stdout || "");
}
