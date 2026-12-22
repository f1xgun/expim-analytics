import { ChevronRight, FileSearch, Trash2 } from "lucide-react";

import { formatCurrencyFromKopecks, formatDateRussian, formatNumber } from "../../formatters";
import type { InventoryLotRecord } from "../../types";

interface InventoryLotsTableProps {
  inventoryLots: InventoryLotRecord[];
  dateTo: string;
  busyActionId: string | null;
  onInspectLot: (lot: InventoryLotRecord) => void;
  onDeleteLot: (lot: InventoryLotRecord) => void;
}

export function InventoryLotsTable({
  inventoryLots,
  dateTo,
  busyActionId,
  onInspectLot,
  onDeleteLot,
}: InventoryLotsTableProps) {
  if (inventoryLots.length === 0) {
    return (
      <div className="px-5 py-10 text-center text-sm text-slate-500">
        Партий закупки до {formatDateRussian(dateTo)} не найдено.
      </div>
    );
  }

  return (
    <>
      {/* Mobile Cards (< 768px) */}
      <div className="divide-y divide-slate-100 md:hidden">
        {inventoryLots.map((lot) => {
          const consumedRatio =
            lot.initial_quantity > 0
              ? Math.round((lot.consumed_quantity / lot.initial_quantity) * 100)
              : 0;
          const isBusy = busyActionId === `lot-${String(lot.lot_id)}`;
          return (
            <div key={lot.lot_id} className="px-4 py-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="numeric text-xs text-slate-500">
                    {formatDateRussian(lot.received_on)} · Партия #{lot.lot_id}
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">{lot.product_name}</div>
                  {lot.note && <div className="mt-0.5 text-xs text-slate-500">{lot.note}</div>}
                </div>
                <div className="numeric text-right">
                  <div className="text-sm font-bold text-slate-900">
                    {formatCurrencyFromKopecks(lot.remaining_value_kopecks)}
                  </div>
                  <div className="text-xs text-slate-500">
                    Остаток {formatNumber(lot.remaining_quantity)} из{" "}
                    {formatNumber(lot.initial_quantity)} шт.
                  </div>
                </div>
              </div>

              <div className="mt-2.5">
                <div className="numeric flex justify-between text-[11px] text-slate-500">
                  <span>
                    Закупка по {formatCurrencyFromKopecks(lot.unit_cost_kopecks)} · списано{" "}
                    {formatNumber(lot.consumed_quantity)} шт.
                  </span>
                  <span>{consumedRatio}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${String(consumedRatio)}%` }}
                    className={`h-full rounded-full ${
                      lot.remaining_quantity === 0 ? "bg-slate-400" : "bg-blue-600"
                    }`}
                  />
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onInspectLot(lot);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <FileSearch className="h-3.5 w-3.5" />
                  Движение партии
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    onDeleteLot(lot);
                  }}
                  aria-label={`Удалить партию #${String(lot.lot_id)}`}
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
              <th className="px-5 py-3">Дата прихода</th>
              <th className="px-3 py-3">Товар</th>
              <th className="px-3 py-3 text-right">Цена закупки</th>
              <th className="px-3 py-3 text-right">Закуплено</th>
              <th className="px-3 py-3">Расход партии</th>
              <th className="px-3 py-3 text-right">Остаток</th>
              <th className="px-3 py-3 text-right">Оценка остатка</th>
              <th className="px-5 py-3 text-right">Детали</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {inventoryLots.map((lot) => {
              const consumedRatio =
                lot.initial_quantity > 0
                  ? Math.round((lot.consumed_quantity / lot.initial_quantity) * 100)
                  : 0;
              const isBusy = busyActionId === `lot-${String(lot.lot_id)}`;
              return (
                <tr
                  key={lot.lot_id}
                  onClick={() => {
                    onInspectLot(lot);
                  }}
                  className="group cursor-pointer transition hover:bg-slate-50/90"
                >
                  <td className="numeric whitespace-nowrap px-5 py-3.5 font-medium text-slate-900">
                    <div>{formatDateRussian(lot.received_on)}</div>
                    <div className="text-[11px] font-normal text-slate-400">
                      Партия #{lot.lot_id}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-slate-900">{lot.product_name}</div>
                    {lot.note && <div className="text-xs text-slate-500">{lot.note}</div>}
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-700">
                    {formatCurrencyFromKopecks(lot.unit_cost_kopecks)}
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right text-slate-700">
                    {formatNumber(lot.initial_quantity)} шт.
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="w-32">
                      <div className="numeric flex justify-between text-[11px] text-slate-500">
                        <span>Списано: {formatNumber(lot.consumed_quantity)}</span>
                        <span>{consumedRatio}%</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          style={{ width: `${String(consumedRatio)}%` }}
                          className={`h-full rounded-full ${
                            lot.remaining_quantity === 0 ? "bg-slate-400" : "bg-blue-600"
                          }`}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right font-medium text-slate-900">
                    {formatNumber(lot.remaining_quantity)} шт.
                  </td>
                  <td className="numeric whitespace-nowrap px-3 py-3.5 text-right font-semibold text-slate-900">
                    {formatCurrencyFromKopecks(lot.remaining_value_kopecks)}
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
                          onInspectLot(lot);
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition group-hover:border-blue-300 group-hover:text-blue-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <FileSearch className="h-3.5 w-3.5" />
                        Движение
                        <ChevronRight className="h-3 w-3 opacity-60" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          onDeleteLot(lot);
                        }}
                        aria-label={`Удалить партию #${String(lot.lot_id)}`}
                        title="Удалить партию (если остатки позволяют)"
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
