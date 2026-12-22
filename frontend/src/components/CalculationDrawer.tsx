import { useEffect } from "react";
import { X } from "lucide-react";

import { formatDateRussian } from "../formatters";
import type { DrawerTarget } from "../types";
import { LotMovementDetails } from "./drawer/LotMovementDetails";
import { SaleCalculationDetails } from "./drawer/SaleCalculationDetails";
import { MarketplaceBadge } from "./MarketplaceBadge";

interface CalculationDrawerProps {
  target: DrawerTarget;
  onClose: () => void;
}

export function CalculationDrawer({ target, onClose }: CalculationDrawerProps) {
  useEffect(() => {
    if (!target) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [target, onClose]);

  if (!target) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Закрыть панель расшифровки"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Расшифровка расчёта"
        className="relative z-10 flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          {target.kind === "sale" ? (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Расшифровка продажи #{target.sale.sale_id}
                </span>
                <MarketplaceBadge marketplace={target.sale.marketplace} />
              </div>
              <h3 className="mt-1 text-base font-semibold text-slate-900">
                {target.sale.product_name} · {formatDateRussian(target.sale.sold_on)}
              </h3>
            </div>
          ) : (
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Движение партии #{target.lot.lot_id}
              </span>
              <h3 className="mt-1 text-base font-semibold text-slate-900">
                {target.lot.product_name} · приход от {formatDateRussian(target.lot.received_on)}
              </h3>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть панель расшифровки"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
          {target.kind === "sale" ? (
            <SaleCalculationDetails sale={target.sale} />
          ) : (
            <LotMovementDetails lot={target.lot} />
          )}
        </div>
      </aside>
    </div>
  );
}
