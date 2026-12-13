export function validateStockDraft(reason: string, lines: Array<{ variant: string; location: string; quantity: string }>): string {
  if (!reason.trim()) return "Indica un motivo.";
  if (!lines.length) return "Agrega al menos una línea.";
  const pairs = new Set<string>();
  for (const line of lines) {
    if (!/^[1-9]\d*$/.test(line.variant) || !/^[1-9]\d*$/.test(line.location)) return "Selecciona una variante y una ubicación en cada línea.";
    if (!/^\d{1,15}(\.\d{1,3})?$/.test(line.quantity) || !/[1-9]/.test(line.quantity)) return "La cantidad debe ser positiva y tener máximo tres decimales.";
    const pair = `${line.variant}:${line.location}`;
    if (pairs.has(pair)) return "No repitas la misma variante y ubicación.";
    pairs.add(pair);
  }
  return "";
}
