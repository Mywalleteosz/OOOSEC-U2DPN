"""Разделы Tool Hub с отдельными роутерами."""

from .ai import router as ai_router
from .service import router as service_router

ROUTERS = (ai_router, service_router)
