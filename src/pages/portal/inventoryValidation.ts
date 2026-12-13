export type AttributeValue = { id?: number; value: string; color_hex?: string; sort_order?: number; is_active?: boolean };

export function validAttributeValues(values: AttributeValue[]): boolean {
  return !values.some((value) => !value.value.trim() || !!(value.color_hex && !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.color_hex)))
    && new Set(values.map((value) => value.value.trim().toLowerCase())).size === values.length;
}

export function prepareAttributeValues(values: AttributeValue[]): AttributeValue[] {
  return values.map((value, index) => ({ ...value, value: value.value.trim(), sort_order: index }));
}

export function availableChoices<T extends { id: number; is_active: boolean }>(items: T[], excludeId?: number): T[] {
  return items.filter((item) => item.is_active && item.id !== excludeId);
}

export function inventoryNeedsInitialization(settings: { initialized_at: string | null; default_warehouse: number | null; default_unit: number | null }): boolean {
  return !settings.initialized_at || !settings.default_warehouse || !settings.default_unit;
}
