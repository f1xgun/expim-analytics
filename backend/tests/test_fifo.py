"""Unit and transactional tests for FIFO engine and database integrity invariants."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator

import pytest

from app.database import connect_database, ensure_initialized, write_transaction
from app.fifo import InsufficientStockError, recalculate_product_fifo
from app.reports import build_dashboard


@pytest.fixture()
def database_connection() -> Iterator[sqlite3.Connection]:
    connection = connect_database(":memory:")
    ensure_initialized(connection)
    yield connection
    connection.close()


def test_seed_fifo_allocations_match_expim_specification(
    database_connection: sqlite3.Connection,
) -> None:
    """Sale 1 (05.12, 2 units A) consumes 1x800 + 1x1000; Sale 2 consumes 1x1000."""
    allocations = database_connection.execute(
        """
        SELECT sale_id, lot_id, product_id, quantity, unit_cost_kopecks
        FROM fifo_allocations
        ORDER BY sale_id, lot_id
        """
    ).fetchall()
    assert [tuple(row) for row in allocations] == [
        (1, 1, 1, 1, 80_000),
        (1, 2, 1, 1, 100_000),
        (2, 2, 1, 1, 100_000),
        (3, 3, 2, 2, 60_000),
    ]


def test_backdated_receipt_recalculates_fifo_and_profit(
    database_connection: sqlite3.Connection,
) -> None:
    """Adding a 02.12 lot (1x900) shifts Sale 1 COGS to 1700 and total profit to 1710."""
    with write_transaction(database_connection):
        database_connection.execute(
            """
            INSERT INTO inventory_lots (product_id, received_on, quantity, unit_cost_kopecks, note)
            VALUES (1, '2026-12-02', 1, 90000, 'Дозакупка задним числом')
            """
        )
        recalculate_product_fifo(database_connection, 1)

    dashboard = build_dashboard(database_connection, date_from="2026-12-01", date_to="2026-12-07")
    summary = dashboard.summary
    assert summary.revenue_kopecks == 690_000
    assert summary.cogs_kopecks == 390_000
    assert summary.total_expense_kopecks == 129_000
    assert summary.profit_kopecks == 171_000
    assert summary.inventory_quantity == 5
    assert summary.inventory_value_kopecks == 380_000
    assert summary.inventory_balance_ok is True


def test_sale_before_lot_arrival_rejected_and_rolled_back(
    database_connection: sqlite3.Connection,
) -> None:
    """A sale on 02.12 for 2 units of A must fail: future 03.12 lot cannot cover it."""
    with pytest.raises(InsufficientStockError) as error_info:
        with write_transaction(database_connection):
            database_connection.execute(
                """
                INSERT INTO sales (
                    account_id, product_id, external_line_id,
                    sold_on, quantity, unit_price_kopecks
                )
                VALUES (1, 1, NULL, '2026-12-02', 2, 150000)
                """
            )
            recalculate_product_fifo(database_connection, 1)

    assert error_info.value.available_quantity == 1
    assert error_info.value.requested_quantity == 2
    assert error_info.value.shortage_quantity == 1
    assert database_connection.execute("SELECT COUNT(*) FROM sales").fetchone()[0] == 3
    assert database_connection.execute("SELECT COUNT(*) FROM fifo_allocations").fetchone()[0] == 4


def test_backdated_sale_causing_downstream_shortage_rolls_back(
    database_connection: sqlite3.Connection,
) -> None:
    """Selling 3 units on 04.12 leaves 05.12 short and must roll back cleanly."""
    with pytest.raises(InsufficientStockError) as error_info:
        with write_transaction(database_connection):
            database_connection.execute(
                """
                INSERT INTO sales (
                    account_id, product_id, external_line_id,
                    sold_on, quantity, unit_price_kopecks
                )
                VALUES (1, 1, NULL, '2026-12-04', 3, 150000)
                """
            )
            recalculate_product_fifo(database_connection, 1)

    assert error_info.value.sold_on == "2026-12-05"
    assert error_info.value.available_quantity == 1
    assert error_info.value.requested_quantity == 2
    assert database_connection.execute("SELECT COUNT(*) FROM sales").fetchone()[0] == 3


def test_composite_fk_and_type_checks_protect_db_integrity(
    database_connection: sqlite3.Connection,
) -> None:
    """Composite FKs and typeof checks reject cross-product lots and float quantities."""
    with pytest.raises(sqlite3.IntegrityError):
        database_connection.execute(
            """
            INSERT INTO fifo_allocations (sale_id, lot_id, product_id, quantity, unit_cost_kopecks)
            VALUES (1, 3, 1, 1, 60000)
            """
        )
    with pytest.raises(sqlite3.IntegrityError):
        database_connection.execute(
            """
            INSERT INTO inventory_lots (product_id, received_on, quantity, unit_cost_kopecks)
            VALUES (1, '2026-12-08', 1.5, 50000)
            """
        )
    with pytest.raises(sqlite3.IntegrityError):
        database_connection.execute(
            """
            INSERT INTO expenses (
                account_id, product_id, sale_id, incurred_on, kind, amount_kopecks
            )
            VALUES (2, 1, 1, '2026-12-05', 'other', 100)
            """
        )
