import type {
  DashboardSummary,
  ExpenseBreakdown,
  MarketplaceCode,
  MarketplacePerformance,
} from "../types";
import { MarketplaceComparisonCard } from "./breakdown/MarketplaceComparisonCard";
import { RevenueStructureCard } from "./breakdown/RevenueStructureCard";

interface FinancialBreakdownProps {
  summary: DashboardSummary;
  expenseBreakdown: ExpenseBreakdown;
  byMarketplace: MarketplacePerformance[];
  activeMarketplace: MarketplaceCode | null;
  onSelectMarketplace: (marketplace: MarketplaceCode | null) => void;
}

export function FinancialBreakdown({
  summary,
  expenseBreakdown,
  byMarketplace,
  activeMarketplace,
  onSelectMarketplace,
}: FinancialBreakdownProps) {
  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <RevenueStructureCard summary={summary} expenseBreakdown={expenseBreakdown} />
      <MarketplaceComparisonCard
        byMarketplace={byMarketplace}
        activeMarketplace={activeMarketplace}
        onSelectMarketplace={onSelectMarketplace}
      />
    </section>
  );
}
