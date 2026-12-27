from aiogram import Router
from aiogram.types import Message
from aiogram.filters import Command


router = Router()


@router.message(Command("security"))
async def security(message: Message):
    await message.answer(
        "🔐 Security plugin активен"
    )
