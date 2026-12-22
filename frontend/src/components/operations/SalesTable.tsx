import { ChevronRight, FileSearch, Trash2 } from "lucide-react";

import {
  formatCurrencyFromKopecks,
  formatDateRussian,
  formatNumber,
  formatPercent,
  formatRussianPlural,
} from "../../formatters";
import type { SaleRecord } from "../../types";
import { MarketplaceBadge } from "../MarketplaceBadge";

interface SalesTableProps {
  sales: SaleRecord[];
  busyActionId: string | null;
  onInspectSale: (sale: SaleRecord) => void;
  onDeleteSale: (sale: SaleRecord) => void;
}

export function SalesTable({ sales, busyActionId, onInspectSale, onDeleteSale }: SalesTableProps) {
  if (sales.length === 0) {
    return (
      <div className="px-5 py-10 text-center text-sm text-slate-500">
        За выбранный период и фильтр продаж нет.
      </div>
    );
  }

  return (
    <>
      {/* Mobile Cards (< 768px) */}
      <div className="divide-y divide-slate-100 md:hidden">
        {sales.map((sale) => {
          const isLoss = sale.profit_kopecks !== null && sale.profit_kopecks < 0;
          const isBusy = busyActionId === `sale-${String(sale.sale_id)}`;
          return (
            <div key={sale.sale_id} className="px-4 py-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="numeric text-xs font-medium text-slate-500">
                      {formatDateRussian(sale.sold_on)}
                    </span>
                    <MarketplaceBadge marketplace={sale.marketplace} />
                  </div>
                  <div className="mt-1 font-semibold text-slate-900">{sale.product_name}</div>
                  <div className="numeric text-xs text-slate-500">
                    {formatNumber(sale.quantity)} шт. ×{" "}
                    {formatCurrencyFromKopecks(sale.unit_price_kopecks)}
                  </div>
                </div>
                <div className="numeric text-right">
                  <div
                    className={`text-sm font-bold ${isLoss ? "text-red-700" : "text-emerald-700"}`}
                  >
                    {formatCurrencyFromKopecks(sale.profit_kopecks)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Маржа {formatPercent(sale.margin_percent)}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500">Выручка</div>
                  <div className="numeric font-medium text-slate-900">
                    {formatCurrencyFromKopecks(sale.revenue_kopecks)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Себест.</div>
                  <div className="numeric font-medium text-slate-700">
                    {formatCurrencyFromKopecks(sale.cogs_kopecks)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-500">Расходы</div>
                  <div className="numeric font-medium text-slate-700">
                    {formatCurrencyFromKopecks(sale.expense_kopecks)}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onInspectSale(sale);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <FileSearch className="h-3.5 w-3.5" />
                  Расшифровка расчёта
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    onDeleteSale(sale);
                  }}
                  aria-label={`Удалить продажу #${String(sale.sale_id)}`}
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
              <th className="px-3 py-3">Товар</th>
              <th className="px-3 py-3 text-right">Кол-во × цена</th>
              <th className="px-3 py-3 text-right">Выручка</th>
              <th className="px-3 py-3 text-right">Себестоимость</th>
              <th className="px-3 py-3 text-right">Расходы</th>
              <th className="px-3 py-3 text-right">Прибыль</th>
              <th className="px-3 py-3 text-right">Маржа</th>
              <th className="px-5 py-3 text-right">Расчёт</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sales.map((sale) => {
              const isLoss = sale.profit_kopecks !== null && sale.profit_kopecks < 0;
              const isBusy = busyActionId === `sale-${String(sale.sale_id)}`;
              return (
                <tr
                  key={sale.sale_id}
                  onClick={() => {
                    onInspectSale(sale);
                  }}
                  className="group cursor-pointer transition hover:bg-slate-50/90"
                >
                  <td className="numeric whitespace-nowrap px-5 py-3.5 font-medium text-slate-900">
                    {formatDateRussian(sale.sold_on)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <MarketplaceBadge marketplace={sale.marketplace} />
                  </td>
                  <td className="px-3 py-3.5 font-medium text-slate-900">{sale.product_name}</td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-600">
                    {formatNumber(sale.quantity)} ×{" "}
                    {formatCurrencyFromKopecks(sale.unit_price_kopecks)}
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right font-medium text-slate-900">
                    {formatCurrencyFromKopecks(sale.revenue_kopecks)}
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-700">
                    <div>{formatCurrencyFromKopecks(sale.cogs_kopecks)}</div>
                    <div className="text-[11px] text-slate-400">
                      {formatRussianPlural(sale.allocations.length, ["партия", "партии", "партий"])}
                    </div>
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-700">
                    {formatCurrencyFromKopecks(sale.expense_kopecks)}
                  </td>
                  <td
                    className={`numeric whitespace-nowrap px-3 py-3.5 text-right font-semibold ${
                      isLoss ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    {formatCurrencyFromKopecks(sale.profit_kopecks)}
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-700">
                    {formatPercent(sale.margin_percent)}
                  </td>
                  <td
                    className="whitespace-nowrap px-5 py-3.5 text-right"
                    onClick={(event) => {
                      event.stopPropagation();
                    }}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onInspectSale(sale);
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition group-hover:border-blue-300 group-hover:text-blue-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <FileSearch className="h-3.5 w-3.5" />
                        Расшифровка
                        <ChevronRight className="h-3 w-3 opacity-60" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          onDeleteSale(sale);
                        }}
                        aria-label={`Удалить продажу #${String(sale.sale_id)}`}
                        title="Удалить продажу и пересчитать остатки"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
