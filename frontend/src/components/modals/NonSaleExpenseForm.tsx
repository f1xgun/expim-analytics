import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { collectFieldErrors, nonSaleExpenseFormSchema } from "../../schemas/formSchemas";
import type { CatalogData, CreateExpensePayload, ExpenseKind } from "../../types";
import { RussianDateInput } from "../RussianDateInput";
import { ModalDialog } from "./ModalDialog";

interface NonSaleExpenseFormProps {
  catalog: CatalogData;
  defaultDate: string;
  onClose: () => void;
  onSubmit: (payload: CreateExpensePayload) => Promise<void>;
}

export function NonSaleExpenseForm({
  catalog,
  defaultDate,
  onClose,
  onSubmit,
}: NonSaleExpenseFormProps) {
  const [accountId, setAccountId] = useState<number>(catalog.accounts[0]?.id ?? 1);
  const [productId, setProductId] = useState<string>("");
  const [incurredOn, setIncurredOn] = useState<string>(defaultDate);
  const [kind, setKind] = useState<ExpenseKind>("storage");
  const [amountRubles, setAmountRubles] = useState<string>("200");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setServerError(null);

    const parsed = nonSaleExpenseFormSchema.safeParse({
      account_id: accountId,
      product_id: productId,
      incurred_on: incurredOn,
      kind,
      amount_rubles: amountRubles,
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
      setServerError(error instanceof Error ? error.message : "Не удалось сохранить расход");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      title="Прочий расход"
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
            <label htmlFor="expense-account" className="block text-xs font-medium text-slate-700">
              Площадка
            </label>
            <div className="relative mt-1">
              <select
                id="expense-account"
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
            <label htmlFor="expense-product" className="block text-xs font-medium text-slate-700">
              К чему относится
            </label>
            <div className="relative mt-1">
              <select
                id="expense-product"
                value={productId}
                onChange={(event) => {
                  setProductId(event.target.value);
                }}
                className="min-h-[42px] w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="">Кабинет целиком</option>
                {catalog.products.map((product) => (
                  <option key={product.id} value={String(product.id)}>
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

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-700">Дата начисления</span>
            <RussianDateInput
              ariaLabel="Дата начисления"
              required
              value={incurredOn}
              onChange={setIncurredOn}
            />
            {fieldErrors.incurred_on && (
              <p className="mt-1 text-[11px] text-red-600">{fieldErrors.incurred_on}</p>
            )}
          </div>
          <div>
            <label htmlFor="expense-kind" className="block text-xs font-medium text-slate-700">
              Статья
            </label>
            <div className="relative mt-1">
              <select
                id="expense-kind"
                value={kind}
                onChange={(event) => {
                  setKind(event.target.value as ExpenseKind);
                }}
                className="min-h-[42px] w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="storage">Хранение</option>
                <option value="advertising">Реклама</option>
                <option value="penalty">Штраф</option>
                <option value="logistics">Логистика</option>
                <option value="commission">Комиссия</option>
                <option value="other">Прочее / компенсация</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="expense-amount" className="block text-xs font-medium text-slate-700">
            Сумма (₽)
          </label>
          <input
            id="expense-amount"
            type="text"
            inputMode="decimal"
            value={amountRubles}
            onChange={(event) => {
              setAmountRubles(event.target.value);
            }}
            placeholder="Например, 200 или -50 для компенсации"
            className="numeric mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          {fieldErrors.amount_rubles && (
            <p className="mt-1 text-[11px] text-red-600">{fieldErrors.amount_rubles}</p>
          )}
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
            {submitting ? "Сохранение..." : "Добавить расход"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
