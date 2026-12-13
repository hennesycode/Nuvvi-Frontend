export type InventoryPage<T> = { count: number; next: string | null; previous: string | null; results: T[] };

// Never follow a server-provided URL with credentials; request the next page from the same endpoint.
export async function loadInventoryPages<T>(fetchPage: (page: number) => Promise<InventoryPage<T>>): Promise<T[]> {
  const items: T[] = [];
  let pageNumber = 1;
  while (true) {
    const page = await fetchPage(pageNumber);
    if (!Array.isArray(page.results) || (page.next && page.results.length === 0)) {
      throw new Error("Respuesta de paginación de inventario inválida.");
    }
    items.push(...page.results);
    if (!page.next) return items;
    pageNumber += 1;
  }
}
