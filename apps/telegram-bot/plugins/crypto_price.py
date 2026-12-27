import requests
from aiogram import Router
from aiogram.filters import Command
from aiogram.types import Message

router = Router()


@router.message(Command("price"))
async def crypto_price(message: Message):

    data = requests.get(
        "https://api.coingecko.com/api/v3/simple/price",
        params={
            "ids":"bitcoin,ethereum",
            "vs_currencies":"usd"
        }
    ).json()

    btc = data["bitcoin"]["usd"]
    eth = data["ethereum"]["usd"]

    await message.answer(
        f"₿ BTC: ${btc}\n"
        f"Ξ ETH: ${eth}"
    )
