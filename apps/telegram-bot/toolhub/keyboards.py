"""Inline-клавиатуры Tool Hub."""

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup

from .callbacks import MAIN, NOOP, action_callback, back_callback, section_callback
from .menu import SECTIONS, ToolSection


def main_keyboard() -> InlineKeyboardMarkup:
    """Клавиатура главного меню."""

    buttons = [
        InlineKeyboardButton(
            text=f"{section.emoji} {section.title}",
            callback_data=section_callback(section.id),
        )
        for section in SECTIONS
    ]

    rows = [buttons[index:index + 2] for index in range(0, len(buttons), 2)]
    rows.append([InlineKeyboardButton(text="🔄 Обновить меню", callback_data=MAIN)])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def section_keyboard(section: ToolSection) -> InlineKeyboardMarkup:
    """Клавиатура раздела с действиями и кнопкой возврата."""

    buttons = [
        InlineKeyboardButton(
            text=f"• {action.title}",
            callback_data=action_callback(section.id, action.id),
        )
        for action in section.actions
    ]

    rows = [[button] for button in buttons]
    rows.append([InlineKeyboardButton(text="⬅️ Главное меню", callback_data=back_callback("main"))])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def action_keyboard(section_id: str) -> InlineKeyboardMarkup:
    """Клавиатура экрана действия."""

    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="⬅️ Назад", callback_data=back_callback(section_id)),
                InlineKeyboardButton(text="🏠 Меню", callback_data=MAIN),
            ]
        ]
    )


def notice_keyboard() -> InlineKeyboardMarkup:
    """Минимальная клавиатура для служебных сообщений."""

    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="Понятно", callback_data=NOOP)]
        ]
    )
