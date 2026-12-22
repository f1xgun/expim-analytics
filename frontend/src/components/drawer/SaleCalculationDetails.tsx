import {
  formatCurrencyFromKopecks,
  formatDateRussian,
  formatExpenseKind,
  formatNumber,
  formatPercent,
} from "../../formatters";
import type { SaleRecord } from "../../types";

interface SaleCalculationDetailsProps {
  sale: SaleRecord;
}

export function SaleCalculationDetails({ sale }: SaleCalculationDetailsProps) {
  const hasProfit = sale.is_fifo_complete && sale.profit_kopecks !== null;
  const isLoss = hasProfit && (sale.profit_kopecks ?? 0) < 0;

  return (
    <>
      <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-4">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          1. Выручка
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="numeric text-slate-600">
            {formatNumber(sale.quantity)} шт. × {formatCurrencyFromKopecks(sale.unit_price_kopecks)}
          </span>
          <span className="numeric text-base font-bold text-slate-900">
            {formatCurrencyFromKopecks(sale.revenue_kopecks)}
          </span>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200/80 bg-white p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            2. Списание себестоимости по FIFO
          </span>
          <span className="numeric text-sm font-bold text-slate-900">
            {sale.is_fifo_complete && sale.cogs_kopecks !== null
              ? `−${formatCurrencyFromKopecks(sale.cogs_kopecks)}`
              : "Неполный FIFO"}
          </span>
        </div>
        {!sale.is_fifo_complete && (
          <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Распределено по партиям {formatNumber(sale.allocated_quantity)} из{" "}
            {formatNumber(sale.quantity)} шт. Себестоимость и прибыль скрыты до восстановления
            остатков.
          </div>
        )}
        <div className="mt-3 space-y-2.5">
          {sale.allocations.map((allocation) => (
            <div
              key={`${String(allocation.sale_id)}-${String(allocation.lot_id)}`}
              className="flex items-start justify-between gap-3 rounded-md bg-slate-50 px-3 py-2.5 text-xs"
            >
              <div>
                <div className="font-medium text-slate-900">
                  Партия #{allocation.lot_id} от {formatDateRussian(allocation.received_on)}
                </div>
                {allocation.lot_note && (
                  <div className="mt-0.5 text-slate-500">{allocation.lot_note}</div>
                )}
              </div>
              <div className="numeric text-right">
                <div className="font-semibold text-slate-900">
                  {formatCurrencyFromKopecks(allocation.line_cost_kopecks)}
                </div>
                <div className="text-slate-500">
                  {formatNumber(allocation.quantity)} шт. ×{" "}
                  {formatCurrencyFromKopecks(allocation.unit_cost_kopecks)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200/80 bg-white p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            3. Расходы площадки по продаже
          </span>
          <span className="numeric text-sm font-bold text-slate-900">
            −{formatCurrencyFromKopecks(sale.expense_kopecks)}
          </span>
        </div>
        {sale.expenses.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Прямых расходов по продаже нет.</p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {sale.expenses.map((expense) => (
              <div key={expense.id} className="flex items-center justify-between py-2 text-xs">
                <span className="text-slate-700">{formatExpenseKind(expense.kind)}</span>
                <span className="numeric font-medium text-slate-900">
                  {formatCurrencyFromKopecks(expense.amount_kopecks)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {!hasProfit ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
          <div className="font-semibold uppercase tracking-wide">
            4. Итоговый финансовый результат
          </div>
          <p className="mt-2">
            Недостаточно данных FIFO для расчёта прибыли и маржи по этой продаже.
          </p>
        </div>
      ) : (
        <div
          className={`rounded-lg border p-4 ${
            isLoss ? "border-red-200 bg-red-50/60" : "border-emerald-200 bg-emerald-50/60"
          }`}
        >
          <div
            className={`text-xs font-semibold uppercase tracking-wide ${
              isLoss ? "text-red-800" : "text-emerald-800"
            }`}
          >
            4. Итоговый финансовый результат
          </div>
          <div
            className={`numeric mt-2 text-xs ${isLoss ? "text-red-900/80" : "text-emerald-900/80"}`}
          >
            {formatCurrencyFromKopecks(sale.revenue_kopecks)} −{" "}
            {formatCurrencyFromKopecks(sale.cogs_kopecks)} −{" "}
            {formatCurrencyFromKopecks(sale.expense_kopecks)}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className={`text-sm font-medium ${isLoss ? "text-red-900" : "text-emerald-900"}`}>
              Прибыль по продаже
            </span>
            <div className="numeric text-right">
              <span className={`text-lg font-bold ${isLoss ? "text-red-800" : "text-emerald-800"}`}>
                {formatCurrencyFromKopecks(sale.profit_kopecks)}
              </span>
              <span
                className={`ml-2 text-xs font-semibold ${
                  isLoss ? "text-red-700" : "text-emerald-700"
                }`}
              >
                (маржа {formatPercent(sale.margin_percent)})
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
