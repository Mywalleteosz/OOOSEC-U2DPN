import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(currentDir, "../../.env");

dotenv.config({ path: envPath });

export const env = {
  botToken: process.env.TELEGRAM_TOKEN,
  allowedUserId: process.env.TELEGRAM_ALLOWED_USER_ID,
  openaiKey: process.env.OPENAI_API_KEY,
  agentId: process.env.AGENT_UID,
  agentSessionStorePath: process.env.AGENT_SESSION_STORE_PATH,
  rpcUrl: process.env.RPC_URL,
  privateKey: process.env.PRIVATE_KEY,
  port: process.env.PORT || 3000
};
