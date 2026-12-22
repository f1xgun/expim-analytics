"""SQL-driven analytics and drill-down aggregation for the executive dashboard."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from app.models import (
    CatalogAccount,
    CatalogData,
    CatalogProduct,
    DashboardResponse,
    DashboardSummary,
    ExpenseBreakdown,
    InventoryLotRecord,
    LotAllocationDetail,
    MarketplacePerformance,
    PeriodInfo,
    ProductPerformance,
    SaleAllocationDetail,
    SaleExpenseDetail,
    SaleRecord,
)
from app.money import calculate_percent
from app.report_queries import (
    NonSaleExpenseAggregate,
    fetch_catalog_and_mappings,
    fetch_fifo_audit,
    fetch_inventory_as_of_rows,
    fetch_lot_allocations,
    fetch_non_sale_expense_aggregates,
    fetch_non_sale_expense_details,
    fetch_sale_drilldowns,
    fetch_sales_pnl_rows,
    get_data_date_bounds,
)

MARKETPLACE_LABELS = {"ozon": "Ozon", "wb": "Wildberries"}


@dataclass
class _ProductAccumulator:
    product: CatalogProduct
    incomplete_sales_as_of: int
    consumed_as_of_kopecks: int
    sales_count: int = 0
    units_sold: int = 0
    revenue_kopecks: int = 0
    cogs_kopecks: int = 0
    direct_expense_kopecks: int = 0
    product_expense_kopecks: int = 0
    purchased_as_of_kopecks: int = 0
    remaining_quantity: int = 0
    remaining_value_kopecks: int = 0
    has_negative_lot: bool = False
    has_incomplete_fifo: bool = False


@dataclass
class _MarketplaceAccumulator:
    marketplace: str
    label: str
    sales_count: int = 0
    units_sold: int = 0
    revenue_kopecks: int = 0
    cogs_kopecks: int = 0
    sales_expense_kopecks: int = 0
    non_sale_expense_kopecks: int = 0
    has_incomplete_fifo: bool = False


def _resolve_period(
    date_from: str | None,
    date_to: str | None,
    data_min_date: str,
    data_max_date: str,
) -> tuple[str, str]:
    if date_from and date_to:
        if date_from > date_to:
            raise ValueError("Дата начала периода не может быть позже даты окончания")
        return date_from, date_to
    if date_from:
        return date_from, max(data_max_date, date_from)
    if date_to:
        return min(data_min_date, date_to), date_to
    return data_min_date, data_max_date


def _build_sale_records(
    sales_rows: list[sqlite3.Row],
    allocations_by_sale: dict[int, list[SaleAllocationDetail]],
    expenses_by_sale: dict[int, list[SaleExpenseDetail]],
) -> list[SaleRecord]:
    records: list[SaleRecord] = []
    for row in sales_rows:
        sale_id = int(row["sale_id"])
        revenue_kopecks = int(row["revenue_kopecks"])
        profit_kopecks = int(row["profit_kopecks"]) if row["profit_kopecks"] is not None else None
        cogs_kopecks = int(row["cogs_kopecks"]) if row["cogs_kopecks"] is not None else None
        records.append(
            SaleRecord(
                sale_id=sale_id,
                sold_on=str(row["sold_on"]),
                account_id=int(row["account_id"]),
                marketplace=str(row["marketplace"]),
                account_name=str(row["account_name"]),
                product_id=int(row["product_id"]),
                sku=str(row["sku"]),
                product_name=str(row["product_name"]),
                quantity=int(row["quantity"]),
                unit_price_kopecks=int(row["unit_price_kopecks"]),
                revenue_kopecks=revenue_kopecks,
                allocated_quantity=int(row["allocated_quantity"]),
                is_fifo_complete=bool(row["is_fifo_complete"]),
                cogs_kopecks=cogs_kopecks,
                expense_kopecks=int(row["expense_kopecks"]),
                commission_kopecks=int(row["commission_kopecks"]),
                logistics_kopecks=int(row["logistics_kopecks"]),
                advertising_kopecks=int(row["advertising_kopecks"]),
                other_expense_kopecks=int(row["other_expense_kopecks"]),
                profit_kopecks=profit_kopecks,
                margin_percent=calculate_percent(profit_kopecks, revenue_kopecks),
                allocations=allocations_by_sale[sale_id],
                expenses=expenses_by_sale[sale_id],
            )
        )
    return records


def _build_inventory_lot_records(
    inventory_rows: list[sqlite3.Row],
    allocations_by_lot: dict[int, list[LotAllocationDetail]],
) -> list[InventoryLotRecord]:
    return [
        InventoryLotRecord(
            lot_id=int(row["lot_id"]),
            product_id=int(row["product_id"]),
            sku=str(row["sku"]),
            product_name=str(row["product_name"]),
            received_on=str(row["received_on"]),
            initial_quantity=int(row["initial_quantity"]),
            consumed_quantity=int(row["consumed_quantity"]),
            remaining_quantity=int(row["remaining_quantity"]),
            unit_cost_kopecks=int(row["unit_cost_kopecks"]),
            initial_value_kopecks=int(row["initial_quantity"]) * int(row["unit_cost_kopecks"]),
            remaining_value_kopecks=int(row["remaining_value_kopecks"]),
            note=str(row["note"]),
            allocations=allocations_by_lot[int(row["lot_id"])],
        )
        for row in inventory_rows
    ]


def _build_expense_breakdown(
    expenses_by_sale: dict[int, list[SaleExpenseDetail]],
    non_sale_aggregates: list[NonSaleExpenseAggregate],
    total_expense_kopecks: int,
) -> ExpenseBreakdown:
    totals_by_kind: dict[str, int] = {
        "commission": 0,
        "logistics": 0,
        "advertising": 0,
        "storage": 0,
        "penalty": 0,
        "other": 0,
    }
    for expense_lines in expenses_by_sale.values():
        for expense_line in expense_lines:
            totals_by_kind[expense_line.kind] = (
                totals_by_kind.get(expense_line.kind, 0) + expense_line.amount_kopecks
            )
    for aggregate in non_sale_aggregates:
        totals_by_kind[aggregate.kind] = (
            totals_by_kind.get(aggregate.kind, 0) + aggregate.amount_kopecks
        )

    return ExpenseBreakdown(
        commission_kopecks=totals_by_kind["commission"],
        logistics_kopecks=totals_by_kind["logistics"],
        advertising_kopecks=totals_by_kind["advertising"],
        storage_kopecks=totals_by_kind["storage"],
        penalty_kopecks=totals_by_kind["penalty"],
        other_kopecks=totals_by_kind["other"],
        total_kopecks=total_expense_kopecks,
    )


def _build_product_breakdown(
    *,
    catalog_products: list[CatalogProduct],
    sales_records: list[SaleRecord],
    non_sale_aggregates: list[NonSaleExpenseAggregate],
    inventory_lots: list[InventoryLotRecord],
    incomplete_by_product: dict[int, int],
    consumed_by_product: dict[int, int],
    product_id: int | None,
) -> tuple[list[ProductPerformance], int]:
    accumulators: dict[int, _ProductAccumulator] = {
        product.id: _ProductAccumulator(
            product=product,
            incomplete_sales_as_of=incomplete_by_product.get(product.id, 0),
            consumed_as_of_kopecks=consumed_by_product.get(product.id, 0),
        )
        for product in catalog_products
        if product_id is None or product.id == product_id
    }

    for sale in sales_records:
        accumulator = accumulators[sale.product_id]
        accumulator.sales_count += 1
        accumulator.units_sold += sale.quantity
        accumulator.revenue_kopecks += sale.revenue_kopecks
        accumulator.direct_expense_kopecks += sale.expense_kopecks
        if sale.is_fifo_complete and sale.cogs_kopecks is not None:
            accumulator.cogs_kopecks += sale.cogs_kopecks
        else:
            accumulator.has_incomplete_fifo = True

    unallocated_account_expenses_kopecks = 0
    for aggregate in non_sale_aggregates:
        if aggregate.product_id is None:
            unallocated_account_expenses_kopecks += aggregate.amount_kopecks
        elif aggregate.product_id in accumulators:
            accumulators[aggregate.product_id].product_expense_kopecks += aggregate.amount_kopecks

    for lot in inventory_lots:
        if lot.product_id in accumulators:
            accumulator = accumulators[lot.product_id]
            accumulator.purchased_as_of_kopecks += lot.initial_value_kopecks
            accumulator.remaining_quantity += lot.remaining_quantity
            accumulator.remaining_value_kopecks += lot.remaining_value_kopecks
            if lot.remaining_quantity < 0:
                accumulator.has_negative_lot = True

    breakdown: list[ProductPerformance] = []
    for accumulator in accumulators.values():
        total_expense_kopecks = (
            accumulator.direct_expense_kopecks + accumulator.product_expense_kopecks
        )
        inventory_balance_ok = (
            accumulator.incomplete_sales_as_of == 0
            and not accumulator.has_negative_lot
            and accumulator.purchased_as_of_kopecks
            == accumulator.consumed_as_of_kopecks + accumulator.remaining_value_kopecks
        )
        cogs_kopecks: int | None = None
        profit_kopecks: int | None = None
        if not accumulator.has_incomplete_fifo:
            cogs_kopecks = accumulator.cogs_kopecks
            profit_kopecks = accumulator.revenue_kopecks - cogs_kopecks - total_expense_kopecks
        breakdown.append(
            ProductPerformance(
                product_id=accumulator.product.id,
                sku=accumulator.product.sku,
                name=accumulator.product.name,
                mappings=accumulator.product.mappings,
                sales_count=accumulator.sales_count,
                units_sold=accumulator.units_sold,
                revenue_kopecks=accumulator.revenue_kopecks,
                cogs_kopecks=cogs_kopecks,
                direct_expense_kopecks=accumulator.direct_expense_kopecks,
                product_expense_kopecks=accumulator.product_expense_kopecks,
                total_expense_kopecks=total_expense_kopecks,
                profit_kopecks=profit_kopecks,
                margin_percent=calculate_percent(profit_kopecks, accumulator.revenue_kopecks),
                remaining_quantity=accumulator.remaining_quantity,
                remaining_value_kopecks=(
                    accumulator.remaining_value_kopecks if inventory_balance_ok else None
                ),
                has_incomplete_fifo=accumulator.has_incomplete_fifo,
                inventory_balance_ok=inventory_balance_ok,
            )
        )
    return breakdown, unallocated_account_expenses_kopecks


def _build_marketplace_breakdown(
    *,
    catalog_accounts: list[CatalogAccount],
    sales_records: list[SaleRecord],
    non_sale_aggregates: list[NonSaleExpenseAggregate],
    total_revenue_kopecks: int,
    marketplace: str | None,
) -> list[MarketplacePerformance]:
    accumulators: dict[str, _MarketplaceAccumulator] = {}
    for account in catalog_accounts:
        if marketplace is not None and account.marketplace != marketplace:
            continue
        accumulators.setdefault(
            account.marketplace,
            _MarketplaceAccumulator(
                marketplace=account.marketplace,
                label=MARKETPLACE_LABELS.get(account.marketplace, account.name),
            ),
        )

    for sale in sales_records:
        accumulator = accumulators[sale.marketplace]
        accumulator.sales_count += 1
        accumulator.units_sold += sale.quantity
        accumulator.revenue_kopecks += sale.revenue_kopecks
        accumulator.sales_expense_kopecks += sale.expense_kopecks
        if sale.is_fifo_complete and sale.cogs_kopecks is not None:
            accumulator.cogs_kopecks += sale.cogs_kopecks
        else:
            accumulator.has_incomplete_fifo = True

    for aggregate in non_sale_aggregates:
        if aggregate.marketplace in accumulators:
            accumulators[aggregate.marketplace].non_sale_expense_kopecks += aggregate.amount_kopecks

    breakdown: list[MarketplacePerformance] = []
    for accumulator in accumulators.values():
        total_expense_kopecks = (
            accumulator.sales_expense_kopecks + accumulator.non_sale_expense_kopecks
        )
        cogs_kopecks: int | None = None
        profit_kopecks: int | None = None
        if not accumulator.has_incomplete_fifo:
            cogs_kopecks = accumulator.cogs_kopecks
            profit_kopecks = accumulator.revenue_kopecks - cogs_kopecks - total_expense_kopecks
        breakdown.append(
            MarketplacePerformance(
                marketplace=accumulator.marketplace,
                label=accumulator.label,
                sales_count=accumulator.sales_count,
                units_sold=accumulator.units_sold,
                revenue_kopecks=accumulator.revenue_kopecks,
                cogs_kopecks=cogs_kopecks,
                sales_expense_kopecks=accumulator.sales_expense_kopecks,
                non_sale_expense_kopecks=accumulator.non_sale_expense_kopecks,
                total_expense_kopecks=total_expense_kopecks,
                profit_kopecks=profit_kopecks,
                margin_percent=calculate_percent(profit_kopecks, accumulator.revenue_kopecks),
                revenue_share_percent=calculate_percent(
                    accumulator.revenue_kopecks, total_revenue_kopecks
                ),
                has_incomplete_fifo=accumulator.has_incomplete_fifo,
            )
        )
    return breakdown


def _build_summary(
    *,
    sales_records: list[SaleRecord],
    non_sale_aggregates: list[NonSaleExpenseAggregate],
    inventory_lots: list[InventoryLotRecord],
    incomplete_by_product: dict[int, int],
    consumed_as_of_kopecks: int,
    all_products_balanced: bool,
    marketplace: str | None,
) -> DashboardSummary:
    has_incomplete_fifo = any(not sale.is_fifo_complete for sale in sales_records)
    total_revenue_kopecks = sum(sale.revenue_kopecks for sale in sales_records)
    sales_expense_kopecks = sum(sale.expense_kopecks for sale in sales_records)
    non_sale_expense_kopecks = sum(item.amount_kopecks for item in non_sale_aggregates)
    total_expense_kopecks = sales_expense_kopecks + non_sale_expense_kopecks

    total_cogs_kopecks: int | None = None
    total_profit_kopecks: int | None = None
    if not has_incomplete_fifo:
        total_cogs_kopecks = sum(sale.cogs_kopecks or 0 for sale in sales_records)
        total_profit_kopecks = total_revenue_kopecks - total_cogs_kopecks - total_expense_kopecks

    raw_inventory_value_kopecks = sum(lot.remaining_value_kopecks for lot in inventory_lots)
    purchased_as_of_kopecks = sum(lot.initial_value_kopecks for lot in inventory_lots)
    incomplete_sales_as_of_count = sum(incomplete_by_product.values())
    no_negative_lots = all(lot.remaining_quantity >= 0 for lot in inventory_lots)
    inventory_balance_ok = (
        incomplete_sales_as_of_count == 0
        and no_negative_lots
        and all_products_balanced
        and purchased_as_of_kopecks == consumed_as_of_kopecks + raw_inventory_value_kopecks
    )
    return DashboardSummary(
        sales_count=len(sales_records),
        units_sold=sum(sale.quantity for sale in sales_records),
        revenue_kopecks=total_revenue_kopecks,
        cogs_kopecks=total_cogs_kopecks,
        sales_expense_kopecks=sales_expense_kopecks,
        non_sale_expense_kopecks=non_sale_expense_kopecks,
        total_expense_kopecks=total_expense_kopecks,
        profit_kopecks=total_profit_kopecks,
        margin_percent=calculate_percent(total_profit_kopecks, total_revenue_kopecks),
        inventory_quantity=sum(lot.remaining_quantity for lot in inventory_lots),
        inventory_value_kopecks=raw_inventory_value_kopecks if inventory_balance_ok else None,
        purchased_as_of_kopecks=purchased_as_of_kopecks,
        consumed_as_of_kopecks=consumed_as_of_kopecks,
        inventory_balance_ok=inventory_balance_ok,
        has_incomplete_fifo=has_incomplete_fifo,
        incomplete_sales_as_of_count=incomplete_sales_as_of_count,
        inventory_shared_across_marketplaces=marketplace is not None,
    )


def build_dashboard(
    connection: sqlite3.Connection,
    *,
    date_from: str | None = None,
    date_to: str | None = None,
    product_id: int | None = None,
    marketplace: str | None = None,
) -> DashboardResponse:
    """Execute reporting SQL queries and assemble typed KPI, breakdowns, and drill-downs."""
    data_min_date, data_max_date = get_data_date_bounds(connection)
    effective_date_from, effective_date_to = _resolve_period(
        date_from, date_to, data_min_date, data_max_date
    )

    sales_rows = fetch_sales_pnl_rows(
        connection,
        date_from=effective_date_from,
        date_to=effective_date_to,
        product_id=product_id,
        marketplace=marketplace,
    )
    inventory_rows = fetch_inventory_as_of_rows(
        connection,
        date_to=effective_date_to,
        product_id=product_id,
    )
    non_sale_aggregates = fetch_non_sale_expense_aggregates(
        connection,
        date_from=effective_date_from,
        date_to=effective_date_to,
        product_id=product_id,
        marketplace=marketplace,
    )

    catalog_products, catalog_accounts = fetch_catalog_and_mappings(connection)
    allocations_by_sale, expenses_by_sale = fetch_sale_drilldowns(
        connection, [int(row["sale_id"]) for row in sales_rows]
    )
    allocations_by_lot = fetch_lot_allocations(
        connection, [int(row["lot_id"]) for row in inventory_rows], effective_date_to
    )
    non_sale_details = fetch_non_sale_expense_details(
        connection,
        date_from=effective_date_from,
        date_to=effective_date_to,
        product_id=product_id,
        marketplace=marketplace,
    )
    incomplete_by_product, consumed_by_product = fetch_fifo_audit(
        connection, date_to=effective_date_to, product_id=product_id
    )
    consumed_as_of_kopecks = sum(consumed_by_product.values())

    sales_records = _build_sale_records(sales_rows, allocations_by_sale, expenses_by_sale)
    inventory_lots = _build_inventory_lot_records(inventory_rows, allocations_by_lot)
    by_product, unallocated_account_expenses_kopecks = _build_product_breakdown(
        catalog_products=catalog_products,
        sales_records=sales_records,
        non_sale_aggregates=non_sale_aggregates,
        inventory_lots=inventory_lots,
        incomplete_by_product=incomplete_by_product,
        consumed_by_product=consumed_by_product,
        product_id=product_id,
    )
    summary = _build_summary(
        sales_records=sales_records,
        non_sale_aggregates=non_sale_aggregates,
        inventory_lots=inventory_lots,
        incomplete_by_product=incomplete_by_product,
        consumed_as_of_kopecks=consumed_as_of_kopecks,
        all_products_balanced=all(item.inventory_balance_ok for item in by_product),
        marketplace=marketplace,
    )
    by_marketplace = _build_marketplace_breakdown(
        catalog_accounts=catalog_accounts,
        sales_records=sales_records,
        non_sale_aggregates=non_sale_aggregates,
        total_revenue_kopecks=summary.revenue_kopecks,
        marketplace=marketplace,
    )

    return DashboardResponse(
        period=PeriodInfo(
            date_from=effective_date_from,
            date_to=effective_date_to,
            data_min_date=data_min_date,
            data_max_date=data_max_date,
            product_id=product_id,
            marketplace=marketplace,
        ),
        summary=summary,
        expense_breakdown=_build_expense_breakdown(
            expenses_by_sale, non_sale_aggregates, summary.total_expense_kopecks
        ),
        by_product=by_product,
        unallocated_account_expenses_kopecks=unallocated_account_expenses_kopecks,
        by_marketplace=by_marketplace,
        sales=sales_records,
        inventory_lots=inventory_lots,
        non_sale_expenses=non_sale_details,
        catalog=CatalogData(products=catalog_products, accounts=catalog_accounts),
    )
