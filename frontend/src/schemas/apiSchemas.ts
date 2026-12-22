import { z } from "zod";

export const marketplaceSchema = z.enum(["ozon", "wb"]);
export const expenseKindSchema = z.enum([
  "commission",
  "logistics",
  "advertising",
  "storage",
  "penalty",
  "other",
]);

export const productMappingSchema = z.object({
  marketplace: z.string(),
  account_name: z.string(),
  identifier_type: z.string(),
  external_id: z.string(),
});

export const catalogProductSchema = z.object({
  id: z.number().int(),
  sku: z.string(),
  name: z.string(),
  mappings: z.array(productMappingSchema),
});

export const catalogAccountSchema = z.object({
  id: z.number().int(),
  marketplace: marketplaceSchema,
  external_account_id: z.string(),
  name: z.string(),
});

export const catalogDataSchema = z.object({
  products: z.array(catalogProductSchema),
  accounts: z.array(catalogAccountSchema),
});

export const periodInfoSchema = z.object({
  date_from: z.string(),
  date_to: z.string(),
  data_min_date: z.string(),
  data_max_date: z.string(),
  product_id: z.number().int().nullable(),
  marketplace: marketplaceSchema.nullable(),
});

export const saleAllocationDetailSchema = z.object({
  sale_id: z.number().int(),
  lot_id: z.number().int(),
  received_on: z.string(),
  lot_note: z.string(),
  quantity: z.number().int(),
  unit_cost_kopecks: z.number().int(),
  line_cost_kopecks: z.number().int(),
});

export const saleExpenseDetailSchema = z.object({
  id: z.number().int(),
  sale_id: z.number().int(),
  kind: z.string(),
  incurred_on: z.string(),
  amount_kopecks: z.number().int(),
});

export const saleRecordSchema = z.object({
  sale_id: z.number().int(),
  sold_on: z.string(),
  account_id: z.number().int(),
  marketplace: marketplaceSchema,
  account_name: z.string(),
  product_id: z.number().int(),
  sku: z.string(),
  product_name: z.string(),
  quantity: z.number().int(),
  unit_price_kopecks: z.number().int(),
  revenue_kopecks: z.number().int(),
  allocated_quantity: z.number().int(),
  is_fifo_complete: z.boolean(),
  cogs_kopecks: z.number().int().nullable(),
  expense_kopecks: z.number().int(),
  commission_kopecks: z.number().int(),
  logistics_kopecks: z.number().int(),
  advertising_kopecks: z.number().int(),
  other_expense_kopecks: z.number().int(),
  profit_kopecks: z.number().int().nullable(),
  margin_percent: z.string().nullable(),
  allocations: z.array(saleAllocationDetailSchema),
  expenses: z.array(saleExpenseDetailSchema),
});

export const lotAllocationDetailSchema = z.object({
  lot_id: z.number().int(),
  sale_id: z.number().int(),
  sold_on: z.string(),
  marketplace: marketplaceSchema,
  account_name: z.string(),
  quantity: z.number().int(),
  unit_cost_kopecks: z.number().int(),
  line_cost_kopecks: z.number().int(),
});

export const inventoryLotRecordSchema = z.object({
  lot_id: z.number().int(),
  product_id: z.number().int(),
  sku: z.string(),
  product_name: z.string(),
  received_on: z.string(),
  initial_quantity: z.number().int(),
  consumed_quantity: z.number().int(),
  remaining_quantity: z.number().int(),
  unit_cost_kopecks: z.number().int(),
  initial_value_kopecks: z.number().int(),
  remaining_value_kopecks: z.number().int(),
  note: z.string(),
  allocations: z.array(lotAllocationDetailSchema),
});

export const nonSaleExpenseRecordSchema = z.object({
  id: z.number().int(),
  account_id: z.number().int(),
  marketplace: marketplaceSchema,
  account_name: z.string(),
  product_id: z.number().int().nullable(),
  sku: z.string().nullable(),
  product_name: z.string().nullable(),
  incurred_on: z.string(),
  kind: z.string(),
  amount_kopecks: z.number().int(),
});

export const expenseBreakdownSchema = z.object({
  commission_kopecks: z.number().int(),
  logistics_kopecks: z.number().int(),
  advertising_kopecks: z.number().int(),
  storage_kopecks: z.number().int(),
  penalty_kopecks: z.number().int(),
  other_kopecks: z.number().int(),
  total_kopecks: z.number().int(),
});

export const productPerformanceSchema = z.object({
  product_id: z.number().int(),
  sku: z.string(),
  name: z.string(),
  mappings: z.array(productMappingSchema),
  sales_count: z.number().int(),
  units_sold: z.number().int(),
  revenue_kopecks: z.number().int(),
  cogs_kopecks: z.number().int().nullable(),
  direct_expense_kopecks: z.number().int(),
  product_expense_kopecks: z.number().int(),
  total_expense_kopecks: z.number().int(),
  profit_kopecks: z.number().int().nullable(),
  margin_percent: z.string().nullable(),
  remaining_quantity: z.number().int(),
  remaining_value_kopecks: z.number().int().nullable(),
  has_incomplete_fifo: z.boolean(),
  inventory_balance_ok: z.boolean(),
});

export const marketplacePerformanceSchema = z.object({
  marketplace: marketplaceSchema,
  label: z.string(),
  sales_count: z.number().int(),
  units_sold: z.number().int(),
  revenue_kopecks: z.number().int(),
  cogs_kopecks: z.number().int().nullable(),
  sales_expense_kopecks: z.number().int(),
  non_sale_expense_kopecks: z.number().int(),
  total_expense_kopecks: z.number().int(),
  profit_kopecks: z.number().int().nullable(),
  margin_percent: z.string().nullable(),
  revenue_share_percent: z.string().nullable(),
  has_incomplete_fifo: z.boolean(),
});

export const dashboardSummarySchema = z.object({
  sales_count: z.number().int(),
  units_sold: z.number().int(),
  revenue_kopecks: z.number().int(),
  cogs_kopecks: z.number().int().nullable(),
  sales_expense_kopecks: z.number().int(),
  non_sale_expense_kopecks: z.number().int(),
  total_expense_kopecks: z.number().int(),
  profit_kopecks: z.number().int().nullable(),
  margin_percent: z.string().nullable(),
  inventory_quantity: z.number().int(),
  inventory_value_kopecks: z.number().int().nullable(),
  purchased_as_of_kopecks: z.number().int(),
  consumed_as_of_kopecks: z.number().int(),
  inventory_balance_ok: z.boolean(),
  has_incomplete_fifo: z.boolean(),
  incomplete_sales_as_of_count: z.number().int(),
  inventory_shared_across_marketplaces: z.boolean(),
});

export const dashboardResponseSchema = z.object({
  period: periodInfoSchema,
  summary: dashboardSummarySchema,
  expense_breakdown: expenseBreakdownSchema,
  by_product: z.array(productPerformanceSchema),
  unallocated_account_expenses_kopecks: z.number().int(),
  by_marketplace: z.array(marketplacePerformanceSchema),
  sales: z.array(saleRecordSchema),
  inventory_lots: z.array(inventoryLotRecordSchema),
  non_sale_expenses: z.array(nonSaleExpenseRecordSchema),
  catalog: catalogDataSchema,
});

export const createLotResponseSchema = z.object({
  lot_id: z.number().int(),
  dashboard: dashboardResponseSchema,
});

export const deleteLotResponseSchema = z.object({
  deleted_lot_id: z.number().int(),
  dashboard: dashboardResponseSchema,
});

export const createSaleResponseSchema = z.object({
  sale_id: z.number().int(),
  dashboard: dashboardResponseSchema,
});

export const deleteSaleResponseSchema = z.object({
  deleted_sale_id: z.number().int(),
  dashboard: dashboardResponseSchema,
});

export const createExpenseResponseSchema = z.object({
  expense_id: z.number().int(),
  dashboard: dashboardResponseSchema,
});

export const deleteExpenseResponseSchema = z.object({
  deleted_expense_id: z.number().int(),
  dashboard: dashboardResponseSchema,
});

export const resetDemoResponseSchema = z.object({
  status: z.string(),
  dashboard: dashboardResponseSchema,
});

export const apiErrorPayloadSchema = z.object({
  detail: z
    .union([
      z.string(),
      z.object({ message: z.string() }),
      z.array(
        z.object({
          msg: z.string(),
          loc: z.array(z.union([z.string(), z.number()])).optional(),
        }),
      ),
    ])
    .optional(),
});
