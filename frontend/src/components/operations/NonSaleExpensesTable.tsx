import { Plus, Trash2 } from "lucide-react";

import { formatCurrencyFromKopecks, formatDateRussian, formatExpenseKind } from "../../formatters";
import type { NonSaleExpenseRecord } from "../../types";
import { MarketplaceBadge } from "../MarketplaceBadge";

interface NonSaleExpensesTableProps {
  nonSaleExpenses: NonSaleExpenseRecord[];
  busyActionId: string | null;
  onDeleteExpense: (expense: NonSaleExpenseRecord) => void;
  onOpenNewExpense: () => void;
}

export function NonSaleExpensesTable({
  nonSaleExpenses,
  busyActionId,
  onDeleteExpense,
  onOpenNewExpense,
}: NonSaleExpensesTableProps) {
  if (nonSaleExpenses.length === 0) {
    return (
      <div className="px-5 py-10 text-center text-sm text-slate-500">
        <p>Прочих расходов (хранение, штрафы, реклама без заказа) за выбранный период нет.</p>
        <button
          type="button"
          onClick={onOpenNewExpense}
          className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Добавить расход товара или кабинета
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Cards (< 768px) */}
      <div className="divide-y divide-slate-100 md:hidden">
        {nonSaleExpenses.map((expense) => {
          const isBusy = busyActionId === `expense-${String(expense.id)}`;
          return (
            <div key={expense.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="numeric text-xs text-slate-500">
                    {formatDateRussian(expense.incurred_on)}
                  </span>
                  <MarketplaceBadge marketplace={expense.marketplace} />
                </div>
                <div className="mt-1 font-medium text-slate-900">
                  {formatExpenseKind(expense.kind)}
                </div>
                <div className="text-xs text-slate-500">
                  {expense.product_name
                    ? `Товар: ${expense.product_name}`
                    : "Общий расход кабинета"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`numeric text-sm font-semibold ${
                    expense.amount_kopecks < 0 ? "text-emerald-700" : "text-slate-900"
                  }`}
                >
                  {formatCurrencyFromKopecks(expense.amount_kopecks)}
                </span>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    onDeleteExpense(expense);
                  }}
                  aria-label={`Удалить расход #${String(expense.id)}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table (>= 768px) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
          <thead>
            <tr className="bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="px-5 py-3">Дата</th>
              <th className="px-3 py-3">Площадка</th>
              <th className="px-3 py-3">К чему относится</th>
              <th className="px-3 py-3">Статья</th>
              <th className="px-3 py-3 text-right">Сумма</th>
              <th className="px-5 py-3 text-right">Удалить</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {nonSaleExpenses.map((expense) => {
              const isBusy = busyActionId === `expense-${String(expense.id)}`;
              return (
                <tr key={expense.id} className="hover:bg-slate-50/70">
                  <td className="numeric whitespace-nowrap px-5 py-3.5 font-medium text-slate-900">
                    {formatDateRussian(expense.incurred_on)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <MarketplaceBadge marketplace={expense.marketplace} />
                  </td>
                  <td className="px-3 py-3.5 text-slate-700">
                    {expense.product_name ? (
                      <span>
                        Товар: <strong className="font-medium">{expense.product_name}</strong>
                      </span>
                    ) : (
                      <span className="text-slate-500">Общий расход кабинета</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5 text-slate-700">{formatExpenseKind(expense.kind)}</td>
                  <td
                    className={`numeric whitespace-nowrap px-3 py-3.5 text-right font-semibold ${
                      expense.amount_kopecks < 0 ? "text-emerald-700" : "text-slate-900"
                    }`}
                  >
                    {formatCurrencyFromKopecks(expense.amount_kopecks)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        onDeleteExpense(expense);
                      }}
                      aria-label={`Удалить расход #${String(expense.id)}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
