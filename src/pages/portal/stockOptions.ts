export function activeStockLocations<T extends { is_active: boolean; warehouse?: number }>(locations: T[], warehouses: Array<{ id: number; is_active: boolean }>): T[] {
  return locations.filter((location) => location.is_active && warehouses.some((warehouse) => warehouse.id === location.warehouse && warehouse.is_active));
}
