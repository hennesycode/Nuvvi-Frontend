import type { QueryClient } from "@tanstack/react-query";

const POS_AND_RECEIVABLES_KEYS = [
  "receivables-summary",
  "receivables-accounts",
  "receivables-detail",
  "receivables-by-invoice",
  "invoices",
  "pos-shifts",
  "pos-shift-detail",
  "pos-control-center",
  "pos-reports",
  "pos-sales-history",
  "pos-terminal-context",
  "pos-returns",
  "pos-catalog",
  "pos-open-shifts-for-cartera",
  "pos-sale-return-avail",
  "pos-eligible-sales-for-return",
  "notes",
  "note-summary",
  "note-detail",
] as const;

export async function invalidatePosAndReceivables(
  queryClient: QueryClient,
  companyId: string
): Promise<void> {
  if (!companyId) return;
  await Promise.all(
    POS_AND_RECEIVABLES_KEYS.map((key) =>
      queryClient.invalidateQueries({ queryKey: [key, companyId] })
    )
  );
}
