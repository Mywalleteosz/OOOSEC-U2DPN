"""Watch-only EVM address helper.

Безопасность:
- никаких приватных ключей, генерации ключей и импорта ключей;
- только публичный адрес из окружения;
- только чтение баланса, без подписи и отправки транзакций.
"""

import os

from web3 import Web3

RPC_URL = os.getenv("RPC_URL", "https://eth.llamarpc.com")
WALLET_ADDRESS = os.getenv("WALLET_ADDRESS")

w3 = Web3(Web3.HTTPProvider(RPC_URL))


def _is_address(value):
    """Совместимость с web3 v6/v7."""
    if hasattr(w3, "is_address"):
        return w3.is_address(value)
    return w3.isAddress(value)


def _checksum(value):
    """Совместимость с web3 v6/v7."""
    if hasattr(w3, "to_checksum_address"):
        return w3.to_checksum_address(value)
    return w3.toChecksumAddress(value)


def _from_wei(value):
    """Совместимость с web3 v6/v7."""
    if hasattr(w3, "from_wei"):
        return w3.from_wei(value, "ether")
    return w3.fromWei(value, "ether")


class WalletManager:
    """Read-only представление публичного адреса."""

    def __init__(self, address=None):
        self.address = address or WALLET_ADDRESS

    def get_address(self):
        return self.address

    def get_balance(self):
        if not self.address or not _is_address(self.address):
            return 0
        balance_wei = w3.eth.get_balance(_checksum(self.address))
        return _from_wei(balance_wei)
