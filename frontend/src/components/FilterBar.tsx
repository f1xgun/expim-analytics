import { AlertTriangle, ChevronDown } from "lucide-react";

import type { DashboardFilters, DashboardResponse } from "../types";
import { RussianDateInput } from "./RussianDateInput";

interface FilterBarProps {
  dashboard: DashboardResponse | null;
  filters: DashboardFilters;
  onUpdateFilters: (patch: Partial<DashboardFilters>) => void;
}

export function FilterBar({ dashboard, filters, onUpdateFilters }: FilterBarProps) {
  const isFullRangeActive =
    dashboard !== null &&
    filters.dateFrom === dashboard.period.data_min_date &&
    filters.dateTo === dashboard.period.data_max_date;
  const isSecondHalfActive = filters.dateFrom === "2026-12-06" && filters.dateTo === "2026-12-07";
  const isFirstHalfActive = filters.dateFrom === "2026-12-01" && filters.dateTo === "2026-12-05";

  const hasActiveSlice = filters.marketplace !== null || filters.productId !== null;

  return (
    <section aria-label="Фильтры отчёта" className="surface-card rounded-xl px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Period Presets + Date Pickers */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                if (dashboard) {
                  onUpdateFilters({
                    dateFrom: dashboard.period.data_min_date,
                    dateTo: dashboard.period.data_max_date,
                  });
                }
              }}
              className={`min-h-[34px] rounded-md px-3 font-medium transition ${
                isFullRangeActive
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Весь период
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateFilters({ dateFrom: "2026-12-06", dateTo: "2026-12-07" });
              }}
              className={`numeric min-h-[34px] rounded-md px-3 font-medium transition ${
                isSecondHalfActive
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              06.12–07.12
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateFilters({ dateFrom: "2026-12-01", dateTo: "2026-12-05" });
              }}
              className={`numeric min-h-[34px] rounded-md px-3 font-medium transition ${
                isFirstHalfActive
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              01.12–05.12
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">с</span>
              <RussianDateInput
                ariaLabel="Дата начала периода"
                compact
                value={filters.dateFrom}
                {...(filters.dateTo ? { max: filters.dateTo } : {})}
                onChange={(nextDate) => {
                  onUpdateFilters(
                    filters.dateTo && nextDate > filters.dateTo
                      ? { dateFrom: nextDate, dateTo: nextDate }
                      : { dateFrom: nextDate },
                  );
                }}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">по</span>
              <RussianDateInput
                ariaLabel="Дата окончания периода"
                compact
                value={filters.dateTo}
                {...(filters.dateFrom ? { min: filters.dateFrom } : {})}
                onChange={(nextDate) => {
                  onUpdateFilters(
                    filters.dateFrom && nextDate < filters.dateFrom
                      ? { dateFrom: nextDate, dateTo: nextDate }
                      : { dateTo: nextDate },
                  );
                }}
              />
            </div>
          </div>
        </div>

        {/* Marketplace & Product Slices */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg bg-slate-100 p-1 text-xs">
            {(
              [
                { value: null, label: "Все площадки" },
                { value: "ozon", label: "Ozon" },
                { value: "wb", label: "Wildberries" },
              ] as const
            ).map((option) => (
              <button
                key={option.label}
                type="button"
                onClick={() => {
                  onUpdateFilters({ marketplace: option.value });
                }}
                className={`min-h-[34px] rounded-md px-3 font-medium transition ${
                  filters.marketplace === option.value
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <select
              aria-label="Фильтр по товару"
              value={filters.productId === null ? "" : String(filters.productId)}
              onChange={(event) => {
                onUpdateFilters({
                  productId: event.target.value ? Number(event.target.value) : null,
                });
              }}
              className="min-h-[40px] appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-xs font-medium text-slate-800 transition hover:border-slate-300 focus:border-blue-600 focus:outline-none"
            >
              <option value="">Все товары</option>
              {dashboard?.catalog.products.map((product) => (
                <option key={product.id} value={String(product.id)}>
                  {product.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
          </div>

          {hasActiveSlice && (
            <button
              type="button"
              onClick={() => {
                onUpdateFilters({ marketplace: null, productId: null });
              }}
              className="min-h-[34px] rounded-md px-2.5 text-xs font-medium text-blue-700 transition hover:bg-blue-50"
            >
              Сбросить фильтр
            </button>
          )}
        </div>
      </div>

      {/* Show balance warning ONLY when an actual integrity issue is detected */}
      {dashboard && !dashboard.summary.inventory_balance_ok && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Обнаружено расхождение по остаткам партий. Проверьте вкладку «Закупки и склад».
          </span>
        </div>
      )}
    </section>
  );
}
