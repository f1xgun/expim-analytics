import {
  calculateRatioPercent,
  formatCurrencyFromKopecks,
  formatPercent,
  formatSignedRatio,
} from "../../formatters";
import type { DashboardSummary, ExpenseBreakdown } from "../../types";

interface RevenueStructureCardProps {
  summary: DashboardSummary;
  expenseBreakdown: ExpenseBreakdown;
}

export function RevenueStructureCard({ summary, expenseBreakdown }: RevenueStructureCardProps) {
  const revenue = summary.revenue_kopecks;
  const cogs = summary.cogs_kopecks ?? 0;
  const expenses = summary.total_expense_kopecks;
  const profit = summary.profit_kopecks ?? 0;

  const cogsRatio =
    summary.cogs_kopecks !== null ? calculateRatioPercent(summary.cogs_kopecks, revenue) : null;
  const expenseRatio = calculateRatioPercent(expenses, revenue);
  const canRenderProportionalStack =
    revenue > 0 &&
    !summary.has_incomplete_fifo &&
    cogs >= 0 &&
    expenses >= 0 &&
    profit >= 0 &&
    cogs + expenses <= revenue;

  const stackCogsWidth = canRenderProportionalStack
    ? Math.max(0, Math.min(100, (cogs / revenue) * 100))
    : 0;
  const stackExpenseWidth = canRenderProportionalStack
    ? Math.max(0, Math.min(100 - stackCogsWidth, (expenses / revenue) * 100))
    : 0;
  const stackProfitWidth = canRenderProportionalStack
    ? Math.max(0, 100 - stackCogsWidth - stackExpenseWidth)
    : 0;

  const expenseCategories = [
    {
      key: "commission",
      label: "Комиссия площадок",
      amount: expenseBreakdown.commission_kopecks,
      color: "bg-amber-500",
    },
    {
      key: "advertising",
      label: "Реклама",
      amount: expenseBreakdown.advertising_kopecks,
      color: "bg-indigo-500",
    },
    {
      key: "logistics",
      label: "Логистика",
      amount: expenseBreakdown.logistics_kopecks,
      color: "bg-sky-500",
    },
    {
      key: "storage",
      label: "Хранение",
      amount: expenseBreakdown.storage_kopecks,
      color: "bg-slate-500",
    },
    {
      key: "penalty",
      label: "Штрафы",
      amount: expenseBreakdown.penalty_kopecks,
      color: "bg-rose-500",
    },
    {
      key: "other",
      label: "Прочее и компенсации",
      amount: expenseBreakdown.other_kopecks,
      color: "bg-teal-500",
    },
  ].filter(
    (category) =>
      category.amount !== 0 || ["commission", "advertising", "logistics"].includes(category.key),
  );

  const maxExpenseAmount = Math.max(
    1,
    ...expenseCategories.map((category) => Math.abs(category.amount)),
  );

  return (
    <div className="surface-card rounded-xl p-5 lg:col-span-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Структура выручки и расходов</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Доля себестоимости, комиссий и прибыли в каждом рубле выручки
          </p>
        </div>
      </div>

      {/* Single compact proportion bar + percentage-only legend (no ruble duplication with KPIs) */}
      <div className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-600" />
            Себестоимость
            <strong className="numeric font-semibold text-slate-900">
              {formatSignedRatio(cogsRatio)}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
            Расходы
            <strong className="numeric font-semibold text-slate-900">
              {formatSignedRatio(expenseRatio)}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
            Прибыль
            <strong
              className={`numeric font-semibold ${
                profit < 0 ? "text-red-700" : "text-emerald-700"
              }`}
            >
              {formatPercent(summary.margin_percent)}
            </strong>
          </span>
        </div>

        {canRenderProportionalStack ? (
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              style={{ width: `${String(stackCogsWidth)}%` }}
              className="bg-slate-600 transition-all duration-300"
              title={`Себестоимость: ${formatCurrencyFromKopecks(cogs)}`}
            />
            <div
              style={{ width: `${String(stackExpenseWidth)}%` }}
              className="bg-amber-500 transition-all duration-300"
              title={`Расходы: ${formatCurrencyFromKopecks(expenses)}`}
            />
            {stackProfitWidth > 0 && (
              <div
                style={{ width: `${String(stackProfitWidth)}%` }}
                className="bg-emerald-600 transition-all duration-300"
                title={`Прибыль: ${formatCurrencyFromKopecks(profit)}`}
              />
            )}
          </div>
        ) : (
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
            {revenue === 0
              ? "За выбранный период нет выручки для расчёта долей."
              : "Пропорциональная шкала скрыта из-за убытка, компенсации или неполного списания партий."}
          </div>
        )}
      </div>

      {/* Expense Breakdown Bars */}
      <div className="mt-5 border-t border-slate-100 pt-4">
        <div className="mb-3 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-700">Расходы по статьям</span>
          <span className="numeric whitespace-nowrap font-semibold text-slate-900">
            {formatCurrencyFromKopecks(expenseBreakdown.total_kopecks)}
          </span>
        </div>
        <div className="space-y-3">
          {expenseCategories.map((category) => {
            const barWidth = Math.min(
              100,
              Math.round((Math.abs(category.amount) / maxExpenseAmount) * 100),
            );
            const shareOfExpenses =
              expenseBreakdown.total_kopecks > 0
                ? calculateRatioPercent(category.amount, expenseBreakdown.total_kopecks)
                : null;
            return (
              <div
                key={category.key}
                className="flex flex-col gap-1.5 text-xs sm:grid sm:grid-cols-12 sm:items-center sm:gap-2"
              >
                <div className="flex items-center justify-between sm:contents">
                  <span className="text-slate-600 sm:col-span-4 sm:truncate">{category.label}</span>
                  <div
                    className={`numeric whitespace-nowrap text-right font-medium sm:order-3 sm:col-span-3 ${
                      category.amount < 0 ? "text-emerald-700" : "text-slate-900"
                    }`}
                  >
                    {formatCurrencyFromKopecks(category.amount)}
                    {shareOfExpenses !== null && (
                      <span className="ml-1 text-[11px] font-normal text-slate-400">
                        {formatSignedRatio(shareOfExpenses)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100 sm:order-2 sm:col-span-5">
                  <div
                    style={{ width: `${String(barWidth)}%` }}
                    className={`h-full rounded-full ${
                      category.amount < 0 ? "bg-emerald-500" : category.color
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
