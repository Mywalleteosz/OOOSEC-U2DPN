import asyncio
import os

from aiogram import BaseMiddleware, Bot, Dispatcher
from aiogram.client.session.aiohttp import AiohttpSession
from aiogram.types import BotCommand, CallbackQuery, Message

from config import BOT_TOKEN, TELEGRAM_ALLOWED_USER_ID
from handlers.dashboard import router as dashboard_router
from handlers.start import router as start_router
from handlers.chat import router as chat_router


class AccessControlMiddleware(BaseMiddleware):
    async def __call__(self, handler, event, data):
        user = event.from_user
        if user is None or user.id != TELEGRAM_ALLOWED_USER_ID:
            if isinstance(event, Message):
                await event.answer("⛔ Доступ запрещён.")
            elif isinstance(event, CallbackQuery):
                await event.answer("⛔ Доступ запрещён.", show_alert=True)
            return None

        return await handler(event, data)


async def main():
    proxy = (os.getenv("PROXY_URL") or "").strip() or None
    session = AiohttpSession(proxy=proxy) if proxy else AiohttpSession()
    bot = Bot(token=BOT_TOKEN, session=session)

    dp = Dispatcher()
    dp.message.outer_middleware(AccessControlMiddleware())
    dp.callback_query.outer_middleware(AccessControlMiddleware())

    dp.include_router(start_router)
    dp.include_router(dashboard_router)
    dp.include_router(chat_router)

    await bot.set_my_commands(
        [
            BotCommand(command="start", description="Открыть Security Desk"),
            BotCommand(command="menu", description="Главное меню"),
            BotCommand(command="help", description="Помощь"),
        ]
    )

    print("🛡️ LI0Tb Security Desk started", flush=True)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
