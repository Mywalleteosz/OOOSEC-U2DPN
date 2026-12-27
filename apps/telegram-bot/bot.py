import asyncio
import logging
import os
from pathlib import Path

from aiogram import Bot, Dispatcher
from aiogram.exceptions import TelegramAPIError
from aiogram.types import CallbackQuery, Message, Update
from dotenv import load_dotenv

from plugin_loader import load_plugins
from toolhub.router import router as toolhub_router

# Загружаем переменные из локального и корневого .env, не изменяя файлы.
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent.parent / ".env")

BOT_TOKEN = os.getenv("BOT_TOKEN") or os.getenv("TELEGRAM_TOKEN")

if not BOT_TOKEN:
    raise RuntimeError("BOT_TOKEN или TELEGRAM_TOKEN не задан в окружении")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

logger = logging.getLogger("ooosec.toolhub")

bot = Bot(token=BOT_TOKEN)
dp = Dispatcher()

# Сначала обрабатываем меню, затем подключаем старые плагины.
dp.include_router(toolhub_router)
load_plugins(dp)


async def handle_error(update: Update, error: Exception) -> None:
    """Централизованно сообщать пользователю об ошибках обработчиков."""

    logger.exception("Ошибка обработки обновления", exc_info=error)

    try:
        if isinstance(update, CallbackQuery):
            await update.answer("⚠️ Ошибка. Попробуйте ещё раз.", show_alert=False)
        elif isinstance(update, Message):
            await update.answer("⚠️ Ошибка. Попробуйте ещё раз.")
    except TelegramAPIError:
        logger.warning("Не удалось отправить сообщение об ошибке")


dp.error.register(handle_error)


async def main() -> None:
    """Запустить бота с поддержкой Tool Hub."""

    try:
        await dp.start_polling(bot)
    finally:
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
