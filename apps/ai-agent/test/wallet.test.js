import assert from "node:assert/strict";
import { test } from "node:test";
import { listPrivyWallets, parsePrivyWalletList } from "../src/web3/wallet.js";

const sample = `Wallets:\n\n  ethereum: 0x763492EaC1e4d699ADC4E9Ea13e6a440e5bc6Eb6 (hibax1d76t4sb7q8xe6oezjc)\n  solana: GqYdJe15pcqU1tGtum2dyfkVruh2VHCRrM6rAEC91htQ (f02yhd2xhf22kicwsp3k5wul)\n`;

test("parsePrivyWalletList returns Ethereum and Solana wallet metadata", () => {
  assert.deepEqual(parsePrivyWalletList(sample), [
    {
      chain: "ethereum",
      address: "0x763492EaC1e4d699ADC4E9Ea13e6a440e5bc6Eb6",
      walletId: "hibax1d76t4sb7q8xe6oezjc"
    },
    {
      chain: "solana",
      address: "GqYdJe15pcqU1tGtum2dyfkVruh2VHCRrM6rAEC91htQ",
      walletId: "f02yhd2xhf22kicwsp3k5wul"
    }
  ]);
});

test("parsePrivyWalletList rejects unrecognized output", () => {
  assert.throws(() => parsePrivyWalletList("logged in"), /no recognized wallets/);
});

test("parsePrivyWalletList rejects duplicate chain entries", () => {
  assert.throws(
    () => parsePrivyWalletList(`${sample}\n  ethereum: 0xabc (duplicate)`),
    /duplicate wallet chains/
  );
});

test("listPrivyWallets invokes only the read-only list-wallets command", async () => {
  let invocation;
  const wallets = await listPrivyWallets({
    runner: async (...args) => {
      invocation = args;
      return { stdout: sample, stderr: "" };
    }
  });

  assert.equal(invocation[0], "pnpm");
  assert.deepEqual(invocation[1], [
    "--package=@privy-io/agent-wallet-cli@0.3.14",
    "dlx",
    "privy-agent-wallet",
    "list-wallets"
  ]);
  assert.equal(wallets.length, 2);
});
