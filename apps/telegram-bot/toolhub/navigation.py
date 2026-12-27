"""Навигация по главному меню и разделам Tool Hub."""

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, Message

from .callbacks import MAIN, NOOP, parse_back, parse_section
from .keyboards import main_keyboard, section_keyboard
from .menu import SECTION_BY_ID, main_text, section_text
from .view import edit_callback_message, invalid_callback

router = Router(name="toolhub-navigation")


@router.message(Command("start", "menu", "hub"))
async def show_main_menu(message: Message, state: FSMContext) -> None:
    """Показать главное меню по команде."""

    await state.clear()
    await message.answer(main_text(), reply_markup=main_keyboard())


@router.callback_query(F.data == MAIN)
async def callback_main(callback: CallbackQuery, state: FSMContext) -> None:
    """Вернуться в главное меню."""

    await callback.answer()
    await state.clear()
    await edit_callback_message(callback, main_text(), reply_markup=main_keyboard())


@router.callback_query(F.data.startswith("hub:section:"))
async def callback_section(callback: CallbackQuery, state: FSMContext) -> None:
    """Открыть выбранный раздел."""

    section_id = parse_section(callback.data or "")
    section = SECTION_BY_ID.get(section_id or "")

    if section is None:
        await invalid_callback(callback)
        return

    await callback.answer()
    await state.clear()
    await edit_callback_message(
        callback,
        section_text(section),
        reply_markup=section_keyboard(section),
    )


@router.callback_query(F.data.startswith("hub:back:"))
async def callback_back(callback: CallbackQuery, state: FSMContext) -> None:
    """Перейти назад по истории меню."""

    target = parse_back(callback.data or "")
    await callback.answer()

    if target == "main":
        await state.clear()
        await edit_callback_message(callback, main_text(), reply_markup=main_keyboard())
        return

    section = SECTION_BY_ID.get(target or "")
    if section is None:
        await edit_callback_message(
            callback,
            "⚠️ Раздел недоступен.",
            reply_markup=main_keyboard(),
        )
        return

    await state.clear()
    await edit_callback_message(
        callback,
        section_text(section),
        reply_markup=section_keyboard(section),
    )


@router.callback_query(F.data == NOOP)
async def callback_noop(callback: CallbackQuery) -> None:
    """Закрыть служебное уведомление без изменений экрана."""

    await callback.answer()


@router.message(Command("cancel"))
async def cancel_dialog(message: Message, state: FSMContext) -> None:
    """Отменить текущий диалог и вернуть меню."""

    await state.clear()
    await message.answer("Диалог отменён.", reply_markup=main_keyboard())
