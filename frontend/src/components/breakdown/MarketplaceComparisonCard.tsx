import { ChevronRight } from "lucide-react";

import {
  formatCurrencyFromKopecks,
  formatNumber,
  formatPercent,
  formatRussianPlural,
} from "../../formatters";
import type { MarketplaceCode, MarketplacePerformance } from "../../types";
import { MarketplaceBadge } from "../MarketplaceBadge";

interface MarketplaceComparisonCardProps {
  byMarketplace: MarketplacePerformance[];
  activeMarketplace: MarketplaceCode | null;
  onSelectMarketplace: (marketplace: MarketplaceCode | null) => void;
}

export function MarketplaceComparisonCard({
  byMarketplace,
  activeMarketplace,
  onSelectMarketplace,
}: MarketplaceComparisonCardProps) {
  return (
    <div className="surface-card rounded-xl p-5 lg:col-span-5">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Ozon и Wildberries</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Нажмите на площадку, чтобы отфильтровать отчёт
          </p>
        </div>
        {activeMarketplace && (
          <button
            type="button"
            onClick={() => {
              onSelectMarketplace(null);
            }}
            className="text-xs font-medium text-blue-700 hover:text-blue-800"
          >
            Показать обе
          </button>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {byMarketplace.map((item) => {
          const isSelected = activeMarketplace === item.marketplace;
          const shareWidth = item.revenue_share_percent
            ? Math.max(0, Math.min(100, Number(item.revenue_share_percent)))
            : 0;
          const isLoss = item.profit_kopecks !== null && item.profit_kopecks < 0;

          return (
            <button
              key={item.marketplace}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                onSelectMarketplace(isSelected ? null : item.marketplace);
              }}
              className={`group block w-full rounded-xl border p-3.5 text-left transition ${
                isSelected
                  ? "border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/30"
                  : "border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-white hover:shadow-xs"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <MarketplaceBadge marketplace={item.marketplace} />
                  <span className="numeric whitespace-nowrap text-xs text-slate-500">
                    {formatRussianPlural(item.sales_count, ["продажа", "продажи", "продаж"])},{" "}
                    {formatNumber(item.units_sold)} шт.
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1 text-xs font-medium text-slate-500">
                  <span className="numeric whitespace-nowrap">
                    {formatPercent(item.revenue_share_percent)}
                  </span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 transition ${
                      isSelected
                        ? "text-blue-600"
                        : "text-slate-300 group-hover:translate-x-0.5 group-hover:text-slate-500"
                    }`}
                  />
                </div>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                <div
                  style={{ width: `${String(shareWidth)}%` }}
                  className={`h-full rounded-full ${
                    item.marketplace === "ozon" ? "bg-[#005BFF]" : "bg-[#A21CAF]"
                  }`}
                />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-slate-500">Выручка</div>
                  <div className="numeric mt-0.5 font-semibold text-slate-900">
                    {formatCurrencyFromKopecks(item.revenue_kopecks)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Себестоимость</div>
                  <div className="numeric mt-0.5 font-medium text-slate-700">
                    {formatCurrencyFromKopecks(item.cogs_kopecks)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Расходы</div>
                  <div className="numeric mt-0.5 font-medium text-slate-700">
                    {formatCurrencyFromKopecks(item.total_expense_kopecks)}
                  </div>
                </div>
                <div className="sm:text-right">
                  <div className="text-slate-500">Прибыль</div>
                  <div
                    className={`numeric mt-0.5 font-semibold ${
                      isLoss ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    {formatCurrencyFromKopecks(item.profit_kopecks)}
                  </div>
                  <div className="numeric text-[11px] text-slate-500">
                    Маржа {formatPercent(item.margin_percent)}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
