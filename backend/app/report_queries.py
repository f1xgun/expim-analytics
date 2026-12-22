"""Strongly typed read queries executed from backend/queries/report.sql."""

from __future__ import annotations

import json
import sqlite3
from dataclasses import dataclass

from app.models import (
    CatalogAccount,
    CatalogProduct,
    LotAllocationDetail,
    NonSaleExpenseRecord,
    ProductMapping,
    SaleAllocationDetail,
    SaleExpenseDetail,
)
from app.sql_loader import get_sql


@dataclass(frozen=True)
class NonSaleExpenseAggregate:
    account_id: int
    marketplace: str
    account_name: str
    product_id: int | None
    kind: str
    amount_kopecks: int


def get_data_date_bounds(connection: sqlite3.Connection) -> tuple[str, str]:
    """Return min and max operational dates across lots, sales, and expenses."""
    row = connection.execute(get_sql("report", "data_date_bounds")).fetchone()
    min_date = str(row["min_date"]) if row and row["min_date"] else "2026-12-01"
    max_date = str(row["max_date"]) if row and row["max_date"] else "2026-12-07"
    return min_date, max_date


def fetch_sales_pnl_rows(
    connection: sqlite3.Connection,
    *,
    date_from: str,
    date_to: str,
    product_id: int | None,
    marketplace: str | None,
) -> list[sqlite3.Row]:
    rows = connection.execute(
        get_sql("report", "sales_pnl"),
        {"date_from": date_from, "date_to": date_to},
    ).fetchall()
    return [
        row
        for row in rows
        if (product_id is None or int(row["product_id"]) == product_id)
        and (marketplace is None or str(row["marketplace"]) == marketplace)
    ]


def fetch_inventory_as_of_rows(
    connection: sqlite3.Connection,
    *,
    date_to: str,
    product_id: int | None,
) -> list[sqlite3.Row]:
    rows = connection.execute(
        get_sql("report", "inventory_as_of"),
        {"date_to": date_to},
    ).fetchall()
    return [row for row in rows if product_id is None or int(row["product_id"]) == product_id]


def fetch_non_sale_expense_aggregates(
    connection: sqlite3.Connection,
    *,
    date_from: str,
    date_to: str,
    product_id: int | None,
    marketplace: str | None,
) -> list[NonSaleExpenseAggregate]:
    rows = connection.execute(
        get_sql("report", "non_sale_expenses"),
        {"date_from": date_from, "date_to": date_to},
    ).fetchall()
    return [
        NonSaleExpenseAggregate(
            account_id=int(row["account_id"]),
            marketplace=str(row["marketplace"]),
            account_name=str(row["account_name"]),
            product_id=int(row["product_id"]) if row["product_id"] is not None else None,
            kind=str(row["kind"]),
            amount_kopecks=int(row["amount_kopecks"]),
        )
        for row in rows
        if (marketplace is None or str(row["marketplace"]) == marketplace)
        and (
            product_id is None
            or (row["product_id"] is not None and int(row["product_id"]) == product_id)
        )
    ]


def fetch_catalog_and_mappings(
    connection: sqlite3.Connection,
) -> tuple[list[CatalogProduct], list[CatalogAccount]]:
    """Fetch product catalog with external Ozon/WB mappings and marketplace accounts."""
    mappings_by_product: dict[int, list[ProductMapping]] = {}
    for row in connection.execute(get_sql("report", "catalog_mappings")).fetchall():
        product_id = int(row["product_id"])
        mappings_by_product.setdefault(product_id, []).append(
            ProductMapping(
                marketplace=str(row["marketplace"]),
                account_name=str(row["account_name"]),
                identifier_type=str(row["identifier_type"]),
                external_id=str(row["external_id"]),
            )
        )

    products = [
        CatalogProduct(
            id=int(row["id"]),
            sku=str(row["sku"]),
            name=str(row["name"]),
            mappings=mappings_by_product.get(int(row["id"]), []),
        )
        for row in connection.execute(get_sql("report", "catalog_products")).fetchall()
    ]
    accounts = [
        CatalogAccount(
            id=int(row["id"]),
            marketplace=str(row["marketplace"]),
            external_account_id=str(row["external_account_id"]),
            name=str(row["name"]),
        )
        for row in connection.execute(get_sql("report", "catalog_accounts")).fetchall()
    ]
    return products, accounts


def fetch_sale_drilldowns(
    connection: sqlite3.Connection,
    sale_ids: list[int],
) -> tuple[dict[int, list[SaleAllocationDetail]], dict[int, list[SaleExpenseDetail]]]:
    """Fetch FIFO lot allocations and expense lines grouped by sale_id."""
    allocations_by_sale: dict[int, list[SaleAllocationDetail]] = {
        sale_id: [] for sale_id in sale_ids
    }
    expenses_by_sale: dict[int, list[SaleExpenseDetail]] = {sale_id: [] for sale_id in sale_ids}
    if not sale_ids:
        return allocations_by_sale, expenses_by_sale

    parameters = {"sale_ids_json": json.dumps(sale_ids)}
    for row in connection.execute(
        get_sql("report", "sale_allocations_by_ids"), parameters
    ).fetchall():
        detail = SaleAllocationDetail(
            sale_id=int(row["sale_id"]),
            lot_id=int(row["lot_id"]),
            received_on=str(row["received_on"]),
            lot_note=str(row["lot_note"]),
            quantity=int(row["quantity"]),
            unit_cost_kopecks=int(row["unit_cost_kopecks"]),
            line_cost_kopecks=int(row["line_cost_kopecks"]),
        )
        allocations_by_sale[detail.sale_id].append(detail)

    for row in connection.execute(get_sql("report", "sale_expenses_by_ids"), parameters).fetchall():
        expense = SaleExpenseDetail(
            id=int(row["id"]),
            sale_id=int(row["sale_id"]),
            kind=str(row["kind"]),
            incurred_on=str(row["incurred_on"]),
            amount_kopecks=int(row["amount_kopecks"]),
        )
        expenses_by_sale[expense.sale_id].append(expense)

    return allocations_by_sale, expenses_by_sale


def fetch_lot_allocations(
    connection: sqlite3.Connection,
    lot_ids: list[int],
    date_to: str,
) -> dict[int, list[LotAllocationDetail]]:
    """Fetch per-lot FIFO consumption records for sales on/before date_to."""
    allocations_by_lot: dict[int, list[LotAllocationDetail]] = {lot_id: [] for lot_id in lot_ids}
    if not lot_ids:
        return allocations_by_lot

    parameters = {"lot_ids_json": json.dumps(lot_ids), "date_to": date_to}
    for row in connection.execute(
        get_sql("report", "lot_allocations_by_ids"), parameters
    ).fetchall():
        detail = LotAllocationDetail(
            lot_id=int(row["lot_id"]),
            sale_id=int(row["sale_id"]),
            sold_on=str(row["sold_on"]),
            marketplace=str(row["marketplace"]),
            account_name=str(row["account_name"]),
            quantity=int(row["quantity"]),
            unit_cost_kopecks=int(row["unit_cost_kopecks"]),
            line_cost_kopecks=int(row["line_cost_kopecks"]),
        )
        allocations_by_lot[detail.lot_id].append(detail)
    return allocations_by_lot


def fetch_non_sale_expense_details(
    connection: sqlite3.Connection,
    *,
    date_from: str,
    date_to: str,
    product_id: int | None,
    marketplace: str | None,
) -> list[NonSaleExpenseRecord]:
    """Fetch detailed non-sale expenses (product ads, account storage/penalties) in period."""
    rows = connection.execute(
        get_sql("report", "non_sale_expense_details"),
        {"date_from": date_from, "date_to": date_to},
    ).fetchall()
    return [
        NonSaleExpenseRecord(
            id=int(row["id"]),
            account_id=int(row["account_id"]),
            marketplace=str(row["marketplace"]),
            account_name=str(row["account_name"]),
            product_id=int(row["product_id"]) if row["product_id"] is not None else None,
            sku=str(row["sku"]) if row["sku"] is not None else None,
            product_name=str(row["product_name"]) if row["product_name"] is not None else None,
            incurred_on=str(row["incurred_on"]),
            kind=str(row["kind"]),
            amount_kopecks=int(row["amount_kopecks"]),
        )
        for row in rows
        if (marketplace is None or str(row["marketplace"]) == marketplace)
        and (
            product_id is None
            or (row["product_id"] is not None and int(row["product_id"]) == product_id)
        )
    ]


def fetch_fifo_audit(
    connection: sqlite3.Connection,
    *,
    date_to: str,
    product_id: int | None,
) -> tuple[dict[int, int], dict[int, int]]:
    """Audit historical FIFO completeness and allocated cost per product for sales <= date_to."""
    rows = connection.execute(
        get_sql("report", "fifo_audit_as_of"),
        {"date_to": date_to, "product_id": product_id},
    ).fetchall()

    incomplete_by_product: dict[int, int] = {}
    consumed_by_product: dict[int, int] = {}
    for row in rows:
        row_product_id = int(row["product_id"])
        consumed_by_product[row_product_id] = consumed_by_product.get(row_product_id, 0) + int(
            row["allocated_cost_kopecks"]
        )
        if int(row["allocated_quantity"]) != int(row["sale_quantity"]):
            incomplete_by_product[row_product_id] = incomplete_by_product.get(row_product_id, 0) + 1
    return incomplete_by_product, consumed_by_product
