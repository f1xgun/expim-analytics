import { formatMarketplaceLabel } from "../formatters";

interface MarketplaceBadgeProps {
  marketplace: string;
}

export function MarketplaceBadge({ marketplace }: MarketplaceBadgeProps) {
  if (marketplace === "ozon") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-[#005BFF] ring-1 ring-inset ring-blue-200/80">
        <span className="h-1.5 w-1.5 rounded-full bg-[#005BFF]" />
        Ozon
      </span>
    );
  }
  if (marketplace === "wb") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-fuchsia-50 px-2 py-0.5 text-xs font-medium text-[#86198F] ring-1 ring-inset ring-fuchsia-200/80">
        <span className="h-1.5 w-1.5 rounded-full bg-[#A21CAF]" />
        Wildberries
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      {formatMarketplaceLabel(marketplace)}
    </span>
  );
}
