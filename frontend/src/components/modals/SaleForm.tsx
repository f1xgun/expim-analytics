import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { formatDateRussian, formatNumber } from "../../formatters";
import { collectFieldErrors, saleFormSchema } from "../../schemas/formSchemas";
import type { CatalogData, CreateSalePayload, ProductPerformance } from "../../types";
import { RussianDateInput } from "../RussianDateInput";
import { ModalDialog } from "./ModalDialog";

interface SaleFormProps {
  catalog: CatalogData;
  productsPerformance: ProductPerformance[];
  inventoryAsOfDate: string;
  defaultDate: string;
  onClose: () => void;
  onSubmit: (payload: CreateSalePayload) => Promise<void>;
}

export function SaleForm({
  catalog,
  productsPerformance,
  inventoryAsOfDate,
  defaultDate,
  onClose,
  onSubmit,
}: SaleFormProps) {
  const [accountId, setAccountId] = useState<number>(catalog.accounts[0]?.id ?? 1);
  const [productId, setProductId] = useState<number>(catalog.products[0]?.id ?? 1);
  const [soldOn, setSoldOn] = useState<string>(defaultDate);
  const [quantity, setQuantity] = useState<string>("1");
  const [unitPriceRubles, setUnitPriceRubles] = useState<string>("1500");
  const [commissionRubles, setCommissionRubles] = useState<string>("150");
  const [logisticsRubles, setLogisticsRubles] = useState<string>("50");
  const [advertisingRubles, setAdvertisingRubles] = useState<string>("100");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const selectedProductStock = productsPerformance.find((item) => item.product_id === productId);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setServerError(null);

    const parsed = saleFormSchema.safeParse({
      account_id: accountId,
      product_id: productId,
      sold_on: soldOn,
      quantity,
      unit_price_rubles: unitPriceRubles,
      commission_rubles: commissionRubles,
      logistics_rubles: logisticsRubles,
      advertising_rubles: advertisingRubles,
      other_expense_rubles: "0",
    });
    if (!parsed.success) {
      setFieldErrors(collectFieldErrors(parsed.error));
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
      onClose();
    } catch (error) {
      setServerError(error instanceof Error ? error.message : "Не удалось сохранить продажу");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      title="Новая продажа"
      locked={submitting}
      errorMessage={serverError}
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        className="space-y-4 px-5 py-4 text-sm"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="sale-account" className="block text-xs font-medium text-slate-700">
              Площадка
            </label>
            <div className="relative mt-1">
              <select
                id="sale-account"
                value={accountId}
                onChange={(event) => {
                  setAccountId(Number(event.target.value));
                }}
                className="min-h-[42px] w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {catalog.accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sale-product" className="block text-xs font-medium text-slate-700">
              Товар
            </label>
            <div className="relative mt-1">
              <select
                id="sale-product"
                value={productId}
                onChange={(event) => {
                  setProductId(Number(event.target.value));
                }}
                className="min-h-[42px] w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {catalog.products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        {selectedProductStock && (
          <div className="numeric rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            На складе по товару «{selectedProductStock.name}» на{" "}
            {formatDateRussian(inventoryAsOfDate)}:{" "}
            <strong className="whitespace-nowrap text-slate-900">
              {formatNumber(selectedProductStock.remaining_quantity)}&nbsp;шт.
            </strong>
            {soldOn !== inventoryAsOfDate && (
              <span className="mt-0.5 block text-[11px] text-slate-400">
                Доступность на {formatDateRussian(soldOn)} проверится при сохранении.
              </span>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <span className="mb-1 block text-xs font-medium text-slate-700">Дата продажи</span>
            <RussianDateInput
              ariaLabel="Дата продажи"
              required
              value={soldOn}
              onChange={setSoldOn}
            />
            {fieldErrors.sold_on && (
              <p className="mt-1 text-[11px] text-red-600">{fieldErrors.sold_on}</p>
            )}
          </div>
          <div>
            <label htmlFor="sale-quantity" className="block text-xs font-medium text-slate-700">
              Кол-во
            </label>
            <input
              id="sale-quantity"
              type="text"
              inputMode="numeric"
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value);
              }}
              className="numeric mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            {fieldErrors.quantity && (
              <p className="mt-1 text-[11px] text-red-600">{fieldErrors.quantity}</p>
            )}
          </div>
          <div>
            <label htmlFor="sale-unit-price" className="block text-xs font-medium text-slate-700">
              Цена (₽/шт.)
            </label>
            <input
              id="sale-unit-price"
              type="text"
              inputMode="decimal"
              value={unitPriceRubles}
              onChange={(event) => {
                setUnitPriceRubles(event.target.value);
              }}
              className="numeric mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            {fieldErrors.unit_price_rubles && (
              <p className="mt-1 text-[11px] text-red-600">{fieldErrors.unit_price_rubles}</p>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3">
          <div className="mb-2 text-xs font-medium text-slate-600">
            Расходы площадки по продаже (₽, опционально)
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="sale-commission" className="block text-[11px] text-slate-500">
                Комиссия
              </label>
              <input
                id="sale-commission"
                type="text"
                inputMode="decimal"
                value={commissionRubles}
                onChange={(event) => {
                  setCommissionRubles(event.target.value);
                }}
                className="numeric mt-1 min-h-[38px] w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              {fieldErrors.commission_rubles && (
                <p className="mt-1 text-[11px] text-red-600">{fieldErrors.commission_rubles}</p>
              )}
            </div>
            <div>
              <label htmlFor="sale-logistics" className="block text-[11px] text-slate-500">
                Логистика
              </label>
              <input
                id="sale-logistics"
                type="text"
                inputMode="decimal"
                value={logisticsRubles}
                onChange={(event) => {
                  setLogisticsRubles(event.target.value);
                }}
                className="numeric mt-1 min-h-[38px] w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              {fieldErrors.logistics_rubles && (
                <p className="mt-1 text-[11px] text-red-600">{fieldErrors.logistics_rubles}</p>
              )}
            </div>
            <div>
              <label htmlFor="sale-advertising" className="block text-[11px] text-slate-500">
                Реклама
              </label>
              <input
                id="sale-advertising"
                type="text"
                inputMode="decimal"
                value={advertisingRubles}
                onChange={(event) => {
                  setAdvertisingRubles(event.target.value);
                }}
                className="numeric mt-1 min-h-[38px] w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              {fieldErrors.advertising_rubles && (
                <p className="mt-1 text-[11px] text-red-600">{fieldErrors.advertising_rubles}</p>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition hover:bg-blue-800 disabled:opacity-50"
          >
            {submitting ? "Расчёт..." : "Добавить продажу"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
