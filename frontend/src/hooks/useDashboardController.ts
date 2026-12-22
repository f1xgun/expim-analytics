import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  createNonSaleExpense,
  createPurchaseLot,
  createSale,
  deleteExpense,
  deletePurchaseLot,
  deleteSale,
  fetchDashboard,
  resetDemoData,
} from "../api";
import type { ConfirmDialogState } from "../components/modals/ConfirmDialog";
import { formatCurrencyFromKopecks, formatDateRussian, formatExpenseKind } from "../formatters";
import type {
  ActiveModal,
  CreateExpensePayload,
  CreateLotPayload,
  CreateSalePayload,
  DashboardFilters,
  DashboardResponse,
  DrawerTarget,
  InventoryLotRecord,
  NonSaleExpenseRecord,
  OperationsTab,
  SaleRecord,
} from "../types";

export interface ToastNotice {
  tone: "success" | "error";
  message: string;
}

type DrawerSelection = { kind: "sale"; saleId: number } | { kind: "lot"; lotId: number } | null;

const INITIAL_FILTERS: DashboardFilters = {
  dateFrom: "",
  dateTo: "",
  productId: null,
  marketplace: null,
};

export function useDashboardController() {
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [filters, setFilters] = useState<DashboardFilters>(INITIAL_FILTERS);
  const latestFiltersRef = useRef<DashboardFilters>(INITIAL_FILTERS);
  const committedFiltersRef = useRef<DashboardFilters | null>(null);
  const requestSequenceRef = useRef<number>(0);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OperationsTab>("sales");
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [drawerSelection, setDrawerSelection] = useState<DrawerSelection>(null);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState<boolean>(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = useCallback((tone: "success" | "error", message: string) => {
    setToast({ tone, message });
  }, []);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 5000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [toast]);

  const applyDashboardState = useCallback((response: DashboardResponse) => {
    const resolvedFilters: DashboardFilters = {
      dateFrom: response.period.date_from,
      dateTo: response.period.date_to,
      productId: response.period.product_id,
      marketplace: response.period.marketplace,
    };
    latestFiltersRef.current = resolvedFilters;
    committedFiltersRef.current = resolvedFilters;
    setDashboard(response);
    setFilters(resolvedFilters);
    setLoadError(null);
  }, []);

  const loadDashboard = useCallback(
    async (nextFilters?: Partial<DashboardFilters>): Promise<boolean> => {
      const sequenceId = ++requestSequenceRef.current;
      setLoading(true);
      setLoadError(null);
      try {
        const response = await fetchDashboard(nextFilters);
        if (sequenceId !== requestSequenceRef.current) {
          return false;
        }
        applyDashboardState(response);
        return true;
      } catch (error) {
        if (sequenceId === requestSequenceRef.current) {
          if (committedFiltersRef.current !== null) {
            latestFiltersRef.current = committedFiltersRef.current;
            setFilters(committedFiltersRef.current);
          }
          setLoadError(error instanceof Error ? error.message : "Не удалось загрузить отчёт");
        }
        return false;
      } finally {
        if (sequenceId === requestSequenceRef.current) {
          setLoading(false);
        }
      }
    },
    [applyDashboardState],
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const applyFilterUpdate = useCallback(
    (patch: Partial<DashboardFilters>) => {
      const merged: DashboardFilters = { ...latestFiltersRef.current, ...patch };
      latestFiltersRef.current = merged;
      setFilters(merged);
      void loadDashboard(merged);
    },
    [loadDashboard],
  );

  const drawerTarget: DrawerTarget = useMemo(() => {
    if (!drawerSelection || !dashboard) {
      return null;
    }
    if (drawerSelection.kind === "sale") {
      const foundSale = dashboard.sales.find((sale) => sale.sale_id === drawerSelection.saleId);
      return foundSale ? { kind: "sale", sale: foundSale } : null;
    }
    const foundLot = dashboard.inventory_lots.find((lot) => lot.lot_id === drawerSelection.lotId);
    return foundLot ? { kind: "lot", lot: foundLot } : null;
  }, [dashboard, drawerSelection]);

  const refreshAfterMutation = useCallback(
    async (
      updatedDefaultDashboard: DashboardResponse,
      previousDataBounds: { min: string; max: string } | null,
    ): Promise<{ refreshed: boolean; activeRange: { dateFrom: string; dateTo: string } }> => {
      const currentFilters = latestFiltersRef.current;
      const wasViewingFullRange =
        previousDataBounds !== null &&
        currentFilters.dateFrom === previousDataBounds.min &&
        currentFilters.dateTo === previousDataBounds.max;
      const hasSliceFilter =
        currentFilters.productId !== null || currentFilters.marketplace !== null;

      if (wasViewingFullRange && !hasSliceFilter) {
        requestSequenceRef.current += 1;
        applyDashboardState(updatedDefaultDashboard);
        setLoading(false);
        return {
          refreshed: true,
          activeRange: {
            dateFrom: updatedDefaultDashboard.period.date_from,
            dateTo: updatedDefaultDashboard.period.date_to,
          },
        };
      }

      const nextFilters: DashboardFilters = {
        dateFrom: wasViewingFullRange
          ? updatedDefaultDashboard.period.data_min_date
          : currentFilters.dateFrom,
        dateTo: wasViewingFullRange
          ? updatedDefaultDashboard.period.data_max_date
          : currentFilters.dateTo,
        productId: currentFilters.productId,
        marketplace: currentFilters.marketplace,
      };
      latestFiltersRef.current = nextFilters;
      setFilters(nextFilters);
      const ok = await loadDashboard(nextFilters);
      return {
        refreshed: ok,
        activeRange: { dateFrom: nextFilters.dateFrom, dateTo: nextFilters.dateTo },
      };
    },
    [applyDashboardState, loadDashboard],
  );

  const currentBounds = dashboard
    ? { min: dashboard.period.data_min_date, max: dashboard.period.data_max_date }
    : null;

  async function handleCreateLot(payload: CreateLotPayload) {
    const result = await createPurchaseLot(payload);
    const { refreshed, activeRange } = await refreshAfterMutation(result.dashboard, currentBounds);
    setActiveTab("lots");
    if (!refreshed) {
      showToast("error", "Партия сохранена, но обновить отчёт не удалось — обновите страницу");
      return;
    }
    const lotNumber = String(result.lot_id);
    const outsideFilter =
      payload.received_on > activeRange.dateTo ||
      (latestFiltersRef.current.productId !== null &&
        latestFiltersRef.current.productId !== payload.product_id);
    showToast(
      "success",
      outsideFilter
        ? `Партия #${lotNumber} добавлена (вне текущего фильтра), себестоимость пересчитана`
        : `Партия #${lotNumber} добавлена, себестоимость и остатки пересчитаны`,
    );
  }

  async function handleCreateSale(payload: CreateSalePayload) {
    const result = await createSale(payload);
    const { refreshed, activeRange } = await refreshAfterMutation(result.dashboard, currentBounds);
    setActiveTab("sales");
    if (!refreshed) {
      showToast("error", "Продажа сохранена, но обновить отчёт не удалось — обновите страницу");
      return;
    }
    const saleNumber = String(result.sale_id);
    const saleAccount = result.dashboard.catalog.accounts.find(
      (account) => account.id === payload.account_id,
    );
    const outsideFilter =
      payload.sold_on < activeRange.dateFrom ||
      payload.sold_on > activeRange.dateTo ||
      (latestFiltersRef.current.productId !== null &&
        latestFiltersRef.current.productId !== payload.product_id) ||
      (latestFiltersRef.current.marketplace !== null &&
        saleAccount !== undefined &&
        latestFiltersRef.current.marketplace !== saleAccount.marketplace);
    showToast(
      "success",
      outsideFilter
        ? `Продажа #${saleNumber} проведена (вне текущего фильтра), остатки обновлены`
        : `Продажа #${saleNumber} проведена, остатки и прибыль обновлены`,
    );
  }

  async function handleCreateExpense(payload: CreateExpensePayload) {
    const result = await createNonSaleExpense(payload);
    const { refreshed, activeRange } = await refreshAfterMutation(result.dashboard, currentBounds);
    setActiveTab("expenses");
    if (!refreshed) {
      showToast("error", "Расход сохранён, но обновить отчёт не удалось — обновите страницу");
      return;
    }
    const expenseAccount = result.dashboard.catalog.accounts.find(
      (account) => account.id === payload.account_id,
    );
    const outsideFilter =
      payload.incurred_on < activeRange.dateFrom ||
      payload.incurred_on > activeRange.dateTo ||
      (latestFiltersRef.current.productId !== null &&
        latestFiltersRef.current.productId !== payload.product_id) ||
      (latestFiltersRef.current.marketplace !== null &&
        expenseAccount !== undefined &&
        latestFiltersRef.current.marketplace !== expenseAccount.marketplace);
    showToast(
      "success",
      outsideFilter ? "Расход сохранён (вне текущего фильтра)" : "Расход учтён в отчёте",
    );
  }

  async function executeConfirmedDelete(options: {
    actionKey: string;
    perform: () => Promise<{ dashboard: DashboardResponse }>;
    clearDrawer: boolean;
    successMessage: string;
    refreshErrorMessage: string;
    fallbackErrorMessage: string;
  }) {
    setBusyActionId(options.actionKey);
    try {
      const result = await options.perform();
      if (options.clearDrawer) {
        setDrawerSelection(null);
      }
      const { refreshed } = await refreshAfterMutation(result.dashboard, currentBounds);
      showToast(
        refreshed ? "success" : "error",
        refreshed ? options.successMessage : options.refreshErrorMessage,
      );
    } catch (error) {
      showToast("error", error instanceof Error ? error.message : options.fallbackErrorMessage);
    } finally {
      setBusyActionId(null);
    }
  }

  function requestDeleteSale(sale: SaleRecord) {
    const saleNumber = String(sale.sale_id);
    setPendingConfirm({
      title: `Удалить продажу #${saleNumber}?`,
      description: `${sale.product_name} от ${formatDateRussian(sale.sold_on)} на сумму ${formatCurrencyFromKopecks(sale.revenue_kopecks)}. Себестоимость и остатки по партиям пересчитаются автоматически.`,
      confirmLabel: "Удалить продажу",
      tone: "danger",
      onConfirm: () =>
        executeConfirmedDelete({
          actionKey: `sale-${saleNumber}`,
          perform: () => deleteSale(sale.sale_id),
          clearDrawer: true,
          successMessage: `Продажа #${saleNumber} удалена, остатки пересчитаны`,
          refreshErrorMessage: "Продажа удалена, но обновить отчёт не удалось — обновите страницу",
          fallbackErrorMessage: "Не удалось удалить продажу",
        }),
    });
  }

  function requestDeleteLot(lot: InventoryLotRecord) {
    const lotNumber = String(lot.lot_id);
    setPendingConfirm({
      title: `Удалить партию #${lotNumber}?`,
      description: `${lot.product_name} от ${formatDateRussian(lot.received_on)} (${String(lot.initial_quantity)} шт. по ${formatCurrencyFromKopecks(lot.unit_cost_kopecks)}). Если партия уже задействована в продажах без замены, удаление будет отклонено.`,
      confirmLabel: "Удалить партию",
      tone: "danger",
      onConfirm: () =>
        executeConfirmedDelete({
          actionKey: `lot-${lotNumber}`,
          perform: () => deletePurchaseLot(lot.lot_id),
          clearDrawer: true,
          successMessage: `Партия #${lotNumber} удалена, себестоимость пересчитана`,
          refreshErrorMessage: "Партия удалена, но обновить отчёт не удалось — обновите страницу",
          fallbackErrorMessage: "Не удалось удалить партию",
        }),
    });
  }

  function requestDeleteExpense(expense: NonSaleExpenseRecord) {
    setPendingConfirm({
      title: "Удалить расход?",
      description: `${formatExpenseKind(expense.kind)} от ${formatDateRussian(expense.incurred_on)} на сумму ${formatCurrencyFromKopecks(expense.amount_kopecks)}. Прибыль за период обновится сразу.`,
      confirmLabel: "Удалить расход",
      tone: "danger",
      onConfirm: () =>
        executeConfirmedDelete({
          actionKey: `expense-${String(expense.id)}`,
          perform: () => deleteExpense(expense.id),
          clearDrawer: false,
          successMessage: "Расход удалён",
          refreshErrorMessage: "Расход удалён, но обновить отчёт не удалось — обновите страницу",
          fallbackErrorMessage: "Не удалось удалить расход",
        }),
    });
  }

  function requestResetData() {
    setPendingConfirm({
      title: "Сбросить операции к исходным?",
      description:
        "Все добавленные закупки, продажи и прочие расходы будут удалены. Вернётся базовый набор данных за 01.12–07.12.",
      confirmLabel: "Сбросить данные",
      tone: "neutral",
      onConfirm: async () => {
        setBusyActionId("reset");
        const resetSequence = ++requestSequenceRef.current;
        try {
          const result = await resetDemoData();
          if (resetSequence !== requestSequenceRef.current) {
            return;
          }
          setDrawerSelection(null);
          applyDashboardState(result.dashboard);
          setLoading(false);
          showToast("success", "Исходные данные за 01.12–07.12 восстановлены");
        } catch (error) {
          if (resetSequence === requestSequenceRef.current) {
            if (committedFiltersRef.current !== null) {
              latestFiltersRef.current = committedFiltersRef.current;
              setFilters(committedFiltersRef.current);
            }
            setLoading(false);
          }
          showToast("error", error instanceof Error ? error.message : "Не удалось сбросить данные");
        } finally {
          setBusyActionId(null);
        }
      },
    });
  }

  async function confirmPendingAction() {
    if (!pendingConfirm || confirmBusy) {
      return;
    }
    setConfirmBusy(true);
    try {
      await pendingConfirm.onConfirm();
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  return {
    dashboard,
    filters,
    loading,
    loadError,
    activeTab,
    setActiveTab,
    activeModal,
    setActiveModal,
    drawerTarget,
    inspectSale: (saleId: number) => {
      setDrawerSelection({ kind: "sale", saleId });
    },
    inspectLot: (lotId: number) => {
      setDrawerSelection({ kind: "lot", lotId });
    },
    closeDrawer: () => {
      setDrawerSelection(null);
    },
    pendingConfirm,
    confirmBusy,
    cancelPendingConfirm: () => {
      if (!confirmBusy) {
        setPendingConfirm(null);
      }
    },
    confirmPendingAction,
    busyActionId,
    toast,
    dismissToast: () => {
      setToast(null);
    },
    applyFilterUpdate,
    handleCreateLot,
    handleCreateSale,
    handleCreateExpense,
    requestDeleteSale,
    requestDeleteLot,
    requestDeleteExpense,
    requestResetData,
  };
}
