import assert from "node:assert/strict";
import { test } from "node:test";
import {
  executeAgentTool,
  PRIVY_LIST_WALLETS_TOOL
} from "../src/skills/registry.js";

test("Privy wallet tool is read-only and accepts no arguments", () => {
  assert.equal(PRIVY_LIST_WALLETS_TOOL.type, "function");
  assert.equal(PRIVY_LIST_WALLETS_TOOL.name, "privy_list_wallets");
  assert.equal(PRIVY_LIST_WALLETS_TOOL.parameters.additionalProperties, false);
  assert.deepEqual(PRIVY_LIST_WALLETS_TOOL.parameters.properties, {});
  assert.match(PRIVY_LIST_WALLETS_TOOL.description, /Read-only/);
});

test("executeAgentTool dispatches the wallet inventory handler", async () => {
  let called = false;
  const result = await executeAgentTool(
    "privy_list_wallets",
    {},
    { listWallets: async () => { called = true; return [{ chain: "ethereum" }]; } }
  );

  assert.equal(called, true);
  assert.deepEqual(result, [{ chain: "ethereum" }]);
});

test("executeAgentTool rejects unknown tools and unexpected arguments", async () => {
  await assert.rejects(
    executeAgentTool("privy_send_transaction", {}, { listWallets: async () => [] }),
    /Unsupported agent tool/
  );
  await assert.rejects(
    executeAgentTool("privy_list_wallets", { to: "0xabc" }, { listWallets: async () => [] }),
    /Invalid tool arguments/
  );
});
