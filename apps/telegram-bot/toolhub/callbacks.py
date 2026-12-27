"""Кодирование и разбор callback_data для навигации Tool Hub."""

PREFIX = "hub"

MAIN = f"{PREFIX}:main"
NOOP = f"{PREFIX}:noop"

SECTION_PREFIX = f"{PREFIX}:section"
ACTION_PREFIX = f"{PREFIX}:action"
BACK_PREFIX = f"{PREFIX}:back"


def section_callback(section_id: str) -> str:
    """Создать callback для открытия раздела."""

    return f"{SECTION_PREFIX}:{section_id}"


def action_callback(section_id: str, action_id: str) -> str:
    """Создать callback для выполнения действия."""

    return f"{ACTION_PREFIX}:{section_id}:{action_id}"


def back_callback(section_id: str) -> str:
    """Создать callback для возврата в раздел."""

    return f"{BACK_PREFIX}:{section_id}"


def parse_section(data: str) -> str | None:
    """Достать идентификатор раздела из callback."""

    parts = data.split(":")
    if len(parts) == 3 and parts[0] == PREFIX and parts[1] == "section":
        return parts[2]
    return None


def parse_action(data: str) -> tuple[str, str] | None:
    """Достать идентификаторы раздела и действия из callback."""

    parts = data.split(":")
    if len(parts) == 4 and parts[0] == PREFIX and parts[1] == "action":
        return parts[2], parts[3]
    return None


def parse_back(data: str) -> str | None:
    """Достать цель возврата из callback."""

    parts = data.split(":")
    if len(parts) == 3 and parts[0] == PREFIX and parts[1] == "back":
        return parts[2]
    return None
