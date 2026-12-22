import type { z } from "zod";

import type {
  catalogAccountSchema,
  catalogDataSchema,
  catalogProductSchema,
  createExpenseResponseSchema,
  createLotResponseSchema,
  createSaleResponseSchema,
  dashboardResponseSchema,
  dashboardSummarySchema,
  deleteExpenseResponseSchema,
  deleteLotResponseSchema,
  deleteSaleResponseSchema,
  expenseBreakdownSchema,
  expenseKindSchema,
  inventoryLotRecordSchema,
  lotAllocationDetailSchema,
  marketplacePerformanceSchema,
  marketplaceSchema,
  nonSaleExpenseRecordSchema,
  periodInfoSchema,
  productMappingSchema,
  productPerformanceSchema,
  resetDemoResponseSchema,
  saleAllocationDetailSchema,
  saleExpenseDetailSchema,
  saleRecordSchema,
} from "./schemas/apiSchemas";

export type MarketplaceCode = z.infer<typeof marketplaceSchema>;
export type ExpenseKind = z.infer<typeof expenseKindSchema>;
export type ProductMapping = z.infer<typeof productMappingSchema>;
export type CatalogProduct = z.infer<typeof catalogProductSchema>;
export type CatalogAccount = z.infer<typeof catalogAccountSchema>;
export type CatalogData = z.infer<typeof catalogDataSchema>;
export type PeriodInfo = z.infer<typeof periodInfoSchema>;
export type SaleAllocationDetail = z.infer<typeof saleAllocationDetailSchema>;
export type SaleExpenseDetail = z.infer<typeof saleExpenseDetailSchema>;
export type SaleRecord = z.infer<typeof saleRecordSchema>;
export type LotAllocationDetail = z.infer<typeof lotAllocationDetailSchema>;
export type InventoryLotRecord = z.infer<typeof inventoryLotRecordSchema>;
export type NonSaleExpenseRecord = z.infer<typeof nonSaleExpenseRecordSchema>;
export type ExpenseBreakdown = z.infer<typeof expenseBreakdownSchema>;
export type ProductPerformance = z.infer<typeof productPerformanceSchema>;
export type MarketplacePerformance = z.infer<typeof marketplacePerformanceSchema>;
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;
export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;

export type CreateLotResponse = z.infer<typeof createLotResponseSchema>;
export type DeleteLotResponse = z.infer<typeof deleteLotResponseSchema>;
export type CreateSaleResponse = z.infer<typeof createSaleResponseSchema>;
export type DeleteSaleResponse = z.infer<typeof deleteSaleResponseSchema>;
export type CreateExpenseResponse = z.infer<typeof createExpenseResponseSchema>;
export type DeleteExpenseResponse = z.infer<typeof deleteExpenseResponseSchema>;
export type ResetDemoResponse = z.infer<typeof resetDemoResponseSchema>;

export type {
  CreateExpensePayload,
  CreateLotPayload,
  CreateSalePayload,
} from "./schemas/formSchemas";

export interface DashboardFilters {
  dateFrom: string;
  dateTo: string;
  productId: number | null;
  marketplace: MarketplaceCode | null;
}

export type ActiveModal = "lot" | "sale" | "expense" | null;
export type OperationsTab = "sales" | "lots" | "expenses";
export type DrawerTarget =
  | { kind: "sale"; sale: SaleRecord }
  | { kind: "lot"; lot: InventoryLotRecord }
  | null;
