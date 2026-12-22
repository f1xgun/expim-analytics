"""Exact integer-kopeck money arithmetic and percentage helpers (no float math)."""

from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal, Inexact, InvalidOperation, Rounded, localcontext

HUNDRED = Decimal("100")
PERCENT_QUANTUM = Decimal("0.01")
ASCII_MONEY_PATTERN = re.compile(r"^[+-]?[0-9]+(?:\.[0-9]{1,2})?$")

# Upper bounds keep individual amounts and line totals inside JavaScript Number.MAX_SAFE_INTEGER
# (100_000 quantity * 100_000_000 rubles = 10^15 kopecks < 9.007 * 10^15).
MAX_RUBLES = Decimal("100000000")
MAX_KOPECKS = 10_000_000_000
MAX_QUANTITY = 100_000
MAX_ENTITY_ID = 2_147_483_647


def rubles_to_kopecks(value: Decimal | int | str, *, allow_negative: bool = False) -> int:
    """Convert ruble input to exact kopecks, rejecting >2 decimals, non-ASCII, or overflow."""
    if isinstance(value, bool) or isinstance(value, float):
        raise ValueError("Сумма должна передаваться как целое число, строка или Decimal")

    if isinstance(value, int):
        if not allow_negative and value < 0:
            raise ValueError("Сумма не может быть отрицательной")
        kopecks = value * 100
        if abs(kopecks) > MAX_KOPECKS:
            raise ValueError(f"Сумма превышает допустимый предел ({MAX_RUBLES:,.0f} ₽)")
        return kopecks

    if isinstance(value, str):
        raw_text = value.strip().replace(",", ".")
        if not raw_text or not ASCII_MONEY_PATTERN.fullmatch(raw_text):
            raise ValueError("Укажите сумму цифрами с точностью не более двух знаков после запятой")
        decimal_value = Decimal(raw_text)
    elif isinstance(value, Decimal):
        decimal_value = value
    else:
        raise ValueError("Некорректный формат денежной суммы")

    if not decimal_value.is_finite():
        raise ValueError("Денежная сумма должна быть конечным числом")
    if not allow_negative and decimal_value < 0:
        raise ValueError("Сумма не может быть отрицательной")

    # copy_abs() avoids context rounding/overflow on extreme exponents like 1e1000000
    absolute_value = decimal_value.copy_abs()
    if absolute_value > MAX_RUBLES:
        raise ValueError(f"Сумма превышает допустимый предел ({MAX_RUBLES:,.0f} ₽)")

    try:
        with localcontext() as decimal_context:
            decimal_context.prec = 34
            decimal_context.traps[Inexact] = True
            decimal_context.traps[Rounded] = True
            quantized = decimal_value.quantize(PERCENT_QUANTUM)
            scaled = quantized * HUNDRED
    except (InvalidOperation, Inexact, Rounded, ArithmeticError) as error:
        raise ValueError(
            "Сумма может содержать не более двух знаков после запятой (копейки)"
        ) from error

    kopecks = int(scaled)
    if abs(kopecks) > MAX_KOPECKS:
        raise ValueError(f"Сумма превышает допустимый предел ({MAX_RUBLES:,.0f} ₽)")
    return kopecks


def calculate_percent(numerator: int | None, denominator: int | None) -> str | None:
    """Calculate percentage rounded half-up to 2 decimals as a canonical string (e.g. '23.33')."""
    if numerator is None or denominator is None or denominator == 0:
        return None
    percent = (Decimal(numerator) * HUNDRED / Decimal(denominator)).quantize(
        PERCENT_QUANTUM,
        rounding=ROUND_HALF_UP,
    )
    return format(percent, "f")


def format_date_russian(iso_date: str) -> str:
    """Format ISO YYYY-MM-DD as DD.MM.YYYY for Russian error messages."""
    parts = iso_date.split("-")
    if len(parts) == 3:
        return f"{parts[2]}.{parts[1]}.{parts[0]}"
    return iso_date
