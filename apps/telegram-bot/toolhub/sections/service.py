"""Общие обработчики действий Tool Hub."""

from aiogram import F, Router
from aiogram.types import CallbackQuery, InlineKeyboardMarkup

from plugins.security import security as legacy_security

from ..api import get_health
from ..callbacks import ACTION_PREFIX, parse_action
from ..keyboards import action_keyboard
from ..menu import SECTION_BY_ID, action_text
from ..view import edit_callback_message, invalid_callback

router = Router(name="toolhub-service")


class _CallbackMessageAdapter:
    """Адаптер, позволяющий старым обработчикам отвечать через callback."""

    def __init__(self, callback: CallbackQuery, reply_markup: InlineKeyboardMarkup) -> None:
        self.callback = callback
        self.reply_markup = reply_markup

    async def answer(self, text: str, **kwargs: object) -> None:
        # Старые обработчики могут передавать parse_mode; здесь он не нужен.
        del kwargs
        await edit_callback_message(self.callback, text, reply_markup=self.reply_markup)


@router.callback_query(F.data.startswith(f"{ACTION_PREFIX}:"))
async def handle_action(callback: CallbackQuery) -> None:
    """Выполнить действие выбранного раздела."""

    parsed = parse_action(callback.data or "")
    if parsed is None:
        await invalid_callback(callback)
        return

    section_id, action_id = parsed
    section = SECTION_BY_ID.get(section_id)
    action = None if section is None else next(
        (item for item in section.actions if item.id == action_id),
        None,
    )

    if section is None or action is None:
        await invalid_callback(callback)
        return

    await callback.answer()
    reply_markup = action_keyboard(section.id)

    if section.id == "security" and action.id == "legacy":
        adapter = _CallbackMessageAdapter(callback, reply_markup)
        await legacy_security(adapter)
        return

    if section.id == "api" and action.id == "health":
        result = await get_health()
        await edit_callback_message(callback, result.text, reply_markup=reply_markup)
        return

    if section.id == "settings" and action.id == "about":
        about = (
            "OOOSEC TOOL HUB\n\n"
            " Телеграм-бот: aiogram 3\n"
            " AI: через HTTP /chat агента\n"
            " Плагины: динамическая загрузка из plugins/\n"
            " Версия этапа: 1 (навигация и маршрутизация)"
        )
        await edit_callback_message(callback, about, reply_markup=reply_markup)
        return

    await edit_callback_message(
        callback,
        action_text(section, action),
        reply_markup=reply_markup,
    )
