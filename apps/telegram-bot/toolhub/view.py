"""Вспомогательные функции для безопасного обновления сообщений."""

from aiogram.exceptions import TelegramAPIError, TelegramBadRequest
from aiogram.types import CallbackQuery, InlineKeyboardMarkup


async def edit_callback_message(
    callback: CallbackQuery,
    text: str,
    reply_markup: InlineKeyboardMarkup | None = None,
) -> None:
    """Отредактировать сообщение кнопки, сохраняя работоспособность при ошибке."""

    if callback.message is None:
        await callback.answer("Сообщение недоступно", show_alert=True)
        return

    try:
        await callback.message.edit_text(text, reply_markup=reply_markup)
    except TelegramBadRequest as error:
        # aiogram сообщает о неизменённом сообщении как о bad request.
        if "message is not modified" in str(error).lower():
            return
        await callback.message.answer(text, reply_markup=reply_markup)
    except TelegramAPIError:
        # Если редактирование невозможно, отправляем новое сообщение.
        await callback.message.answer(text, reply_markup=reply_markup)


async def invalid_callback(callback: CallbackQuery, reason: str = "Пункт недоступен") -> None:
    """Сообщить о некорректном или устаревшем callback."""

    await callback.answer(reason, show_alert=False)
