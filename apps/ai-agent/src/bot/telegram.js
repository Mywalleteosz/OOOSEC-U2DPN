import { Bot } from "grammy";
import { env } from "../config/env.js";
import { askAI } from "../ai/openai.js";

if (!env.botToken) {
  throw new Error("TELEGRAM_TOKEN is not configured");
}

if (!/^\d+$/.test(String(env.allowedUserId || ""))) {
  throw new Error("TELEGRAM_ALLOWED_USER_ID is not configured");
}

export const bot = new Bot(env.botToken);

// Персональный доступ: остальные аккаунты не проходят к обработчикам.
bot.use(async (ctx, next) => {
  if (String(ctx.from?.id || "") !== String(env.allowedUserId)) {
    console.warn("Blocked unauthorized Telegram update. Sender ID:", ctx.from?.id ?? "unknown");
    return;
  }

  await next();
});

bot.command("id", async (ctx) => {
  await ctx.reply(`Your Telegram ID: ${ctx.from.id}`);
});

bot.command("start", async (ctx) => {
  await ctx.reply(
    "🤖 AI Agent online\n\nНапиши сообщение, и я отвечу через AI.\n\n/help — список команд"
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    "/start — запуск\n/help — помощь\n/status — состояние агента"
  );
});

bot.command("status", async (ctx) => {
  await ctx.reply("✅ Telegram Bot работает.");
});

bot.on("message:text", async (ctx) => {
  const message = ctx.message.text.trim();

  if (!message || message.length > 4000) {
    await ctx.reply("Сообщение пустое или превышает 4000 символов.");
    return;
  }

  try {
    const answer = await askAI(message);
    await ctx.reply(answer || "AI не вернул текстовый ответ.");
  } catch {
    console.error("AI request failed");
    await ctx.reply("⚠️ Не удалось получить ответ от AI.");
  }
});

bot.catch((error) => {
  console.error(
    "Telegram update error:",
    error.error?.name || "UnknownError"
  );
});

export async function startBot() {
  await bot.start({
    onStart: () => {
      console.log("Telegram Bot polling started");
    }
  });
}
