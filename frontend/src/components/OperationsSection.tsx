import { CheckCircle2, Plus } from "lucide-react";

import { formatCurrencyFromKopecks, formatDateRussian } from "../formatters";
import type {
  DashboardSummary,
  InventoryLotRecord,
  NonSaleExpenseRecord,
  OperationsTab,
  SaleRecord,
} from "../types";
import { InventoryLotsTable } from "./operations/InventoryLotsTable";
import { NonSaleExpensesTable } from "./operations/NonSaleExpensesTable";
import { SalesTable } from "./operations/SalesTable";

interface OperationsSectionProps {
  activeTab: OperationsTab;
  onChangeTab: (tab: OperationsTab) => void;
  summary: DashboardSummary;
  sales: SaleRecord[];
  inventoryLots: InventoryLotRecord[];
  nonSaleExpenses: NonSaleExpenseRecord[];
  dateTo: string;
  onInspectSale: (sale: SaleRecord) => void;
  onInspectLot: (lot: InventoryLotRecord) => void;
  onDeleteSale: (sale: SaleRecord) => void;
  onDeleteLot: (lot: InventoryLotRecord) => void;
  onDeleteExpense: (expense: NonSaleExpenseRecord) => void;
  onOpenNewExpense: () => void;
  busyActionId: string | null;
}

export function OperationsSection({
  activeTab,
  onChangeTab,
  summary,
  sales,
  inventoryLots,
  nonSaleExpenses,
  dateTo,
  onInspectSale,
  onInspectLot,
  onDeleteSale,
  onDeleteLot,
  onDeleteExpense,
  onOpenNewExpense,
  busyActionId,
}: OperationsSectionProps) {
  const tabs: { id: OperationsTab; label: string; count: number }[] = [
    { id: "sales", label: "Продажи", count: sales.length },
    { id: "lots", label: "Закупки и склад", count: inventoryLots.length },
    { id: "expenses", label: "Прочие расходы", count: nonSaleExpenses.length },
  ];

  return (
    <section className="surface-card rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  onChangeTab(tab.id);
                }}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                  isSelected
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {tab.label}
                <span
                  className={`numeric ml-1.5 rounded-full px-1.5 py-0.5 text-xs ${
                    isSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          {activeTab === "sales" && (
            <span>Нажмите на любую продажу, чтобы открыть расчёт прибыли</span>
          )}
          {activeTab === "lots" && (
            <span>Остатки партий на {formatDateRussian(dateTo)} (списание по FIFO)</span>
          )}
          {activeTab === "expenses" && (
            <button
              type="button"
              onClick={onOpenNewExpense}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить расход
            </button>
          )}
        </div>
      </div>

      {activeTab === "sales" && (
        <SalesTable
          sales={sales}
          busyActionId={busyActionId}
          onInspectSale={onInspectSale}
          onDeleteSale={onDeleteSale}
        />
      )}

      {activeTab === "lots" && (
        <>
          <InventoryLotsTable
            inventoryLots={inventoryLots}
            dateTo={dateTo}
            busyActionId={busyActionId}
            onInspectLot={onInspectLot}
            onDeleteLot={onDeleteLot}
          />
          {summary.inventory_balance_ok && (
            <div className="numeric flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-2.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Баланс партий сходится
              </span>
              <span>
                Закуплено {formatCurrencyFromKopecks(summary.purchased_as_of_kopecks)} = списано{" "}
                {formatCurrencyFromKopecks(summary.consumed_as_of_kopecks)} + на складе{" "}
                {formatCurrencyFromKopecks(summary.inventory_value_kopecks)}
              </span>
            </div>
          )}
        </>
      )}

      {activeTab === "expenses" && (
        <NonSaleExpensesTable
          nonSaleExpenses={nonSaleExpenses}
          busyActionId={busyActionId}
          onDeleteExpense={onDeleteExpense}
          onOpenNewExpense={onOpenNewExpense}
        />
      )}
    </section>
  );
}
