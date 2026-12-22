import { AlertTriangle } from "lucide-react";

import {
  calculateRatioPercent,
  formatCurrencyFromKopecks,
  formatDateRussian,
  formatNumber,
  formatPercent,
  formatRussianPlural,
  formatSignedRatio,
} from "../formatters";
import type { DashboardSummary } from "../types";

interface KpiStripProps {
  summary: DashboardSummary;
  dateTo: string;
}

export function KpiStrip({ summary, dateTo }: KpiStripProps) {
  const isNegativeProfit = summary.profit_kopecks !== null && summary.profit_kopecks < 0;
  const cogsSharePercent =
    summary.cogs_kopecks !== null && summary.revenue_kopecks > 0
      ? calculateRatioPercent(summary.cogs_kopecks, summary.revenue_kopecks)
      : null;
  const expenseSharePercent =
    summary.revenue_kopecks > 0
      ? calculateRatioPercent(summary.total_expense_kopecks, summary.revenue_kopecks)
      : null;

  return (
    <section
      aria-label="Ключевые показатели"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-5"
    >
      {/* 1. Hero Metric: Net Profit & Margin (dominant visual weight) */}
      <div
        className={`surface-card relative overflow-hidden rounded-xl p-4 ${
          isNegativeProfit
            ? "border-red-200/90 bg-gradient-to-br from-white via-white to-red-50/45"
            : "border-emerald-200/80 bg-gradient-to-br from-white via-white to-emerald-50/40"
        }`}
      >
        <div
          className={`absolute inset-y-0 left-0 w-1.5 ${
            isNegativeProfit ? "bg-red-600" : "bg-emerald-600"
          }`}
        />
        <div className="flex items-center justify-between gap-2 pl-2">
          <span className="whitespace-nowrap text-xs font-semibold text-slate-600">Прибыль</span>
          {summary.margin_percent !== null && (
            <span
              className={`numeric shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                isNegativeProfit
                  ? "bg-red-100/80 text-red-800"
                  : "bg-emerald-100/80 text-emerald-800"
              }`}
            >
              Маржа {formatPercent(summary.margin_percent)}
            </span>
          )}
        </div>
        <div
          className={`numeric mt-2 pl-2 text-[26px] font-bold leading-tight tracking-tight ${
            isNegativeProfit ? "text-red-700" : "text-slate-900"
          }`}
        >
          {formatCurrencyFromKopecks(summary.profit_kopecks)}
        </div>
        <p className="mt-1.5 pl-2 text-xs text-slate-500">Выручка минус себестоимость и расходы</p>
      </div>

      {/* 2. Revenue */}
      <div className="surface-card rounded-xl p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="whitespace-nowrap text-xs font-medium text-slate-500">Выручка</span>
          <span className="numeric whitespace-nowrap text-xs font-medium text-slate-400">
            {formatNumber(summary.units_sold)} шт.
          </span>
        </div>
        <div className="numeric mt-2 text-2xl font-bold tracking-tight text-slate-900">
          {formatCurrencyFromKopecks(summary.revenue_kopecks)}
        </div>
        <p className="numeric mt-1.5 text-xs text-slate-500">
          {formatRussianPlural(summary.sales_count, ["продажа", "продажи", "продаж"])} за период
        </p>
      </div>

      {/* 3. Cost of Goods Sold */}
      <div className="surface-card rounded-xl p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="whitespace-nowrap text-xs font-medium text-slate-500">
            Себестоимость
          </span>
          {cogsSharePercent !== null && (
            <span className="numeric whitespace-nowrap text-xs font-medium text-slate-400">
              {formatSignedRatio(cogsSharePercent)}
            </span>
          )}
        </div>
        <div className="numeric mt-2 text-2xl font-bold tracking-tight text-slate-900">
          {formatCurrencyFromKopecks(summary.cogs_kopecks)}
        </div>
        <p className="mt-1.5 text-xs text-slate-500">Списано по партиям закупки (FIFO)</p>
      </div>

      {/* 4. Marketplace Expenses */}
      <div className="surface-card rounded-xl p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="whitespace-nowrap text-xs font-medium text-slate-500">
            Расходы площадок
          </span>
          {expenseSharePercent !== null && (
            <span className="numeric whitespace-nowrap text-xs font-medium text-slate-400">
              {formatSignedRatio(expenseSharePercent)}
            </span>
          )}
        </div>
        <div className="numeric mt-2 text-2xl font-bold tracking-tight text-slate-900">
          {formatCurrencyFromKopecks(summary.total_expense_kopecks)}
        </div>
        <p className="mt-1.5 text-xs text-slate-500">Комиссия, реклама и логистика</p>
      </div>

      {/* 5. Inventory Valuation */}
      <div className="surface-card rounded-xl p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="whitespace-nowrap text-xs font-medium text-slate-500">
            Остатки на складе
          </span>
          <div className="flex items-center gap-1.5">
            {!summary.inventory_balance_ok && (
              <AlertTriangle className="h-4 w-4 text-amber-600" aria-label="Расхождение остатков" />
            )}
            <span className="numeric whitespace-nowrap text-xs font-medium text-slate-400">
              {formatNumber(summary.inventory_quantity)} шт.
            </span>
          </div>
        </div>
        <div className="numeric mt-2 text-2xl font-bold tracking-tight text-slate-900">
          {formatCurrencyFromKopecks(summary.inventory_value_kopecks)}
        </div>
        <p className="numeric mt-1.5 text-xs text-slate-500">
          {summary.inventory_shared_across_marketplaces
            ? `Общий склад на ${formatDateRussian(dateTo)}`
            : `Оценка на ${formatDateRussian(dateTo)}`}
        </p>
      </div>
    </section>
  );
}
