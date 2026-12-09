"""In-app payments for Ramani: switched off.

Orders are paid outside Jengo and the seller confirms receipt. This interface exists so a
real provider can be added later; until then `NullProvider` answers "not available" and
nothing in the API can mark an order paid on the buyer's word.
"""

from __future__ import annotations

from app.plans import config as C


class PaymentsNotAvailable(RuntimeError):
    pass


class PaymentProvider:
    name = "base"
    available = False

    def start(self, order: dict) -> dict:
        raise NotImplementedError

    def verify_callback(self, raw: bytes, headers: dict[str, str]) -> dict:
        raise NotImplementedError


class NullProvider(PaymentProvider):
    name = "none"
    available = False

    def start(self, order: dict) -> dict:
        raise PaymentsNotAvailable("In-app payments are not available")

    def verify_callback(self, raw: bytes, headers: dict[str, str]) -> dict:
        raise PaymentsNotAvailable("In-app payments are not available")


_provider: PaymentProvider = NullProvider()


def provider() -> PaymentProvider:
    return _provider


def status() -> dict:
    """What the app shows where a payment button would be."""
    return {"enabled": C.payments_enabled() and provider().available, "provider": provider().name}
