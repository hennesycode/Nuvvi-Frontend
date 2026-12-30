import apiClient from "@/api/client";

export interface PaymentMeanOption {
  value: number;
  label: string;
}

export interface ReceivableAging {
  days_overdue: number;
  bucket: "paid" | "current" | "1_30" | "31_60" | "61_90" | "90_plus";
  bucket_label: string;
}

export interface ReceivableAccount {
  id: string;
  environment: string;
  invoice_id: string | null;
  pos_sale_id: string | null;
  source_number: string;
  customer_id: string | null;
  customer_name: string;
  customer_dni: string;
  location_id: string | number | null;
  location_name: string;
  currency: string;
  issue_date: string;
  due_date: string;
  original_invoice_total?: string;
  initial_cash_paid?: string;
  original_amount: string;
  debit_adjustments_total: string;
  credit_adjustments_total: string;
  net_total: string;
  paid_total: string;
  balance_due: string;
  credit_balance: string;
  status: "pending" | "partial" | "paid" | "overdue" | "cancelled";
  status_label: string;
  aging: ReceivableAging;
  created_at: string;
  updated_at: string;
}

export interface ReceivablePayment {
  id: string;
  receipt_number: string;
  customer_id: string | null;
  customer_name: string;
  customer_dni: string;
  payment_date: string;
  amount: string;
  means_payment_id: number;
  means_payment_name: string;
  reference: string;
  notes: string;
  status: "active" | "reversed";
  status_label: string;
  account_id: string | null;
  invoice_number: string;
  collection_shift_id?: string | null;
  collection_shift_number?: string;
  sale_shift_id?: string | null;
  sale_shift_number?: string;
  created_by_name: string;
  reversed_at: string | null;
  reversed_by_name: string;
  reversal_reason: string;
  created_at: string;
}

export interface ReceivableTimelineEvent {
  type: string;
  payment_id?: string;
  date: string;
  at: string;
  title: string;
  detail: string;
  amount: string;
  direction: "debit" | "credit";
  status?: string;
}

export interface ReceivableAccountDetail extends ReceivableAccount {
  payments: ReceivablePayment[];
  adjustments: Array<{
    id: string;
    adjustment_type: string;
    adjustment_type_label: string;
    source_number: string;
    amount: string;
    effective_date: string;
    description: string;
  }>;
  timeline: ReceivableTimelineEvent[];
}

export interface ReceivableSummary {
  total_balance: string;
  overdue_balance: string;
  due_soon_balance: string;
  collected_period: string;
  credit_balance_total: string;
  open_count: number;
  overdue_count: number;
  paid_count: number;
  period_start: string;
  period_end: string;
  aging: {
    current: string;
    "1_30": string;
    "31_60": string;
    "61_90": string;
    "90_plus": string;
  };
}

export interface ReceivableListParams {
  status?: string;
  customer_id?: string;
  location_id?: string;
  date_from?: string;
  date_to?: string;
  query?: string;
  sort?: string;
  page?: number;
  page_size?: number;
}

export const receivablesApi = {
  getSummary: async (companyId: string, params?: { date_from?: string; date_to?: string }) =>
    (await apiClient.get<ReceivableSummary>("/receivables/summary/", { params: { company_id: companyId, ...params } })).data,

  getFilters: async (companyId: string) =>
    (
      await apiClient.get<{
        customers: Array<{ id: string; name: string }>;
        locations: Array<{ id: string; name: string }>;
      }>("/receivables/filters/", { params: { company_id: companyId } })
    ).data,

  getPaymentMeans: async (companyId: string) =>
    (
      await apiClient.get<{ results: PaymentMeanOption[] }>("/receivables/payment-means/", {
        params: { company_id: companyId },
      })
    ).data.results,

  listAccounts: async (companyId: string, params?: ReceivableListParams) =>
    (
      await apiClient.get<{
        count: number;
        page: number;
        page_size: number;
        results: ReceivableAccount[];
      }>("/receivables/accounts/", { params: { company_id: companyId, ...params } })
    ).data,

  getDetail: async (companyId: string, accountId: string) =>
    (
      await apiClient.get<ReceivableAccountDetail>(`/receivables/accounts/${accountId}/`, {
        params: { company_id: companyId },
      })
    ).data,

  getByInvoice: async (companyId: string, invoiceId: string) =>
    (
      await apiClient.get<{ has_receivable: boolean; account: ReceivableAccountDetail | null }>(
        `/receivables/by-invoice/${invoiceId}/`,
        { params: { company_id: companyId } }
      )
    ).data,

  syncByInvoice: async (companyId: string, invoiceId: string) =>
    (
      await apiClient.post<{
        has_receivable: boolean;
        outcome: string;
        detail: string;
        account: ReceivableAccountDetail | null;
      }>(`/receivables/by-invoice/${invoiceId}/sync/`, {}, { params: { company_id: companyId } })
    ).data,

  registerPayment: async (
    companyId: string,
    accountId: string,
    payload: {
      amount: string;
      payment_date: string;
      means_payment_id: number;
      reference?: string;
      notes?: string;
      idempotency_key: string;
      collection_shift_id?: string | null;
    }
  ) =>
    (
      await apiClient.post<{
        created: boolean;
        payment: ReceivablePayment;
        account: ReceivableAccountDetail;
      }>(`/receivables/accounts/${accountId}/payments/`, payload, {
        params: { company_id: companyId },
        headers: { "Idempotency-Key": payload.idempotency_key },
      })
    ).data,

  reversePayment: async (companyId: string, paymentId: string, reason: string, reversalShiftId?: string | null) =>
    (
      await apiClient.post<{
        reversal_id: string;
        payment: ReceivablePayment;
        account: ReceivableAccountDetail;
      }>(
        `/receivables/payments/${paymentId}/reverse/`,
        { reason, ...(reversalShiftId ? { reversal_shift_id: reversalShiftId } : {}) },
        { params: { company_id: companyId } }
      )
    ).data,

  downloadReceipt: async (companyId: string, paymentId: string, receiptNumber: string) => {
    const resp = await apiClient.get(`/receivables/payments/${paymentId}/receipt/`, {
      params: { company_id: companyId },
      responseType: "blob",
    });
    const contentType = String(resp.headers?.["content-type"] || "");
    const ext = contentType.includes("pdf") ? "pdf" : "html";
    const url = URL.createObjectURL(resp.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Comprobante_${receiptNumber}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

export {
  formatDateCO,
  formatDateTimeCO,
  formatReceivablePaymentError,
  getBogotaTodayISO,
  getReceivableStatusMeta,
} from "@/utils/receivables";
