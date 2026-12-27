import { startServer } from "./server.js";

const port = Number(process.env.AI_AGENT_API_PORT || 3001);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("Invalid AI_AGENT_API_PORT configuration");
}

console.log("Starting OOOSEC AI Agent API...");
const server = startServer(port);

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down AI Agent API...`);
  server.close((error) => {
    if (error) {
      console.error("AI Agent API shutdown failed:", error.code || "UNKNOWN");
      process.exitCode = 1;
      return;
    }
    console.log("AI Agent API stopped");
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
