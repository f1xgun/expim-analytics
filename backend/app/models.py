"""Typed Pydantic models for dashboard domain entities and API responses."""

from __future__ import annotations

from pydantic import BaseModel


class ProductMapping(BaseModel):
    marketplace: str
    account_name: str
    identifier_type: str
    external_id: str


class CatalogProduct(BaseModel):
    id: int
    sku: str
    name: str
    mappings: list[ProductMapping] = []


class CatalogAccount(BaseModel):
    id: int
    marketplace: str
    external_account_id: str
    name: str


class CatalogData(BaseModel):
    products: list[CatalogProduct]
    accounts: list[CatalogAccount]


class PeriodInfo(BaseModel):
    date_from: str
    date_to: str
    data_min_date: str
    data_max_date: str
    product_id: int | None
    marketplace: str | None


class SaleAllocationDetail(BaseModel):
    sale_id: int
    lot_id: int
    received_on: str
    lot_note: str
    quantity: int
    unit_cost_kopecks: int
    line_cost_kopecks: int


class SaleExpenseDetail(BaseModel):
    id: int
    sale_id: int
    kind: str
    incurred_on: str
    amount_kopecks: int


class SaleRecord(BaseModel):
    sale_id: int
    sold_on: str
    account_id: int
    marketplace: str
    account_name: str
    product_id: int
    sku: str
    product_name: str
    quantity: int
    unit_price_kopecks: int
    revenue_kopecks: int
    allocated_quantity: int
    is_fifo_complete: bool
    cogs_kopecks: int | None
    expense_kopecks: int
    commission_kopecks: int
    logistics_kopecks: int
    advertising_kopecks: int
    other_expense_kopecks: int
    profit_kopecks: int | None
    margin_percent: str | None
    allocations: list[SaleAllocationDetail]
    expenses: list[SaleExpenseDetail]


class LotAllocationDetail(BaseModel):
    lot_id: int
    sale_id: int
    sold_on: str
    marketplace: str
    account_name: str
    quantity: int
    unit_cost_kopecks: int
    line_cost_kopecks: int


class InventoryLotRecord(BaseModel):
    lot_id: int
    product_id: int
    sku: str
    product_name: str
    received_on: str
    initial_quantity: int
    consumed_quantity: int
    remaining_quantity: int
    unit_cost_kopecks: int
    initial_value_kopecks: int
    remaining_value_kopecks: int
    note: str
    allocations: list[LotAllocationDetail]


class NonSaleExpenseRecord(BaseModel):
    id: int
    account_id: int
    marketplace: str
    account_name: str
    product_id: int | None
    sku: str | None
    product_name: str | None
    incurred_on: str
    kind: str
    amount_kopecks: int


class ExpenseBreakdown(BaseModel):
    commission_kopecks: int
    logistics_kopecks: int
    advertising_kopecks: int
    storage_kopecks: int
    penalty_kopecks: int
    other_kopecks: int
    total_kopecks: int


class ProductPerformance(BaseModel):
    product_id: int
    sku: str
    name: str
    mappings: list[ProductMapping]
    sales_count: int
    units_sold: int
    revenue_kopecks: int
    cogs_kopecks: int | None
    direct_expense_kopecks: int
    product_expense_kopecks: int
    total_expense_kopecks: int
    profit_kopecks: int | None
    margin_percent: str | None
    remaining_quantity: int
    remaining_value_kopecks: int | None
    has_incomplete_fifo: bool
    inventory_balance_ok: bool


class MarketplacePerformance(BaseModel):
    marketplace: str
    label: str
    sales_count: int
    units_sold: int
    revenue_kopecks: int
    cogs_kopecks: int | None
    sales_expense_kopecks: int
    non_sale_expense_kopecks: int
    total_expense_kopecks: int
    profit_kopecks: int | None
    margin_percent: str | None
    revenue_share_percent: str | None
    has_incomplete_fifo: bool


class DashboardSummary(BaseModel):
    sales_count: int
    units_sold: int
    revenue_kopecks: int
    cogs_kopecks: int | None
    sales_expense_kopecks: int
    non_sale_expense_kopecks: int
    total_expense_kopecks: int
    profit_kopecks: int | None
    margin_percent: str | None
    inventory_quantity: int
    inventory_value_kopecks: int | None
    purchased_as_of_kopecks: int
    consumed_as_of_kopecks: int
    inventory_balance_ok: bool
    has_incomplete_fifo: bool
    incomplete_sales_as_of_count: int
    inventory_shared_across_marketplaces: bool


class DashboardResponse(BaseModel):
    period: PeriodInfo
    summary: DashboardSummary
    expense_breakdown: ExpenseBreakdown
    by_product: list[ProductPerformance]
    unallocated_account_expenses_kopecks: int
    by_marketplace: list[MarketplacePerformance]
    sales: list[SaleRecord]
    inventory_lots: list[InventoryLotRecord]
    non_sale_expenses: list[NonSaleExpenseRecord]
    catalog: CatalogData


class HealthResponse(BaseModel):
    status: str


class LotCreatedResponse(BaseModel):
    lot_id: int
    dashboard: DashboardResponse


class LotDeletedResponse(BaseModel):
    deleted_lot_id: int
    dashboard: DashboardResponse


class SaleCreatedResponse(BaseModel):
    sale_id: int
    dashboard: DashboardResponse


class SaleDeletedResponse(BaseModel):
    deleted_sale_id: int
    dashboard: DashboardResponse


class ExpenseCreatedResponse(BaseModel):
    expense_id: int
    dashboard: DashboardResponse


class ExpenseDeletedResponse(BaseModel):
    deleted_expense_id: int
    dashboard: DashboardResponse


class ResetResponse(BaseModel):
    status: str
    dashboard: DashboardResponse
