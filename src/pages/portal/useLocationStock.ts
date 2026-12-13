import { useQuery } from "@tanstack/react-query";
import apiClient from "@/api/client";
import type { InventoryPage } from "./inventoryMeta";
import { loadInventoryPages } from "./inventoryPagination";

export type StockBalanceRow = {
  id: number;
  variant: number;
  product_name?: string;
  variant_sku?: string;
  location: number;
  quantity: string;
};

export function stockKey(variant: string | number, location: string | number) {
  return `${variant}:${location}`;
}

export function useLocationStock(companyId: string, locationIds: Array<string | number>, enabled = true) {
  const normalized = [...new Set(locationIds.map(String).filter(Boolean))].sort();
  return useQuery({
    queryKey: ["stock-location-balances", companyId, normalized.join(",")],
    enabled: Boolean(companyId) && enabled && normalized.length > 0,
    retry: false,
    staleTime: 10_000,
    queryFn: async () => {
      const map = new Map<string, number>();
      await Promise.all(
        normalized.map(async (location) => {
          const rows = await loadInventoryPages<StockBalanceRow>(async (page) =>
            (
              await apiClient.get<InventoryPage<StockBalanceRow>>("/inventory/stock-balances/", {
                params: { company_id: companyId, location, page, page_size: 100 },
              })
            ).data
          );
          rows.forEach((row) => map.set(stockKey(row.variant, row.location), Number(row.quantity || 0)));
        })
      );
      return map;
    },
  });
}
