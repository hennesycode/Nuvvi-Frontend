export function validateStockDraft(
  reason: string,
  lines: Array<{ variant: string; location: string; quantity: string }>,
  options?: { movementType?: string; available?: Map<string, number> }
): string {
  if (!reason.trim()) return "Indica un motivo.";
  if (!lines.length) return "Agrega al menos una línea.";
  const pairs = new Set<string>();
  for (const line of lines) {
    if (!/^[1-9]\d*$/.test(line.variant) || !/^[1-9]\d*$/.test(line.location)) return "Selecciona una variante y una ubicación en cada línea.";
    if (!/^\d{1,15}(\.\d{1,3})?$/.test(line.quantity) || !/[1-9]/.test(line.quantity)) return "La cantidad debe ser positiva y tener máximo tres decimales.";
    const pair = `${line.variant}:${line.location}`;
    if (pairs.has(pair)) return "No repitas la misma variante y ubicación.";
    pairs.add(pair);
    if (options?.movementType === "out") {
      const stock = options.available?.get(pair);
      if (stock === undefined || stock <= 0) return "No hay existencias disponibles para esta variante en la ubicación.";
      if (Number(line.quantity) > stock) return "La cantidad supera las existencias disponibles en el origen.";
    }
  }
  return "";
}
