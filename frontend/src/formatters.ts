import { apiErrorPayloadSchema } from "./schemas/apiSchemas";

const INTEGER_FORMATTER = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 0,
});

const RUSSIAN_PLURAL_RULES = new Intl.PluralRules("ru-RU");

export function formatCurrencyFromKopecks(kopecks: number | null | undefined): string {
  if (kopecks === null || kopecks === undefined) {
    return "Нет данных";
  }
  const sign = kopecks < 0 ? "−" : "";
  const absoluteKopecks = Math.abs(kopecks);
  const wholeRubles = Math.floor(absoluteKopecks / 100);
  const remainingKopecks = absoluteKopecks % 100;
  const formattedRubles = INTEGER_FORMATTER.format(wholeRubles);
  if (remainingKopecks === 0) {
    return `${sign}${formattedRubles}\u00A0₽`;
  }
  const paddedKopecks = String(remainingKopecks).padStart(2, "0");
  return `${sign}${formattedRubles},${paddedKopecks}\u00A0₽`;
}

export function formatNumber(value: number): string {
  return INTEGER_FORMATTER.format(value);
}

export function formatRussianPlural(
  count: number,
  forms: readonly [one: string, few: string, many: string],
): string {
  const category = RUSSIAN_PLURAL_RULES.select(Math.abs(count));
  const label = category === "one" ? forms[0] : category === "few" ? forms[1] : forms[2];
  return `${INTEGER_FORMATTER.format(count)}\u00A0${label}`;
}

export function formatPercent(percentString: string | null | undefined): string {
  if (!percentString) {
    return "—";
  }
  return `${percentString.replace(".", ",")}%`;
}

export function formatDateRussian(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) {
    return isoDate;
  }
  return `${day}.${month}.${year}`;
}

export function formatMarketplaceLabel(marketplace: string): string {
  if (marketplace === "ozon") {
    return "Ozon";
  }
  if (marketplace === "wb") {
    return "Wildberries";
  }
  return marketplace;
}

const EXPENSE_KIND_LABELS: Record<string, string> = {
  commission: "Комиссия",
  logistics: "Логистика",
  advertising: "Реклама",
  storage: "Хранение",
  penalty: "Штрафы",
  other: "Прочее",
};

export function formatExpenseKind(kind: string): string {
  return EXPENSE_KIND_LABELS[kind] ?? kind;
}

const IDENTIFIER_LABELS: Record<string, string> = {
  sku: "SKU",
  offer_id: "Артикул",
  nm_id: "nmID",
  barcode: "Штрихкод",
};

export function formatIdentifierType(identifierType: string): string {
  return IDENTIFIER_LABELS[identifierType] ?? identifierType;
}

const VALIDATION_FIELD_LABELS: Record<string, string> = {
  product_id: "Товар",
  account_id: "Площадка",
  received_on: "Дата поступления",
  sold_on: "Дата продажи",
  incurred_on: "Дата начисления",
  quantity: "Количество",
  unit_cost_rubles: "Цена закупки",
  unit_price_rubles: "Цена продажи",
  commission_rubles: "Комиссия",
  logistics_rubles: "Логистика",
  advertising_rubles: "Реклама",
  other_expense_rubles: "Прочие расходы",
  amount_rubles: "Сумма расхода",
  kind: "Статья расхода",
  note: "Комментарий",
};

/** Compute signed percentage without clamping (e.g. -10.3 or 159.4). */
export function calculateRatioPercent(part: number, total: number): number | null {
  if (total === 0) {
    return null;
  }
  return Math.round((part / total) * 1000) / 10;
}

export function formatSignedRatio(ratio: number | null): string {
  if (ratio === null) {
    return "—";
  }
  const sign = ratio < 0 ? "−" : "";
  return `${sign}${String(Math.abs(ratio)).replace(".", ",")}%`;
}

export function extractApiErrorMessage(payload: unknown, fallback: string): string {
  const parsed = apiErrorPayloadSchema.safeParse(payload);
  if (!parsed.success || parsed.data.detail === undefined) {
    return fallback;
  }

  const { detail } = parsed.data;
  if (typeof detail === "string") {
    return detail.trim() || fallback;
  }
  if (!Array.isArray(detail)) {
    return detail.message.trim() || fallback;
  }

  const firstIssue = detail[0];
  if (!firstIssue) {
    return fallback;
  }
  const cleanMessage = firstIssue.msg.replace(/^Value error,\s*/i, "");
  const lastLocation = firstIssue.loc?.[firstIssue.loc.length - 1];
  const fieldLabel =
    lastLocation !== undefined ? VALIDATION_FIELD_LABELS[String(lastLocation)] : undefined;
  return fieldLabel ? `${fieldLabel}: ${cleanMessage}` : cleanMessage;
}
