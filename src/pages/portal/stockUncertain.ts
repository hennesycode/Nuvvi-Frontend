export type StockMarker = { kind: "draft" | "confirm" | "reverse"; id?: number; idempotencyKey?: string };
const prefix = "nuvvi.stock.pending.";
export const stockMarkerKey = (companyId: string) => prefix + companyId;

// A storage failure is never treated as an unlocked state.
export function readStockMarker(storage: Storage, companyId: string): StockMarker | null {
  const raw = storage.getItem(stockMarkerKey(companyId));
  if (!raw) return null;
  try {
    const marker = JSON.parse(raw);
    if (["draft", "confirm", "reverse"].includes(marker.kind) && (marker.kind === "draft" ? (!marker.idempotencyKey || (typeof marker.idempotencyKey === "string" && marker.idempotencyKey.length > 0)) : (Number.isSafeInteger(marker.id) && marker.id > 0))) return marker;
  } catch { /* malformed data remains locked */ }
  return { kind: "draft" };
}

export function writeStockMarker(storage: Storage, companyId: string, marker: StockMarker): void {
  if (readStockMarker(storage, companyId)) throw new Error("Hay una operación pendiente de revisión.");
  storage.setItem(stockMarkerKey(companyId), JSON.stringify(marker));
  if (!readStockMarker(storage, companyId)) throw new Error("No se pudo guardar el bloqueo local.");
}

export function clearStockMarker(storage: Storage, companyId: string): void {
  storage.removeItem(stockMarkerKey(companyId));
  if (storage.getItem(stockMarkerKey(companyId)) !== null) throw new Error("No se pudo retirar el bloqueo local.");
}
