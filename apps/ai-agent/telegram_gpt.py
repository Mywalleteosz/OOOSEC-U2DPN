import os
import asyncio

from aiogram import Bot, Dispatcher, types
from aiogram.filters import Command

from openai import OpenAI
from dotenv import load_dotenv


load_dotenv()


bot = Bot(
    token=os.getenv("TELEGRAM_TOKEN")
)

dp = Dispatcher()


client = OpenAI(
    api_key=os.getenv("OPENAI_API_KEY")
)


@dp.message(Command("start"))
async def start(message: types.Message):
    await message.answer(
        "🤖 GPT Agent запущен"
    )


@dp.message()
async def chat(message: types.Message):

    user_text = message.text

    response = client.responses.create(
        model="gpt-5",
        input=user_text
    )

    answer = response.output_text

    await message.answer(answer)



async def main():

    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
