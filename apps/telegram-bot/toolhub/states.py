"""Состояния диалога Tool Hub."""

from aiogram.fsm.state import State, StatesGroup


class ToolHubStates(StatesGroup):
    """Состояния, требующие текстового ответа пользователя."""

    ai_chat = State()
