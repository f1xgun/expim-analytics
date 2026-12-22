import { formatCurrencyFromKopecks, formatDateRussian, formatNumber } from "../../formatters";
import type { InventoryLotRecord } from "../../types";
import { MarketplaceBadge } from "../MarketplaceBadge";

interface LotMovementDetailsProps {
  lot: InventoryLotRecord;
}

export function LotMovementDetails({ lot }: LotMovementDetailsProps) {
  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
          <div className="text-xs text-slate-500">Закуплено</div>
          <div className="numeric mt-1 font-bold text-slate-900">
            {formatNumber(lot.initial_quantity)} шт.
          </div>
          <div className="numeric text-xs text-slate-500">
            {formatCurrencyFromKopecks(lot.initial_value_kopecks)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
          <div className="text-xs text-slate-500">Списано</div>
          <div className="numeric mt-1 font-bold text-slate-900">
            {formatNumber(lot.consumed_quantity)} шт.
          </div>
          <div className="numeric text-xs text-slate-500">
            по {formatCurrencyFromKopecks(lot.unit_cost_kopecks)}
          </div>
        </div>
        <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3">
          <div className="text-xs text-blue-800">Остаток</div>
          <div className="numeric mt-1 font-bold text-blue-950">
            {formatNumber(lot.remaining_quantity)} шт.
          </div>
          <div className="numeric text-xs font-medium text-blue-800">
            {formatCurrencyFromKopecks(lot.remaining_value_kopecks)}
          </div>
        </div>
      </div>

      {lot.note && (
        <div className="rounded-lg border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600">
          <span className="font-medium text-slate-800">Комментарий: </span>
          {lot.note}
        </div>
      )}

      <div className="rounded-lg border border-slate-200/80 bg-white p-4">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Продажи, списавшие эту партию
        </div>
        {lot.allocations.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            На выбранную дату единицы из этой партии ещё не списывались.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {lot.allocations.map((allocation) => (
              <div
                key={`${String(allocation.lot_id)}-${String(allocation.sale_id)}`}
                className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="numeric font-medium text-slate-900">
                    {formatDateRussian(allocation.sold_on)}
                  </span>
                  <MarketplaceBadge marketplace={allocation.marketplace} />
                  <span className="text-slate-500">Продажа #{allocation.sale_id}</span>
                </div>
                <div className="numeric text-right">
                  <div className="font-semibold text-slate-900">
                    −{formatNumber(allocation.quantity)} шт.
                  </div>
                  <div className="text-slate-500">
                    {formatCurrencyFromKopecks(allocation.line_cost_kopecks)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
