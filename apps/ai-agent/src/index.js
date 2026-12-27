import { env } from "./config/env.js";
import { startServer } from "./api/server.js";
import { startBot, bot } from "./bot/telegram.js";

const port = Number(env.port);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("Invalid API port configuration");
}

console.log("Starting OOOSEC AI Agent...");

const server = startServer(port);

startBot().catch((error) => {
  console.error(
    "Telegram startup failed:",
    error.error?.name || error.name || "UnknownError"
  );

  server.close();
  process.exitCode = 1;
});

// Корректное завершение процессов.
function shutdown(signal) {
  console.log(`Received ${signal}, shutting down...`);

  bot.stop();
  server.close(() => {
    console.log("AI Agent stopped");
    process.exit(0);
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
