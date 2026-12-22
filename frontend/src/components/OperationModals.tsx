import type {
  ActiveModal,
  CatalogData,
  CreateExpensePayload,
  CreateLotPayload,
  CreateSalePayload,
  ProductPerformance,
} from "../types";
import { NonSaleExpenseForm } from "./modals/NonSaleExpenseForm";
import { PurchaseLotForm } from "./modals/PurchaseLotForm";
import { SaleForm } from "./modals/SaleForm";

interface OperationModalsProps {
  activeModal: ActiveModal;
  catalog: CatalogData;
  productsPerformance: ProductPerformance[];
  inventoryAsOfDate: string;
  defaultDate: string;
  onClose: () => void;
  onSubmitLot: (payload: CreateLotPayload) => Promise<void>;
  onSubmitSale: (payload: CreateSalePayload) => Promise<void>;
  onSubmitExpense: (payload: CreateExpensePayload) => Promise<void>;
}

export function OperationModals({
  activeModal,
  catalog,
  productsPerformance,
  inventoryAsOfDate,
  defaultDate,
  onClose,
  onSubmitLot,
  onSubmitSale,
  onSubmitExpense,
}: OperationModalsProps) {
  if (activeModal === "lot") {
    return (
      <PurchaseLotForm
        products={catalog.products}
        defaultDate={defaultDate}
        onClose={onClose}
        onSubmit={onSubmitLot}
      />
    );
  }
  if (activeModal === "sale") {
    return (
      <SaleForm
        catalog={catalog}
        productsPerformance={productsPerformance}
        inventoryAsOfDate={inventoryAsOfDate}
        defaultDate={defaultDate}
        onClose={onClose}
        onSubmit={onSubmitSale}
      />
    );
  }
  if (activeModal === "expense") {
    return (
      <NonSaleExpenseForm
        catalog={catalog}
        defaultDate={defaultDate}
        onClose={onClose}
        onSubmit={onSubmitExpense}
      />
    );
  }
  return null;
}
