import { listPrivyWallets } from "../web3/wallet.js";

export const PRIVY_LIST_WALLETS_TOOL = Object.freeze({
  type: "function",
  name: "privy_list_wallets",
  description:
    "Read-only: list the Ethereum and Solana wallets already connected to this local Privy Agent Wallet session. Use only when the user asks to inspect connected wallets. This tool cannot sign, fund, send transactions, or access private keys.",
  parameters: {
    type: "object",
    properties: {},
    required: [],
    additionalProperties: false
  }
});

export async function executeAgentTool(
  name,
  args,
  { listWallets = listPrivyWallets } = {}
) {
  if (name !== PRIVY_LIST_WALLETS_TOOL.name) {
    throw new Error("Unsupported agent tool");
  }

  if (
    args === null ||
    typeof args !== "object" ||
    Array.isArray(args) ||
    Object.keys(args).length !== 0
  ) {
    throw new Error("Invalid tool arguments");
  }

  return listWallets();
}
