import { z } from "zod";

import { expenseKindSchema } from "./apiSchemas";

const MAX_QUANTITY = 100_000;
const MAX_KOPECKS = 10_000_000_000n;
const ISO_DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const ASCII_MONEY_PATTERN = /^[+-]?[0-9]+(?:\.[0-9]{1,2})?$/;
const POSITIVE_INTEGER_PATTERN = /^[0-9]+$/;

function isValidCalendarIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const [yearPart, monthPart, dayPart] = value.split("-");
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function parseExactKopecks(normalizedRubles: string): bigint | null {
  if (!ASCII_MONEY_PATTERN.test(normalizedRubles)) {
    return null;
  }
  const isNegative = normalizedRubles.startsWith("-");
  const unsigned =
    normalizedRubles.startsWith("-") || normalizedRubles.startsWith("+")
      ? normalizedRubles.slice(1)
      : normalizedRubles;
  const [wholePart = "0", fractionPart = ""] = unsigned.split(".");
  const kopecks = BigInt(wholePart) * 100n + BigInt(fractionPart.padEnd(2, "0"));
  return isNegative ? -kopecks : kopecks;
}

const isoDateFieldSchema = z
  .string()
  .trim()
  .refine(isValidCalendarIsoDate, "Укажите корректную дату");

const quantityFieldSchema = z
  .string()
  .trim()
  .min(1, "Укажите количество")
  .refine((value) => POSITIVE_INTEGER_PATTERN.test(value), "Введите целое положительное число")
  .transform((value) => Number(value))
  .refine(
    (value) => Number.isSafeInteger(value) && value >= 1 && value <= MAX_QUANTITY,
    "Количество должно быть от 1 до 100 000 шт.",
  );

function createRublesFieldSchema(options: {
  required: boolean;
  allowNegative: boolean;
  allowZero: boolean;
}) {
  return z
    .string()
    .transform((raw) => raw.trim().replace(",", "."))
    .superRefine((normalized, context) => {
      if (!normalized) {
        if (options.required) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Поле суммы обязательно для заполнения",
          });
        }
        return;
      }

      const kopecks = parseExactKopecks(normalized);
      if (kopecks === null) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Введите сумму цифрами (не более 2 знаков после запятой)",
        });
        return;
      }
      if (!options.allowNegative && kopecks < 0n) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Сумма не может быть отрицательной",
        });
        return;
      }
      if (!options.allowZero && kopecks === 0n) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Сумма расхода не может быть равна нулю",
        });
        return;
      }
      const absoluteKopecks = kopecks < 0n ? -kopecks : kopecks;
      if (absoluteKopecks > MAX_KOPECKS) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Сумма превышает лимит 100 000 000 ₽",
        });
      }
    })
    .transform((normalized) => (normalized === "" ? "0" : normalized));
}

const requiredNonNegativeRublesSchema = createRublesFieldSchema({
  required: true,
  allowNegative: false,
  allowZero: true,
});

const optionalNonNegativeRublesSchema = createRublesFieldSchema({
  required: false,
  allowNegative: false,
  allowZero: true,
});

const requiredNonZeroRublesSchema = createRublesFieldSchema({
  required: true,
  allowNegative: true,
  allowZero: false,
});

export const purchaseLotFormSchema = z.object({
  product_id: z.number().int().positive("Выберите товар"),
  received_on: isoDateFieldSchema,
  quantity: quantityFieldSchema,
  unit_cost_rubles: requiredNonNegativeRublesSchema,
  note: z.string().trim().max(200, "Комментарий не длиннее 200 символов"),
});

export const saleFormSchema = z.object({
  account_id: z.number().int().positive("Выберите площадку"),
  product_id: z.number().int().positive("Выберите товар"),
  sold_on: isoDateFieldSchema,
  quantity: quantityFieldSchema,
  unit_price_rubles: requiredNonNegativeRublesSchema,
  commission_rubles: optionalNonNegativeRublesSchema,
  logistics_rubles: optionalNonNegativeRublesSchema,
  advertising_rubles: optionalNonNegativeRublesSchema,
  other_expense_rubles: optionalNonNegativeRublesSchema,
});

export const nonSaleExpenseFormSchema = z.object({
  account_id: z.number().int().positive("Выберите площадку"),
  product_id: z
    .string()
    .transform((value) => (value.trim() === "" ? null : Number(value)))
    .refine(
      (value) => value === null || (Number.isInteger(value) && value > 0),
      "Выберите корректный товар",
    ),
  incurred_on: isoDateFieldSchema,
  kind: expenseKindSchema,
  amount_rubles: requiredNonZeroRublesSchema,
});

export type CreateLotPayload = z.output<typeof purchaseLotFormSchema>;
export type CreateSalePayload = z.output<typeof saleFormSchema>;
export type CreateExpensePayload = z.output<typeof nonSaleExpenseFormSchema>;

export function collectFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const fieldName = issue.path[0];
    if (typeof fieldName === "string" && !(fieldName in fieldErrors)) {
      fieldErrors[fieldName] = issue.message;
    }
  }
  return fieldErrors;
}
