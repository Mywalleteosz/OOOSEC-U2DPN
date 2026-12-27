"""Обработчики AI Assistant."""

from aiogram import F, Router
from aiogram.fsm.context import FSMContext
from aiogram.utils.chat_action import ChatActionSender
from aiogram.types import CallbackQuery, Message

from ..api import ask_ai
from ..callbacks import action_callback
from ..keyboards import action_keyboard
from ..states import ToolHubStates
from ..view import edit_callback_message

router = Router(name="toolhub-ai")

CHAT_ACTIONS = {
    action_callback("ai_assistant", "chat"),
    action_callback("api", "chat"),
}

AI_HELP = (
    "🤖 AI Assistant\n\n"
    "Нажмите «Начать диалог», затем отправьте вопрос текстом.\n"
    "Для выхода используйте /cancel или кнопку «Назад»."
)


@router.callback_query(F.data.in_(CHAT_ACTIONS))
async def start_ai_chat(callback: CallbackQuery, state: FSMContext) -> None:
    """Перейти в режим ввода сообщения для AI."""

    section_id = "ai_assistant" if callback.data == action_callback("ai_assistant", "chat") else "api"

    await callback.answer()
    await state.set_state(ToolHubStates.ai_chat)
    await state.update_data(hub_return_section=section_id)
    await edit_callback_message(
        callback,
        "🤖 Отправьте вопрос для AI.\n\n/cancel — отменить диалог.",
        reply_markup=action_keyboard(section_id),
    )


@router.callback_query(F.data == action_callback("ai_assistant", "help"))
async def ai_help(callback: CallbackQuery) -> None:
    """Показать памятку по AI-диалогу."""

    await callback.answer()
    await edit_callback_message(
        callback,
        AI_HELP,
        reply_markup=action_keyboard("ai_assistant"),
    )


@router.message(ToolHubStates.ai_chat)
async def handle_ai_message(message: Message, state: FSMContext) -> None:
    """Передать текст пользователя AI-агенту."""

    text = (message.text or "").strip()
    if not text:
        await message.answer("Сообщение пустое. Отправьте текст или /cancel.")
        return

    if len(text) > 2000:
        await message.answer("Слишком длинный запрос. Ограничение — 2000 символов.")
        return

    data = await state.get_data()
    section_id = str(data.get("hub_return_section", "ai_assistant"))
    waiting = await message.answer("🤔 Отправляю запрос AI-агенту…")

    try:
        if message.chat is None:
            raise RuntimeError("Telegram chat context is unavailable")

        async with ChatActionSender.typing(
            chat_id=message.chat.id,
            bot=message.bot,
            message_thread_id=message.message_thread_id,
        ):
            answer = await ask_ai(text, message.chat.id)
    except Exception:
        await waiting.edit_text("⚠️ Не удалось получить ответ от AI. Попробуйте позже.")
        return

    await waiting.edit_text(answer[:4096])
    await message.answer(
        "Задайте ещё вопрос или вернитесь в меню.",
        reply_markup=action_keyboard(section_id),
    )
