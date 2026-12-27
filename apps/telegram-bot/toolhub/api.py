"""HTTP-адаптер к API AI-агента."""

import os
from dataclasses import dataclass

import aiohttp

DEFAULT_BASE_URL = "http://127.0.0.1:3000"
HEALTH_TIMEOUT = aiohttp.ClientTimeout(total=5)
REQUEST_TIMEOUT = aiohttp.ClientTimeout(total=130)


@dataclass(frozen=True)
class ApiResult:
    """Результат проверки API."""

    ok: bool
    text: str


def _base_url() -> str:
    """Получить базовый URL API из окружения."""

    return (os.getenv("AI_AGENT_API_URL") or DEFAULT_BASE_URL).rstrip("/")


async def get_health() -> ApiResult:
    """Проверить доступность API через /health."""

    try:
        async with aiohttp.ClientSession(timeout=HEALTH_TIMEOUT) as session:
            async with session.get(f"{_base_url()}/health") as response:
                if response.status != 200:
                    return ApiResult(False, f"⚠️ API вернул HTTP {response.status}.")

                payload = await response.json(content_type=None)
                service = payload.get("service", "unknown")
                status = payload.get("status", "unknown")
                return ApiResult(True, f"✅ API доступен: {service} — {status}.")
    except Exception:
        # Не логируем адрес и заголовки: они могут содержать чувствительные данные.
        return ApiResult(False, "⚠️ API недоступен. Проверьте AI_AGENT_API_URL.")


async def ask_ai(message: str, chat_id: str | int | None = None) -> str:
    """Отправить текст в /chat и вернуть ответ AI."""

    payload = {"message": message}
    if chat_id is not None:
        payload["chat_id"] = str(chat_id)

    async with aiohttp.ClientSession(timeout=REQUEST_TIMEOUT) as session:
        async with session.post(
            f"{_base_url()}/chat",
            json=payload,
        ) as response:
            if response.status != 200:
                raise RuntimeError(f"API вернул HTTP {response.status}")

            payload = await response.json(content_type=None)

    answer = payload.get("response") or payload.get("answer")
    if not isinstance(answer, str) or not answer.strip():
        raise RuntimeError("API вернул пустой ответ")

    return answer.strip()
