import { useState } from "react";
import { AlertTriangle, ChevronRight, Code2 } from "lucide-react";

import {
  formatCurrencyFromKopecks,
  formatDateRussian,
  formatIdentifierType,
  formatMarketplaceLabel,
  formatNumber,
  formatPercent,
} from "../formatters";
import type { ProductPerformance } from "../types";

interface ProductPerformanceTableProps {
  products: ProductPerformance[];
  unallocatedAccountExpensesKopecks: number;
  dateTo: string;
  activeProductId: number | null;
  onSelectProduct: (productId: number | null) => void;
}

export function ProductPerformanceTable({
  products,
  unallocatedAccountExpensesKopecks,
  dateTo,
  activeProductId,
  onSelectProduct,
}: ProductPerformanceTableProps) {
  const [showMarketplaceCodes, setShowMarketplaceCodes] = useState(false);

  return (
    <section className="surface-card rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Прибыль и остатки по товарам</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Нажмите на товар, чтобы отфильтровать отчёт · остатки на {formatDateRussian(dateTo)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeProductId !== null && (
            <button
              type="button"
              onClick={() => {
                onSelectProduct(null);
              }}
              className="min-h-[34px] rounded-lg px-2.5 text-xs font-medium text-blue-700 transition hover:bg-blue-50"
            >
              Все товары
            </button>
          )}
          <button
            type="button"
            aria-pressed={showMarketplaceCodes}
            onClick={() => {
              setShowMarketplaceCodes((visible) => !visible);
            }}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
              showMarketplaceCodes
                ? "border-blue-200 bg-blue-50 text-blue-800"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            {showMarketplaceCodes ? "Скрыть коды Ozon/WB" : "Коды Ozon/WB"}
          </button>
        </div>
      </div>

      {/* Mobile Cards (< 768px): zero horizontal scroll */}
      <div className="divide-y divide-slate-100 md:hidden">
        {products.map((product) => {
          const isSelected = activeProductId === product.product_id;
          const isLoss = product.profit_kopecks !== null && product.profit_kopecks < 0;
          return (
            <button
              key={product.product_id}
              type="button"
              onClick={() => {
                onSelectProduct(isSelected ? null : product.product_id);
              }}
              className={`block w-full px-4 py-3.5 text-left transition ${
                isSelected ? "bg-blue-50/45" : "hover:bg-slate-50"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-900">{product.name}</span>
                    {!product.inventory_balance_ok && (
                      <AlertTriangle
                        className="h-3.5 w-3.5 text-amber-600"
                        aria-label="Расхождение остатков по товару"
                      />
                    )}
                  </div>
                  <div className="numeric mt-0.5 text-xs text-slate-500">
                    Продано {formatNumber(product.units_sold)} шт. · остаток{" "}
                    {formatNumber(product.remaining_quantity)} шт.
                  </div>
                </div>
                <div className="numeric shrink-0 text-right">
                  <div
                    className={`text-sm font-bold ${isLoss ? "text-red-700" : "text-emerald-700"}`}
                  >
                    {formatCurrencyFromKopecks(product.profit_kopecks)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Маржа {formatPercent(product.margin_percent)}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500">Выручка</div>
                  <div className="numeric font-medium text-slate-900">
                    {formatCurrencyFromKopecks(product.revenue_kopecks)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Себест.</div>
                  <div className="numeric font-medium text-slate-700">
                    {formatCurrencyFromKopecks(product.cogs_kopecks)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-500">На складе</div>
                  <div className="numeric font-medium text-slate-900">
                    {formatCurrencyFromKopecks(product.remaining_value_kopecks)}
                  </div>
                </div>
              </div>

              {showMarketplaceCodes && product.mappings.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                    {product.sku}
                  </span>
                  {product.mappings
                    .filter(
                      (mapping) =>
                        mapping.identifier_type === "sku" || mapping.identifier_type === "nm_id",
                    )
                    .map((mapping) => (
                      <span
                        key={`${mapping.marketplace}-${mapping.identifier_type}-${mapping.external_id}`}
                        className="rounded bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-500 ring-1 ring-inset ring-slate-200/70"
                      >
                        {formatMarketplaceLabel(mapping.marketplace)}{" "}
                        {formatIdentifierType(mapping.identifier_type)}:{" "}
                        <span className="font-mono text-slate-700">{mapping.external_id}</span>
                      </span>
                    ))}
                </div>
              )}
            </button>
          );
        })}

        {unallocatedAccountExpensesKopecks !== 0 && (
          <div className="bg-amber-50/40 px-4 py-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-700">
                {unallocatedAccountExpensesKopecks < 0
                  ? "Компенсации кабинета (без товара)"
                  : "Общие расходы кабинета (без товара)"}
              </span>
              <span
                className={`numeric whitespace-nowrap font-semibold ${
                  unallocatedAccountExpensesKopecks < 0 ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {unallocatedAccountExpensesKopecks < 0
                  ? `+${formatCurrencyFromKopecks(-unallocatedAccountExpensesKopecks)}`
                  : formatCurrencyFromKopecks(-unallocatedAccountExpensesKopecks)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Desktop Table (>= 768px) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
          <thead>
            <tr className="bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="px-5 py-3">Товар</th>
              <th className="px-3 py-3 text-right">Продано</th>
              <th className="px-3 py-3 text-right">Выручка</th>
              <th className="px-3 py-3 text-right">Себестоимость</th>
              <th className="px-3 py-3 text-right">Расходы</th>
              <th className="px-3 py-3 text-right">Прибыль</th>
              <th className="px-3 py-3 text-right">Маржа</th>
              <th className="px-5 py-3 text-right">Остаток на {formatDateRussian(dateTo)}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((product) => {
              const isSelected = activeProductId === product.product_id;
              const isLoss = product.profit_kopecks !== null && product.profit_kopecks < 0;
              return (
                <tr
                  key={product.product_id}
                  onClick={() => {
                    onSelectProduct(isSelected ? null : product.product_id);
                  }}
                  className={`group cursor-pointer transition ${
                    isSelected ? "bg-blue-50/45" : "hover:bg-slate-50/90"
                  }`}
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectProduct(isSelected ? null : product.product_id);
                        }}
                        className="inline-flex items-center gap-1 text-left font-semibold text-slate-900 transition group-hover:text-blue-700"
                      >
                        <span>{product.name}</span>
                        <ChevronRight
                          className={`h-3.5 w-3.5 transition ${
                            isSelected
                              ? "text-blue-600"
                              : "text-slate-300 group-hover:translate-x-0.5 group-hover:text-blue-600"
                          }`}
                        />
                      </button>
                      {showMarketplaceCodes && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                          {product.sku}
                        </span>
                      )}
                      {!product.inventory_balance_ok && (
                        <AlertTriangle
                          className="h-3.5 w-3.5 text-amber-600"
                          aria-label="Расхождение остатков по товару"
                        />
                      )}
                    </div>
                    {showMarketplaceCodes && product.mappings.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {product.mappings
                          .filter(
                            (mapping) =>
                              mapping.identifier_type === "sku" ||
                              mapping.identifier_type === "nm_id",
                          )
                          .map((mapping) => (
                            <span
                              key={`${mapping.marketplace}-${mapping.identifier_type}-${mapping.external_id}`}
                              className="inline-flex items-center gap-1 rounded bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-500 ring-1 ring-inset ring-slate-200/70"
                            >
                              <span className="font-medium text-slate-600">
                                {formatMarketplaceLabel(mapping.marketplace)}
                              </span>
                              <span>{formatIdentifierType(mapping.identifier_type)}:</span>
                              <span className="font-mono text-slate-700">
                                {mapping.external_id}
                              </span>
                            </span>
                          ))}
                      </div>
                    )}
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-700">
                    {formatNumber(product.units_sold)} шт.
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right font-medium text-slate-900">
                    {formatCurrencyFromKopecks(product.revenue_kopecks)}
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-700">
                    {formatCurrencyFromKopecks(product.cogs_kopecks)}
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-700">
                    {formatCurrencyFromKopecks(product.total_expense_kopecks)}
                    {product.product_expense_kopecks !== 0 && (
                      <div className="text-[11px] text-slate-400">
                        в т.ч. прочие: {formatCurrencyFromKopecks(product.product_expense_kopecks)}
                      </div>
                    )}
                  </td>
                  <td
                    className={`numeric whitespace-nowrap px-3 py-3.5 text-right font-semibold ${
                      isLoss ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    {formatCurrencyFromKopecks(product.profit_kopecks)}
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-700">
                    {formatPercent(product.margin_percent)}
                  </td>
                  <td className="numeric whitespace-nowrap px-5 py-3.5 text-right">
                    <div className="font-semibold text-slate-900">
                      {formatCurrencyFromKopecks(product.remaining_value_kopecks)}
                    </div>
                    <div className="text-xs text-slate-500">
                      {formatNumber(product.remaining_quantity)} шт.
                    </div>
                  </td>
                </tr>
              );
            })}

            {unallocatedAccountExpensesKopecks !== 0 && (
              <tr className="bg-amber-50/40 text-xs">
                <td className="px-5 py-3 font-medium text-slate-700" colSpan={4}>
                  Общие расходы кабинета (хранение, штрафы, прочее без привязки к товару)
                </td>
                <td className="numeric whitespace-nowrap px-3 py-3 text-right font-medium text-slate-800">
                  {formatCurrencyFromKopecks(unallocatedAccountExpensesKopecks)}
                </td>
                <td
                  className={`numeric whitespace-nowrap px-3 py-3 text-right font-semibold ${
                    -unallocatedAccountExpensesKopecks < 0 ? "text-red-700" : "text-emerald-700"
                  }`}
                >
                  {formatCurrencyFromKopecks(-unallocatedAccountExpensesKopecks)}
                </td>
                <td className="px-3 py-3 text-right text-slate-400">—</td>
                <td className="px-5 py-3 text-right text-slate-400">—</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
