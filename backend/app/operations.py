"""Transactional write use cases for lots, sales, expenses, and demo reset."""

from __future__ import annotations

import sqlite3

from app.database import reset_demo_data_in_transaction, write_transaction
from app.fifo import recalculate_product_fifo
from app.models import (
    ExpenseCreatedResponse,
    ExpenseDeletedResponse,
    LotCreatedResponse,
    LotDeletedResponse,
    ResetResponse,
    SaleCreatedResponse,
    SaleDeletedResponse,
)
from app.reports import build_dashboard
from app.schemas import CreateExpenseRequest, CreateLotRequest, CreateSaleRequest


class EntityNotFoundError(LookupError):
    """Raised when a referenced product, marketplace account, lot, sale, or expense is missing."""


def _require_lastrowid(cursor: sqlite3.Cursor) -> int:
    if cursor.lastrowid is None:
        raise RuntimeError("SQLite не вернул идентификатор вставленной записи")
    return cursor.lastrowid


def _ensure_product_exists(connection: sqlite3.Connection, product_id: int) -> None:
    if connection.execute("SELECT 1 FROM products WHERE id = ?", (product_id,)).fetchone() is None:
        raise EntityNotFoundError("Товар не найден")


def _ensure_account_exists(connection: sqlite3.Connection, account_id: int) -> None:
    if (
        connection.execute(
            "SELECT 1 FROM marketplace_accounts WHERE id = ?", (account_id,)
        ).fetchone()
        is None
    ):
        raise EntityNotFoundError("Кабинет не найден")


def record_purchase_lot(
    connection: sqlite3.Connection,
    payload: CreateLotRequest,
) -> LotCreatedResponse:
    with write_transaction(connection):
        _ensure_product_exists(connection, payload.product_id)
        cursor = connection.execute(
            """
            INSERT INTO inventory_lots (product_id, received_on, quantity, unit_cost_kopecks, note)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                payload.product_id,
                payload.received_on.isoformat(),
                payload.quantity,
                payload.unit_cost_kopecks,
                payload.note.strip(),
            ),
        )
        lot_id = _require_lastrowid(cursor)
        recalculate_product_fifo(connection, payload.product_id)
        dashboard = build_dashboard(connection)
    return LotCreatedResponse(lot_id=lot_id, dashboard=dashboard)


def delete_purchase_lot(connection: sqlite3.Connection, lot_id: int) -> LotDeletedResponse:
    with write_transaction(connection):
        row = connection.execute(
            "SELECT id, product_id FROM inventory_lots WHERE id = ?",
            (lot_id,),
        ).fetchone()
        if row is None:
            raise EntityNotFoundError("Партия не найдена")
        product_id = int(row["product_id"])
        connection.execute("DELETE FROM fifo_allocations WHERE product_id = ?", (product_id,))
        connection.execute("DELETE FROM inventory_lots WHERE id = ?", (lot_id,))
        recalculate_product_fifo(connection, product_id)
        dashboard = build_dashboard(connection)
    return LotDeletedResponse(deleted_lot_id=lot_id, dashboard=dashboard)


def record_sale(connection: sqlite3.Connection, payload: CreateSaleRequest) -> SaleCreatedResponse:
    sold_iso_date = payload.sold_on.isoformat()
    with write_transaction(connection):
        _ensure_product_exists(connection, payload.product_id)
        _ensure_account_exists(connection, payload.account_id)
        cursor = connection.execute(
            """
            INSERT INTO sales (
                account_id, product_id, external_line_id,
                sold_on, quantity, unit_price_kopecks
            )
            VALUES (?, ?, NULL, ?, ?, ?)
            """,
            (
                payload.account_id,
                payload.product_id,
                sold_iso_date,
                payload.quantity,
                payload.unit_price_kopecks,
            ),
        )
        sale_id = _require_lastrowid(cursor)
        for kind, amount_kopecks in payload.expense_items_kopecks():
            connection.execute(
                """
                INSERT INTO expenses (
                    account_id, product_id, sale_id, external_line_id,
                    incurred_on, kind, amount_kopecks
                )
                VALUES (?, ?, ?, NULL, ?, ?, ?)
                """,
                (
                    payload.account_id,
                    payload.product_id,
                    sale_id,
                    sold_iso_date,
                    kind,
                    amount_kopecks,
                ),
            )
        recalculate_product_fifo(connection, payload.product_id)
        dashboard = build_dashboard(connection)
    return SaleCreatedResponse(sale_id=sale_id, dashboard=dashboard)


def delete_sale_record(connection: sqlite3.Connection, sale_id: int) -> SaleDeletedResponse:
    with write_transaction(connection):
        row = connection.execute(
            "SELECT id, product_id FROM sales WHERE id = ?",
            (sale_id,),
        ).fetchone()
        if row is None:
            raise EntityNotFoundError("Продажа не найдена")
        product_id = int(row["product_id"])
        connection.execute("DELETE FROM sales WHERE id = ?", (sale_id,))
        recalculate_product_fifo(connection, product_id)
        dashboard = build_dashboard(connection)
    return SaleDeletedResponse(deleted_sale_id=sale_id, dashboard=dashboard)


def record_expense(
    connection: sqlite3.Connection,
    payload: CreateExpenseRequest,
) -> ExpenseCreatedResponse:
    with write_transaction(connection):
        _ensure_account_exists(connection, payload.account_id)
        if payload.product_id is not None:
            _ensure_product_exists(connection, payload.product_id)
        cursor = connection.execute(
            """
            INSERT INTO expenses (
                account_id, product_id, sale_id, external_line_id,
                incurred_on, kind, amount_kopecks
            )
            VALUES (?, ?, NULL, NULL, ?, ?, ?)
            """,
            (
                payload.account_id,
                payload.product_id,
                payload.incurred_on.isoformat(),
                payload.kind,
                payload.amount_kopecks,
            ),
        )
        expense_id = _require_lastrowid(cursor)
        dashboard = build_dashboard(connection)
    return ExpenseCreatedResponse(expense_id=expense_id, dashboard=dashboard)


def delete_expense_record(
    connection: sqlite3.Connection, expense_id: int
) -> ExpenseDeletedResponse:
    with write_transaction(connection):
        row = connection.execute("SELECT id FROM expenses WHERE id = ?", (expense_id,)).fetchone()
        if row is None:
            raise EntityNotFoundError("Расход не найден")
        connection.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))
        dashboard = build_dashboard(connection)
    return ExpenseDeletedResponse(deleted_expense_id=expense_id, dashboard=dashboard)


def reset_demo_dataset(connection: sqlite3.Connection) -> ResetResponse:
    with write_transaction(connection):
        reset_demo_data_in_transaction(connection)
        dashboard = build_dashboard(connection)
    return ResetResponse(status="reset", dashboard=dashboard)
