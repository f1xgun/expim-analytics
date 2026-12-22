import type { z } from "zod";

import { extractApiErrorMessage } from "./formatters";
import {
  createExpenseResponseSchema,
  createLotResponseSchema,
  createSaleResponseSchema,
  dashboardResponseSchema,
  deleteExpenseResponseSchema,
  deleteLotResponseSchema,
  deleteSaleResponseSchema,
  resetDemoResponseSchema,
} from "./schemas/apiSchemas";
import type {
  CreateExpensePayload,
  CreateExpenseResponse,
  CreateLotPayload,
  CreateLotResponse,
  CreateSalePayload,
  CreateSaleResponse,
  DashboardFilters,
  DashboardResponse,
  DeleteExpenseResponse,
  DeleteLotResponse,
  DeleteSaleResponse,
  ResetDemoResponse,
} from "./types";

export class ApiRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

async function requestValidatedJson<OutputType>(
  url: string,
  responseSchema: z.ZodType<OutputType, z.ZodTypeDef, unknown>,
  options?: RequestInit,
): Promise<OutputType> {
  const headers = new Headers(options?.headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiRequestError("Не удалось связаться с сервером. Проверьте, запущен ли бэкенд.", 0);
  }

  let parsedBody: unknown = null;
  let hasValidJson = true;
  try {
    parsedBody = await response.json();
  } catch {
    hasValidJson = false;
  }

  if (!response.ok) {
    const message = extractApiErrorMessage(
      parsedBody,
      `Ошибка запроса (код ${String(response.status)})`,
    );
    throw new ApiRequestError(message, response.status);
  }

  if (!hasValidJson || parsedBody === null) {
    throw new ApiRequestError("Сервер вернул некорректный формат ответа.", response.status);
  }

  const validated = responseSchema.safeParse(parsedBody);
  if (!validated.success) {
    throw new ApiRequestError(
      "Ответ сервера не соответствует ожидаемой схеме данных.",
      response.status,
    );
  }

  return validated.data;
}

export function fetchDashboard(filters?: Partial<DashboardFilters>): Promise<DashboardResponse> {
  const parameters = new URLSearchParams();
  if (filters?.dateFrom) {
    parameters.set("date_from", filters.dateFrom);
  }
  if (filters?.dateTo) {
    parameters.set("date_to", filters.dateTo);
  }
  if (filters?.productId !== null && filters?.productId !== undefined) {
    parameters.set("product_id", String(filters.productId));
  }
  if (filters?.marketplace) {
    parameters.set("marketplace", filters.marketplace);
  }
  const queryString = parameters.toString();
  const path = queryString ? `/api/dashboard?${queryString}` : "/api/dashboard";
  return requestValidatedJson(path, dashboardResponseSchema);
}

export function createPurchaseLot(payload: CreateLotPayload): Promise<CreateLotResponse> {
  return requestValidatedJson("/api/lots", createLotResponseSchema, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deletePurchaseLot(lotId: number): Promise<DeleteLotResponse> {
  return requestValidatedJson(`/api/lots/${String(lotId)}`, deleteLotResponseSchema, {
    method: "DELETE",
  });
}

export function createSale(payload: CreateSalePayload): Promise<CreateSaleResponse> {
  return requestValidatedJson("/api/sales", createSaleResponseSchema, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteSale(saleId: number): Promise<DeleteSaleResponse> {
  return requestValidatedJson(`/api/sales/${String(saleId)}`, deleteSaleResponseSchema, {
    method: "DELETE",
  });
}

export function createNonSaleExpense(
  payload: CreateExpensePayload,
): Promise<CreateExpenseResponse> {
  return requestValidatedJson("/api/expenses", createExpenseResponseSchema, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteExpense(expenseId: number): Promise<DeleteExpenseResponse> {
  return requestValidatedJson(`/api/expenses/${String(expenseId)}`, deleteExpenseResponseSchema, {
    method: "DELETE",
  });
}

export function resetDemoData(): Promise<ResetDemoResponse> {
  return requestValidatedJson("/api/reset", resetDemoResponseSchema, {
    method: "POST",
  });
}
