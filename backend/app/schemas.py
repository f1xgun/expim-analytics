"""Strict Pydantic v2 request schemas for write operations."""

from __future__ import annotations

import re
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StrictInt

from app.money import MAX_ENTITY_ID, MAX_QUANTITY, rubles_to_kopecks

ISO_DATE_PATTERN = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")


def parse_iso_date(value: object) -> date:
    """Accept only date objects (not datetime) or strict ISO YYYY-MM-DD strings."""
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    if not isinstance(value, str) or not ISO_DATE_PATTERN.match(value.strip()):
        raise ValueError("Дата должна быть указана в формате ГГГГ-ММ-ДД")
    try:
        return date.fromisoformat(value.strip())
    except ValueError as error:
        raise ValueError("Указана несуществующая календарная дата") from error


def _parse_json_money(value: object) -> Decimal | int | str:
    if isinstance(value, bool) or value is None:
        raise ValueError("Укажите корректную денежную сумму")
    if isinstance(value, float):
        raise ValueError("Денежную сумму необходимо передавать строкой или целым числом без float")
    if isinstance(value, (Decimal, int, str)):
        return value
    raise ValueError("Некорректный формат денежной суммы")


def _validate_required_non_negative_rubles(value: object) -> Decimal:
    if value is None or (isinstance(value, str) and not value.strip()):
        raise ValueError("Поле суммы обязательно для заполнения")
    kopecks = rubles_to_kopecks(_parse_json_money(value), allow_negative=False)
    return Decimal(kopecks) / Decimal(100)


def _validate_optional_non_negative_rubles(value: object) -> Decimal:
    if value is None or (isinstance(value, str) and not value.strip()):
        return Decimal("0")
    kopecks = rubles_to_kopecks(_parse_json_money(value), allow_negative=False)
    return Decimal(kopecks) / Decimal(100)


def _validate_required_nonzero_rubles(value: object) -> Decimal:
    if value is None or (isinstance(value, str) and not value.strip()):
        raise ValueError("Поле суммы обязательно для заполнения")
    kopecks = rubles_to_kopecks(_parse_json_money(value), allow_negative=True)
    if kopecks == 0:
        raise ValueError("Сумма расхода не может быть равна нулю")
    return Decimal(kopecks) / Decimal(100)


StrictIsoDate = Annotated[date, BeforeValidator(parse_iso_date)]
EntityId = Annotated[StrictInt, Field(gt=0, le=MAX_ENTITY_ID)]
PositiveQuantity = Annotated[StrictInt, Field(gt=0, le=MAX_QUANTITY)]
RequiredNonNegativeRubles = Annotated[
    Decimal,
    BeforeValidator(_validate_required_non_negative_rubles),
]
OptionalNonNegativeRubles = Annotated[
    Decimal,
    BeforeValidator(_validate_optional_non_negative_rubles),
]
RequiredNonZeroRubles = Annotated[
    Decimal,
    BeforeValidator(_validate_required_nonzero_rubles),
]
ExpenseKind = Literal["commission", "logistics", "advertising", "storage", "penalty", "other"]


class CreateLotRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: EntityId
    received_on: StrictIsoDate
    quantity: PositiveQuantity
    unit_cost_rubles: RequiredNonNegativeRubles
    note: str = Field(default="", max_length=200)

    @property
    def unit_cost_kopecks(self) -> int:
        return rubles_to_kopecks(self.unit_cost_rubles)


class CreateSaleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    account_id: EntityId
    product_id: EntityId
    sold_on: StrictIsoDate
    quantity: PositiveQuantity
    unit_price_rubles: RequiredNonNegativeRubles
    commission_rubles: OptionalNonNegativeRubles = Decimal("0")
    logistics_rubles: OptionalNonNegativeRubles = Decimal("0")
    advertising_rubles: OptionalNonNegativeRubles = Decimal("0")
    other_expense_rubles: OptionalNonNegativeRubles = Decimal("0")

    @property
    def unit_price_kopecks(self) -> int:
        return rubles_to_kopecks(self.unit_price_rubles)

    def expense_items_kopecks(self) -> list[tuple[str, int]]:
        pairs = [
            ("commission", rubles_to_kopecks(self.commission_rubles)),
            ("logistics", rubles_to_kopecks(self.logistics_rubles)),
            ("advertising", rubles_to_kopecks(self.advertising_rubles)),
            ("other", rubles_to_kopecks(self.other_expense_rubles)),
        ]
        return [(kind, amount_kopecks) for kind, amount_kopecks in pairs if amount_kopecks > 0]


class CreateExpenseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    account_id: EntityId
    product_id: EntityId | None = None
    incurred_on: StrictIsoDate
    kind: ExpenseKind
    amount_rubles: RequiredNonZeroRubles

    @property
    def amount_kopecks(self) -> int:
        return rubles_to_kopecks(self.amount_rubles, allow_negative=True)
