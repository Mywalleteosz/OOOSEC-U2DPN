"""Сборный роутер Tool Hub."""

from aiogram import Router

from .navigation import router as navigation_router
from .sections import ROUTERS as SECTION_ROUTERS

router = Router(name="toolhub")

for section_router in (navigation_router, *SECTION_ROUTERS):
    router.include_router(section_router)
