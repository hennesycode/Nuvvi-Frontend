export function validKardexResponse(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const value = data as Record<string, unknown>;
  const totals = ["opening_balance", "total_entries", "total_exits", "closing_balance", "current_balance"];
  const decimal = (v: unknown) => typeof v === "string" && /^-?\d+\.\d{3}$/.test(v);
  const id = (v: unknown) => Number.isSafeInteger(v) && (v as number) > 0;
  const validLine = (item: unknown) => {
    if (!item || typeof item !== "object") return false;
    const line = item as Record<string, unknown>;
    if (!id(line.id) || !id(line.variant) || !id(line.location) || !decimal(line.quantity) ||
        !decimal(line.signed_quantity) || !decimal(line.balance_before) || !decimal(line.balance_after) ||
        !line.movement || typeof line.movement !== "object") return false;
    const movement = line.movement as Record<string, unknown>;
    return id(movement.sequence) && typeof movement.movement_type === "string" && typeof movement.status === "string" &&
      typeof movement.reason === "string" && (movement.reference === undefined || typeof movement.reference === "string") &&
      typeof movement.confirmed_at === "string" && Number.isFinite(Date.parse(movement.confirmed_at)) &&
      (movement.reversal_of === null || id(movement.reversal_of));
  };
  return Array.isArray(value.results) && Number.isInteger(value.count) && (value.count as number) >= 0 &&
    totals.every((key) => decimal(value[key])) && value.results.every(validLine);
}
