import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { collectFieldErrors, purchaseLotFormSchema } from "../../schemas/formSchemas";
import type { CatalogProduct, CreateLotPayload } from "../../types";
import { RussianDateInput } from "../RussianDateInput";
import { ModalDialog } from "./ModalDialog";

interface PurchaseLotFormProps {
  products: CatalogProduct[];
  defaultDate: string;
  onClose: () => void;
  onSubmit: (payload: CreateLotPayload) => Promise<void>;
}

export function PurchaseLotForm({
  products,
  defaultDate,
  onClose,
  onSubmit,
}: PurchaseLotFormProps) {
  const [productId, setProductId] = useState<number>(products[0]?.id ?? 1);
  const [receivedOn, setReceivedOn] = useState<string>(defaultDate);
  const [quantity, setQuantity] = useState<string>("2");
  const [unitCostRubles, setUnitCostRubles] = useState<string>("900");
  const [note, setNote] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setServerError(null);

    const parsed = purchaseLotFormSchema.safeParse({
      product_id: productId,
      received_on: receivedOn,
      quantity,
      unit_cost_rubles: unitCostRubles,
      note,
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
      setServerError(error instanceof Error ? error.message : "Не удалось сохранить закупку");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      title="Новая закупка"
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
        <div>
          <label htmlFor="lot-product" className="block text-xs font-medium text-slate-700">
            Товар
          </label>
          <div className="relative mt-1">
            <select
              id="lot-product"
              value={productId}
              onChange={(event) => {
                setProductId(Number(event.target.value));
              }}
              className="min-h-[42px] w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              {products.map((product) => (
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

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-700">Дата поступления</span>
            <RussianDateInput
              ariaLabel="Дата поступления"
              required
              value={receivedOn}
              onChange={setReceivedOn}
            />
            {fieldErrors.received_on && (
              <p className="mt-1 text-[11px] text-red-600">{fieldErrors.received_on}</p>
            )}
          </div>
          <div>
            <label htmlFor="lot-quantity" className="block text-xs font-medium text-slate-700">
              Количество (шт.)
            </label>
            <input
              id="lot-quantity"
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
        </div>

        <div>
          <label htmlFor="lot-unit-cost" className="block text-xs font-medium text-slate-700">
            Цена закупки за единицу (₽)
          </label>
          <input
            id="lot-unit-cost"
            type="text"
            inputMode="decimal"
            value={unitCostRubles}
            onChange={(event) => {
              setUnitCostRubles(event.target.value);
            }}
            placeholder="Например, 900 или 850.50"
            className="numeric mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          {fieldErrors.unit_cost_rubles ? (
            <p className="mt-1 text-[11px] text-red-600">{fieldErrors.unit_cost_rubles}</p>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500">
              При вводе задним числом себестоимость и прибыль по последующим продажам пересчитаются
              автоматически.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="lot-note" className="block text-xs font-medium text-slate-700">
            Комментарий (необязательно)
          </label>
          <input
            id="lot-note"
            type="text"
            maxLength={200}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
            }}
            placeholder="Например, поставка от нового поставщика"
            className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          {fieldErrors.note && <p className="mt-1 text-[11px] text-red-600">{fieldErrors.note}</p>}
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
            {submitting ? "Сохранение..." : "Добавить закупку"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
