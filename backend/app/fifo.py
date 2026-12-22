"""Deterministic O(lots + sales) per-SKU FIFO allocation engine with strict chronology checks."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from app.money import format_date_russian

AllocationRow = tuple[int, int, int, int, int]


@dataclass
class _LotState:
    id: int
    received_on: str
    initial_quantity: int
    remaining_quantity: int
    unit_cost_kopecks: int


@dataclass(frozen=True)
class _SaleInput:
    id: int
    sold_on: str
    quantity: int


@dataclass
class InsufficientStockError(ValueError):
    """Raised when chronological FIFO cannot cover a sale from lots received on/before sold_on."""

    product_id: int
    product_name: str
    sale_id: int
    sold_on: str
    requested_quantity: int
    available_quantity: int

    @property
    def shortage_quantity(self) -> int:
        return self.requested_quantity - self.available_quantity

    def __str__(self) -> str:
        return (
            f'Недостаточно остатка для "{self.product_name}" на '
            f"{format_date_russian(self.sold_on)}: "
            f"требуется {self.requested_quantity} шт., "
            f"доступно на дату {self.available_quantity} шт. "
            f"(не хватает {self.shortage_quantity} шт.)."
        )


def _load_product_fifo_inputs(
    connection: sqlite3.Connection,
    product_id: int,
) -> tuple[str, list[_LotState], list[_SaleInput]]:
    product_row = connection.execute(
        "SELECT name FROM products WHERE id = ?",
        (product_id,),
    ).fetchone()
    if product_row is None:
        raise ValueError(f"Товар с id={product_id} не найден")

    lots = [
        _LotState(
            id=int(row["id"]),
            received_on=str(row["received_on"]),
            initial_quantity=int(row["quantity"]),
            remaining_quantity=int(row["quantity"]),
            unit_cost_kopecks=int(row["unit_cost_kopecks"]),
        )
        for row in connection.execute(
            """
            SELECT id, received_on, quantity, unit_cost_kopecks
            FROM inventory_lots
            WHERE product_id = ?
            ORDER BY received_on ASC, id ASC
            """,
            (product_id,),
        ).fetchall()
    ]
    sales = [
        _SaleInput(
            id=int(row["id"]),
            sold_on=str(row["sold_on"]),
            quantity=int(row["quantity"]),
        )
        for row in connection.execute(
            """
            SELECT id, sold_on, quantity
            FROM sales
            WHERE product_id = ?
            ORDER BY sold_on ASC, id ASC
            """,
            (product_id,),
        ).fetchall()
    ]
    return str(product_row["name"]), lots, sales


def _allocate_fifo(
    product_id: int,
    product_name: str,
    lots: list[_LotState],
    sales: list[_SaleInput],
) -> list[AllocationRow]:
    """Match chronological sales against eligible lots in O(lots + sales) time."""
    allocations: list[AllocationRow] = []
    eligible_end_index = 0
    active_lot_index = 0
    running_available_quantity = 0

    for sale in sales:
        while (
            eligible_end_index < len(lots) and lots[eligible_end_index].received_on <= sale.sold_on
        ):
            running_available_quantity += lots[eligible_end_index].remaining_quantity
            eligible_end_index += 1

        if running_available_quantity < sale.quantity:
            raise InsufficientStockError(
                product_id=product_id,
                product_name=product_name,
                sale_id=sale.id,
                sold_on=sale.sold_on,
                requested_quantity=sale.quantity,
                available_quantity=running_available_quantity,
            )

        remaining_need = sale.quantity
        while remaining_need > 0:
            while (
                active_lot_index < eligible_end_index
                and lots[active_lot_index].remaining_quantity == 0
            ):
                active_lot_index += 1
            if active_lot_index >= eligible_end_index:
                raise RuntimeError("Нарушение инварианта FIFO: не найдена доступная партия")

            lot = lots[active_lot_index]
            allocated_quantity = min(remaining_need, lot.remaining_quantity)
            lot.remaining_quantity -= allocated_quantity
            running_available_quantity -= allocated_quantity
            remaining_need -= allocated_quantity
            allocations.append(
                (sale.id, lot.id, product_id, allocated_quantity, lot.unit_cost_kopecks)
            )

    return allocations


def _verify_allocations(
    lots: list[_LotState],
    sales: list[_SaleInput],
    allocations: list[AllocationRow],
) -> None:
    """Verify core FIFO invariants at runtime (never disabled under python -O)."""
    lot_by_id = {lot.id: lot for lot in lots}
    sale_by_id = {sale.id: sale for sale in sales}
    consumed_by_lot: dict[int, int] = {}
    allocated_by_sale: dict[int, int] = {}

    for sale_id, lot_id, _, quantity, unit_cost_kopecks in allocations:
        lot = lot_by_id[lot_id]
        sale = sale_by_id[sale_id]
        if quantity <= 0 or unit_cost_kopecks != lot.unit_cost_kopecks:
            raise RuntimeError("Нарушение инварианта FIFO: неверная цена или количество списания")
        if lot.received_on > sale.sold_on:
            raise RuntimeError("Нарушение хронологии FIFO: партия поступила позже продажи")
        consumed_by_lot[lot_id] = consumed_by_lot.get(lot_id, 0) + quantity
        allocated_by_sale[sale_id] = allocated_by_sale.get(sale_id, 0) + quantity

    for lot in lots:
        if consumed_by_lot.get(lot.id, 0) > lot.initial_quantity:
            raise RuntimeError("Нарушение инварианта FIFO: превышение количества партии")
    for sale in sales:
        if allocated_by_sale.get(sale.id, 0) != sale.quantity:
            raise RuntimeError("Нарушение инварианта FIFO: несоответствие списанного количества")


def recalculate_product_fifo(connection: sqlite3.Connection, product_id: int) -> None:
    """Rebuild fifo_allocations for one product inside an active write transaction."""
    if not connection.in_transaction:
        raise RuntimeError("recalculate_product_fifo должен вызываться внутри транзакции")

    product_name, lots, sales = _load_product_fifo_inputs(connection, product_id)
    allocations = _allocate_fifo(product_id, product_name, lots, sales)
    _verify_allocations(lots, sales, allocations)

    connection.execute("DELETE FROM fifo_allocations WHERE product_id = ?", (product_id,))
    connection.executemany(
        """
        INSERT INTO fifo_allocations (sale_id, lot_id, product_id, quantity, unit_cost_kopecks)
        VALUES (?, ?, ?, ?, ?)
        """,
        allocations,
    )


def recalculate_all_fifo(connection: sqlite3.Connection) -> None:
    """Rebuild fifo_allocations for every product in the catalog."""
    product_ids = [
        int(row["id"])
        for row in connection.execute("SELECT id FROM products ORDER BY id ASC").fetchall()
    ]
    for product_id in product_ids:
        recalculate_product_fifo(connection, product_id)
