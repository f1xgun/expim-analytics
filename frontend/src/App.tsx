import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  PackagePlus,
  RotateCcw,
  ShoppingCart,
} from "lucide-react";

import { CalculationDrawer } from "./components/CalculationDrawer";
import { FilterBar } from "./components/FilterBar";
import { FinancialBreakdown } from "./components/FinancialBreakdown";
import { KpiStrip } from "./components/KpiStrip";
import { ConfirmDialog } from "./components/modals/ConfirmDialog";
import { OperationModals } from "./components/OperationModals";
import { OperationsSection } from "./components/OperationsSection";
import { ProductPerformanceTable } from "./components/ProductPerformanceTable";
import { useDashboardController } from "./hooks/useDashboardController";

export default function App() {
  const controller = useDashboardController();
  const { dashboard, filters, loading, loadError, toast } = controller;

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white shadow-xs">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">EXPIM Analytics</h1>
              <p className="text-xs text-slate-500">Финансы и остатки · Ozon и Wildberries</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                controller.setActiveModal("lot");
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-800 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
            >
              <PackagePlus className="h-4 w-4 text-slate-600" />
              Закупка
            </button>
            <button
              type="button"
              onClick={() => {
                controller.setActiveModal("sale");
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-blue-800"
            >
              <ShoppingCart className="h-4 w-4" />
              Продажа
            </button>
            <button
              type="button"
              disabled={controller.busyActionId === "reset"}
              onClick={controller.requestResetData}
              aria-label="Сбросить данные"
              title="Вернуть исходный набор операций (01.12–07.12)"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-transparent px-3 text-sm font-medium text-slate-500 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-800 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="hidden sm:inline">Сбросить</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 pb-10 sm:px-6">
        {toast && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-xs ${
              toast.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.tone === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={controller.dismissToast}
              className="rounded-md px-2 py-1 text-xs font-medium opacity-75 transition hover:bg-black/5 hover:opacity-100"
            >
              Скрыть
            </button>
          </div>
        )}

        <FilterBar
          dashboard={dashboard}
          filters={filters}
          onUpdateFilters={controller.applyFilterUpdate}
        />

        {loadError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {loadError}
          </div>
        )}

        {loading && !dashboard && (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="surface-card h-28 animate-pulse rounded-xl p-4" />
            ))}
          </div>
        )}

        {dashboard && (
          <div className={`space-y-5 transition-opacity ${loading ? "opacity-70" : "opacity-100"}`}>
            <KpiStrip summary={dashboard.summary} dateTo={dashboard.period.date_to} />

            <FinancialBreakdown
              summary={dashboard.summary}
              expenseBreakdown={dashboard.expense_breakdown}
              byMarketplace={dashboard.by_marketplace}
              activeMarketplace={filters.marketplace}
              onSelectMarketplace={(marketplace) => {
                controller.applyFilterUpdate({ marketplace });
              }}
            />

            <ProductPerformanceTable
              products={dashboard.by_product}
              unallocatedAccountExpensesKopecks={dashboard.unallocated_account_expenses_kopecks}
              dateTo={dashboard.period.date_to}
              activeProductId={filters.productId}
              onSelectProduct={(productId) => {
                controller.applyFilterUpdate({ productId });
              }}
            />

            <OperationsSection
              activeTab={controller.activeTab}
              onChangeTab={controller.setActiveTab}
              summary={dashboard.summary}
              sales={dashboard.sales}
              inventoryLots={dashboard.inventory_lots}
              nonSaleExpenses={dashboard.non_sale_expenses}
              dateTo={dashboard.period.date_to}
              onInspectSale={(sale) => {
                controller.inspectSale(sale.sale_id);
              }}
              onInspectLot={(lot) => {
                controller.inspectLot(lot.lot_id);
              }}
              onDeleteSale={controller.requestDeleteSale}
              onDeleteLot={controller.requestDeleteLot}
              onDeleteExpense={controller.requestDeleteExpense}
              onOpenNewExpense={() => {
                controller.setActiveModal("expense");
              }}
              busyActionId={controller.busyActionId}
            />
          </div>
        )}
      </main>

      <CalculationDrawer target={controller.drawerTarget} onClose={controller.closeDrawer} />

      <ConfirmDialog
        dialog={controller.pendingConfirm}
        busy={controller.confirmBusy}
        onCancel={controller.cancelPendingConfirm}
        onConfirm={() => {
          void controller.confirmPendingAction();
        }}
      />

      {dashboard && (
        <OperationModals
          activeModal={controller.activeModal}
          catalog={dashboard.catalog}
          productsPerformance={dashboard.by_product}
          inventoryAsOfDate={dashboard.period.date_to}
          defaultDate={dashboard.period.data_max_date}
          onClose={() => {
            controller.setActiveModal(null);
          }}
          onSubmitLot={controller.handleCreateLot}
          onSubmitSale={controller.handleCreateSale}
          onSubmitExpense={controller.handleCreateExpense}
        />
      )}
    </div>
  );
}
