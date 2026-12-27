"""Описание разделов и действий главного меню Tool Hub."""

from dataclasses import dataclass


@dataclass(frozen=True)
class ToolAction:
    """Отдельное действие внутри раздела."""

    id: str
    title: str
    description: str


@dataclass(frozen=True)
class ToolSection:
    """Раздел главного меню."""

    id: str
    title: str
    emoji: str
    description: str
    actions: tuple[ToolAction, ...]


SECTIONS: tuple[ToolSection, ...] = (
    ToolSection(
        id="ai_assistant",
        title="AI Assistant",
        emoji="🤖",
        description="Диалог с AI-агентом и быстрые запросы.",
        actions=(
            ToolAction("chat", "Начать диалог", "Отправьте текст — бот передаст его AI-агенту."),
            ToolAction("help", "Как пользоваться", "Короткая памятка по AI-диалогу."),
        ),
    ),
    ToolSection(
        id="osint",
        title="OSINT Tools",
        emoji="🕵️",
        description="Разведка по открытым источникам.",
        actions=(
            ToolAction("domain", "Домен", "Проверка домена и связанных данных."),
            ToolAction("username", "Имя пользователя", "Поиск упоминаний ника в открытых сервисах."),
            ToolAction("leaks", "Утечки", "Проверка известных утечек."),
        ),
    ),
    ToolSection(
        id="security",
        title="Security Tools",
        emoji="🔐",
        description="Инструменты безопасности и проверки.",
        actions=(
            ToolAction("legacy", "Плагин /security", "Вызов уже установленного aiogram-плагина."),
            ToolAction("hash", "Хэши", "Расчёт и сравнение хэшей."),
            ToolAction("password", "Пароли", "Оценка стойкости пароля."),
        ),
    ),
    ToolSection(
        id="network",
        title="Network Tools",
        emoji="🌐",
        description="Сетевые проверки и диагностика.",
        actions=(
            ToolAction("ping", "Ping", "Проверка доступности хоста."),
            ToolAction("dns", "DNS", "Получение DNS-записей."),
            ToolAction("ports", "Порты", "Проверка открытых портов."),
        ),
    ),
    ToolSection(
        id="linux",
        title="Linux Tools",
        emoji="🐧",
        description="Системная диагностика Linux/Termux.",
        actions=(
            ToolAction("uptime", "Uptime", "Время работы и нагрузка системы."),
            ToolAction("disk", "Диск", "Свободное место и монтирования."),
            ToolAction("processes", "Процессы", "Активные процессы."),
        ),
    ),
    ToolSection(
        id="api",
        title="API Tools",
        emoji="🔌",
        description="Работа с локальными и внешними API.",
        actions=(
            ToolAction("health", "Проверка API", "Запрос /health у AI-агента."),
            ToolAction("chat", "AI через API", "Отправить запрос в /chat."),
            ToolAction("docs", "Схема API", "Описание доступных эндпоинтов."),
        ),
    ),
    ToolSection(
        id="prompt",
        title="Prompt Generator",
        emoji="✍️",
        description="Генерация и улучшение промптов.",
        actions=(
            ToolAction("generate", "Сгенерировать", "Собрать промпт по шаблону."),
            ToolAction("improve", "Улучшить", "Переписать существующий промпт."),
        ),
    ),
    ToolSection(
        id="automation",
        title="Automation",
        emoji="⚙️",
        description="Автоматизации и фоновые задачи.",
        actions=(
            ToolAction("status", "Статус задач", "Показать состояние автоматизаций."),
            ToolAction("create", "Новая задача", "Создать задачу для n8n."),
        ),
    ),
    ToolSection(
        id="reports",
        title="Reports",
        emoji="📊",
        description="Отчёты по проверкам и результатам.",
        actions=(
            ToolAction("list", "Последние отчёты", "Список сохранённых отчётов."),
            ToolAction("new", "Новый отчёт", "Сформировать отчёт за текущую сессию."),
        ),
    ),
    ToolSection(
        id="settings",
        title="Settings",
        emoji="🛠️",
        description="Настройки бота и информация о нём.",
        actions=(
            ToolAction("about", "О боте", "Версия, архитектура и источники."),
            ToolAction("language", "Язык", "Язык интерфейса."),
        ),
    ),
)

SECTION_BY_ID: dict[str, ToolSection] = {section.id: section for section in SECTIONS}


def find_action(section_id: str, action_id: str) -> ToolAction | None:
    """Найти действие по идентификаторам раздела и действия."""

    section = SECTION_BY_ID.get(section_id)
    if section is None:
        return None

    for action in section.actions:
        if action.id == action_id:
            return action

    return None


def main_text() -> str:
    """Текст главного меню."""

    return (
        "🛠️ OOOSEC TOOL HUB\n\n"
        "Выберите раздел. Навигация работает через кнопки, "
        "а вернуться назад можно внизу каждого экрана."
    )


def section_text(section: ToolSection) -> str:
    """Текст экрана раздела."""

    return f"{section.emoji} {section.title}\n\n{section.description}"


def action_text(section: ToolSection, action: ToolAction) -> str:
    """Текст экрана действия, которое пока не имеет отдельного обработчика."""

    return (
        f"{section.emoji} {section.title} → {action.title}\n\n"
        f"{action.description}\n\n"
        "🚧 Инструмент подключается в следующем этапе."
    )
