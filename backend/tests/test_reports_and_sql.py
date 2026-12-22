"""Tests for reporting SQL queries, period filtering, historical stock, and 3-level expenses."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator

import pytest

from app.database import connect_database, ensure_initialized, write_transaction
from app.reports import build_dashboard


@pytest.fixture()
def database_connection() -> Iterator[sqlite3.Connection]:
    connection = connect_database(":memory:")
    ensure_initialized(connection)
    yield connection
    connection.close()


def test_full_period_dashboard_exact_numbers(database_connection: sqlite3.Connection) -> None:
    """Verify exact totals, product breakdown, marketplace breakdown, and balance invariant."""
    dashboard = build_dashboard(database_connection, date_from="2026-12-01", date_to="2026-12-07")
    summary = dashboard.summary

    assert summary.revenue_kopecks == 690_000
    assert summary.cogs_kopecks == 400_000
    assert summary.total_expense_kopecks == 129_000
    assert summary.profit_kopecks == 161_000
    assert summary.margin_percent == "23.33"
    assert summary.inventory_quantity == 4
    assert summary.inventory_value_kopecks == 280_000
    assert summary.purchased_as_of_kopecks == 680_000
    assert summary.consumed_as_of_kopecks == 400_000
    assert summary.inventory_balance_ok is True
    assert summary.has_incomplete_fifo is False

    expense_breakdown = dashboard.expense_breakdown
    assert (
        expense_breakdown.commission_kopecks,
        expense_breakdown.logistics_kopecks,
        expense_breakdown.advertising_kopecks,
    ) == (69_000, 27_000, 33_000)
    assert expense_breakdown.total_kopecks == summary.total_expense_kopecks

    by_product = {product.sku: product for product in dashboard.by_product}
    assert by_product["SKU-A"].revenue_kopecks == 450_000
    assert by_product["SKU-A"].cogs_kopecks == 280_000
    assert by_product["SKU-A"].total_expense_kopecks == 85_000
    assert by_product["SKU-A"].profit_kopecks == 85_000
    assert by_product["SKU-A"].margin_percent == "18.89"
    assert by_product["SKU-A"].remaining_quantity == 1
    assert by_product["SKU-A"].remaining_value_kopecks == 100_000

    assert by_product["SKU-B"].revenue_kopecks == 240_000
    assert by_product["SKU-B"].cogs_kopecks == 120_000
    assert by_product["SKU-B"].total_expense_kopecks == 44_000
    assert by_product["SKU-B"].profit_kopecks == 76_000
    assert by_product["SKU-B"].margin_percent == "31.67"
    assert by_product["SKU-B"].remaining_quantity == 3
    assert by_product["SKU-B"].remaining_value_kopecks == 180_000

    by_marketplace = {
        marketplace.marketplace: marketplace for marketplace in dashboard.by_marketplace
    }
    assert by_marketplace["ozon"].revenue_kopecks == 540_000
    assert by_marketplace["ozon"].cogs_kopecks == 300_000
    assert by_marketplace["ozon"].total_expense_kopecks == 99_000
    assert by_marketplace["ozon"].profit_kopecks == 141_000
    assert by_marketplace["ozon"].margin_percent == "26.11"

    assert by_marketplace["wb"].revenue_kopecks == 150_000
    assert by_marketplace["wb"].cogs_kopecks == 100_000
    assert by_marketplace["wb"].total_expense_kopecks == 30_000
    assert by_marketplace["wb"].profit_kopecks == 20_000
    assert by_marketplace["wb"].margin_percent == "13.33"


def test_period_filter_preserves_full_fifo_history(
    database_connection: sqlite3.Connection,
) -> None:
    """Filtering 06.12-07.12 must keep WB sale on 06.12 valued at 1000 RUB (not 800 RUB)."""
    dashboard = build_dashboard(database_connection, date_from="2026-12-06", date_to="2026-12-07")
    summary = dashboard.summary
    assert summary.revenue_kopecks == 390_000
    assert summary.cogs_kopecks == 220_000
    assert summary.total_expense_kopecks == 74_000
    assert summary.profit_kopecks == 96_000
    assert summary.margin_percent == "24.62"
    assert summary.inventory_quantity == 4
    assert summary.inventory_value_kopecks == 280_000


def test_historical_inventory_valuation_as_of_date_to(
    database_connection: sqlite3.Connection,
) -> None:
    """As of 05.12, inventory must reflect 2x1000 A + 5x600 B = 5000 RUB (7 units)."""
    dashboard = build_dashboard(database_connection, date_from="2026-12-01", date_to="2026-12-05")
    summary = dashboard.summary
    assert summary.revenue_kopecks == 300_000
    assert summary.cogs_kopecks == 180_000
    assert summary.total_expense_kopecks == 55_000
    assert summary.profit_kopecks == 65_000
    assert summary.inventory_quantity == 7
    assert summary.inventory_value_kopecks == 500_000
    assert summary.inventory_balance_ok is True


def test_non_sale_expenses_accounted_and_reconciled(
    database_connection: sqlite3.Connection,
) -> None:
    """Product-level ads and account-level storage (sale_id IS NULL) must flow into P&L cleanly."""
    with write_transaction(database_connection):
        database_connection.execute(
            """
            INSERT INTO expenses (
                account_id, product_id, sale_id, incurred_on, kind, amount_kopecks
            )
            VALUES
              (1, 1, NULL, '2026-12-06', 'advertising', 10000),
              (2, NULL, NULL, '2026-12-06', 'storage', 20000)
            """
        )

    dashboard = build_dashboard(database_connection, date_from="2026-12-01", date_to="2026-12-07")
    summary = dashboard.summary
    assert summary.sales_expense_kopecks == 129_000
    assert summary.non_sale_expense_kopecks == 30_000
    assert summary.total_expense_kopecks == 159_000
    assert summary.profit_kopecks == 131_000
    assert dashboard.unallocated_account_expenses_kopecks == 20_000

    total_product_profit = sum(
        product.profit_kopecks
        for product in dashboard.by_product
        if product.profit_kopecks is not None
    )
    assert (
        total_product_profit - dashboard.unallocated_account_expenses_kopecks
        == summary.profit_kopecks
    )
    total_marketplace_profit = sum(
        marketplace.profit_kopecks
        for marketplace in dashboard.by_marketplace
        if marketplace.profit_kopecks is not None
    )
    assert total_marketplace_profit == summary.profit_kopecks


def test_incomplete_fifo_does_not_drop_sale_or_fake_zero_cogs(
    database_connection: sqlite3.Connection,
) -> None:
    """Damaged FIFO preserves revenue, nulls COGS/profit, and marks balance false across filters."""
    with write_transaction(database_connection):
        database_connection.execute("DELETE FROM fifo_allocations WHERE sale_id = 1 AND lot_id = 2")

    dashboard = build_dashboard(database_connection, date_from="2026-12-01", date_to="2026-12-07")
    assert len(dashboard.sales) == 3
    assert dashboard.summary.revenue_kopecks == 690_000
    assert dashboard.summary.has_incomplete_fifo is True
    assert dashboard.summary.inventory_balance_ok is False
    assert dashboard.summary.cogs_kopecks is None
    assert dashboard.summary.profit_kopecks is None
    assert dashboard.sales[0].is_fifo_complete is False
    assert dashboard.sales[0].cogs_kopecks is None

    wb_dashboard = build_dashboard(
        database_connection, date_from="2026-12-01", date_to="2026-12-07", marketplace="wb"
    )
    assert wb_dashboard.summary.inventory_balance_ok is False
    assert wb_dashboard.summary.incomplete_sales_as_of_count == 1
    assert wb_dashboard.summary.inventory_value_kopecks is None
    assert wb_dashboard.summary.has_incomplete_fifo is False
    assert wb_dashboard.summary.profit_kopecks == 20_000
    wb_products = {product.sku: product for product in wb_dashboard.by_product}
    assert wb_products["SKU-A"].inventory_balance_ok is False
    assert wb_products["SKU-A"].remaining_value_kopecks is None
    assert wb_products["SKU-B"].inventory_balance_ok is True
    assert wb_products["SKU-B"].remaining_value_kopecks == 180_000


def test_single_sided_date_filters_return_empty_valid_period(
    database_connection: sqlite3.Connection,
) -> None:
    """Single-sided date_from after max date or date_to before min date returns empty valid data."""
    after_period = build_dashboard(database_connection, date_from="2026-12-08")
    assert after_period.summary.sales_count == 0
    assert after_period.summary.revenue_kopecks == 0
    assert after_period.summary.inventory_value_kopecks == 280_000

    before_period = build_dashboard(database_connection, date_to="2026-11-30")
    assert before_period.summary.sales_count == 0
    assert before_period.summary.inventory_quantity == 0
    assert before_period.summary.inventory_value_kopecks == 0
