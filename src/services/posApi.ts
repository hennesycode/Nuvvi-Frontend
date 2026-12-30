import apiClient from "@/api/client";

export interface PosConfigData {
  id: string;
  environment: string;
  default_document_mode: "pos_equivalent" | "fev";
  pos_resolution_number: string;
  pos_prefix: string;
  fev_resolution_number: string;
  fev_prefix: string;
  default_customer: string | null;
  software_owner_name: string;
  software_company_name: string;
  software_name: string;
  thermal_paper_width_mm: number;
  print_paper_size?: "58mm" | "80mm" | "letter";
  print_trade_name?: string;
  print_address?: string;
  print_contact_info?: string;
  print_footer_message?: string;
  print_show_cashier?: boolean;
  print_show_payment_methods?: boolean;
  print_margin_mm?: number;
  print_font_size_px?: number;
  print_logo_asset?: string | null;
  auto_print_receipt: boolean;
  require_open_shift: boolean;
  blind_cash_count?: boolean;
  require_supervisor_for_difference?: boolean;
  cash_difference_tolerance?: string;
  cash_denominations?: number[];
}

export interface PosEstablishment {
  id: string;
  name: string;
  code: string;
  address: string;
  city_id: string;
  city_name: string;
  phone: string;
  warehouse: string | null;
  warehouse_name: string;
  default_location: string | null;
  location_name: string;
  is_default: boolean;
  is_active: boolean;
  registers_count: number;
}

export interface PosRegister {
  id: string;
  establishment: string;
  establishment_name: string;
  location: string | null;
  location_name: string;
  name: string;
  terminal_number: string;
  cashier_type: string;
  sales_code_prefix: string;
  resolution_number: string;
  prefix: string;
  is_active: boolean;
  open_shift_id: string | null;
}

export interface PosCashMovement {
  id: string;
  movement_type: "cash_in" | "cash_out" | "security_drop" | "adj_in" | "adj_out" | "cash_handover";
  movement_type_label?: string;
  amount: string;
  reason: string;
  reference?: string;
  authorized_by_email?: string;
  created_by_email: string;
  created_at: string;
}

export interface PosShift {
  id: string;
  shift_number?: string;
  register: string;
  register_name: string;
  terminal_number: string;
  establishment_name: string;
  cashier_email: string;
  authorized_by_email?: string;
  status: "open" | "closing" | "closed";
  opened_at: string;
  closed_at: string | null;
  opening_cash_amount: string;
  expected_cash_amount: string | null;
  reconciled_expected_cash?: string | null;
  cash_discrepancy_detected?: boolean;
  counted_cash_amount: string | null;
  cash_difference: string | null;
  cash_delivered_amount?: string;
  cash_kept_in_drawer?: string;
  next_shift_base_amount?: string;
  denomination_counts?: Record<string, number>;
  opening_notes: string;
  closing_notes: string;
  difference_reason?: string;
  pending_fiscal_count_at_close?: number;
  cash_movements: PosCashMovement[];
  payment_breakdown?: {
    blind_mode?: boolean;
    cash_sales_net?: string;
    card_sales_total?: string;
    transfer_sales_total?: string;
    other_sales_total?: string;
    manual_cash_in?: string;
    manual_cash_out?: string;
    cash_refunds_total?: string;
  };
}

export interface PosControlCenter {
  active_registers: number;
  open_shifts: number;
  active_cashiers: number;
  sales_today_total: string;
  cash_today_total: string;
  closes_with_difference: number;
  pending_fiscal_docs: number;
}

export interface PosReportData {
  period: string;
  timezone: string;
  date_from: string;
  date_to: string;
  kpis: {
    gross_sales: string;
    discounts_total: string;
    returns_total: string;
    net_sales: string;
    collected_total: string;
    cash_collected_net: string;
    average_ticket: string;
    sales_count: number;
    pending_fiscal_docs: number;
  };
  by_payment_method: Array<{ name: string; category: string; total: string; count: number }>;
  by_establishment: Array<{ name: string; total: string; count: number }>;
  by_register: Array<{ name: string; total: string; count: number }>;
  by_cashier: Array<{ name: string; total: string; count: number }>;
  by_document_mode: Array<{ mode: string; total: string; count: number }>;
  top_products: Array<{ product_name: string; variant_sku: string; quantity: string; total: string }>;
  cash_control: {
    open_shifts: number;
    closed_shifts: number;
    shortages_total: string;
    overages_total: string;
  };
  fiscal_summary: {
    pos_accepted: number;
    fev_accepted: number;
    notes_accepted: number;
    rejected: number;
    pending_or_uncertain: number;
  };
}

export interface PosSmartRecoverySummary {
  counts: {
    pending_sales: number;
    pending_returns: number;
    pending_refunds: number;
    active_reservations: number;
  };
  issues: Array<{
    entity_type: "pos_sale" | "pos_return";
    entity_id: string;
    reference: string;
    fiscal_status: string;
    cause: string;
    responsible: string;
    next_action: string;
    updated_at: string;
  }>;
}

export const posApi = {
  getConfig: async (companyId: string) =>
    (
      await apiClient.get<{
        config: PosConfigData;
        summary: { establishments_active: number; registers_active: number; open_shifts: number };
      }>("/pos/config/", { params: { company_id: companyId } })
    ).data,

  updateConfig: async (companyId: string, payload: Partial<PosConfigData>) =>
    (await apiClient.put<{ config: PosConfigData }>("/pos/config/", payload, { params: { company_id: companyId } })).data,

  listEstablishments: async (companyId: string) =>
    (await apiClient.get<{ results: PosEstablishment[] }>("/pos/establishments/", { params: { company_id: companyId } })).data.results,

  createEstablishment: async (companyId: string, payload: Record<string, unknown>) =>
    (await apiClient.post<PosEstablishment>("/pos/establishments/", payload, { params: { company_id: companyId } })).data,

  updateEstablishment: async (companyId: string, id: string, payload: Record<string, unknown>) =>
    (await apiClient.put<PosEstablishment>(`/pos/establishments/${id}/`, payload, { params: { company_id: companyId } })).data,

  listRegisters: async (companyId: string) =>
    (await apiClient.get<{ results: PosRegister[] }>("/pos/registers/", { params: { company_id: companyId } })).data.results,

  createRegister: async (companyId: string, payload: Record<string, unknown>) =>
    (await apiClient.post<PosRegister>("/pos/registers/", payload, { params: { company_id: companyId } })).data,

  updateRegister: async (companyId: string, id: string, payload: Record<string, unknown>) =>
    (await apiClient.put<PosRegister>(`/pos/registers/${id}/`, payload, { params: { company_id: companyId } })).data,

  listShifts: async (companyId: string, status?: string) =>
    (await apiClient.get<{ results: PosShift[] }>("/pos/shifts/", { params: { company_id: companyId, status } })).data.results,

  openShift: async (companyId: string, payload: { register_id: string; opening_cash_amount: string; opening_notes?: string }) =>
    (await apiClient.post<PosShift>("/pos/shifts/open/", payload, { params: { company_id: companyId } })).data,

  closeShift: async (
    companyId: string,
    shiftId: string,
    payload: {
      counted_cash_amount?: string;
      denomination_counts?: Record<string, number>;
      closing_notes?: string;
      difference_reason?: string;
      cash_delivered_amount?: string;
      cash_kept_in_drawer?: string;
      next_shift_base_amount?: string;
      closing_idempotency_key?: string;
    }
  ) =>
    (await apiClient.post<PosShift>(`/pos/shifts/${shiftId}/close/`, payload, { params: { company_id: companyId } })).data,

  addCashMovement: async (
    companyId: string,
    shiftId: string,
    payload: {
      movement_type: "cash_in" | "cash_out" | "security_drop" | "adj_in" | "adj_out" | "cash_handover";
      amount: string;
      reason: string;
      reference?: string;
    }
  ) =>
    (await apiClient.post<PosCashMovement>(`/pos/shifts/${shiftId}/cash-movements/`, payload, { params: { company_id: companyId } })).data,

  getControlCenter: async (companyId: string) =>
    (await apiClient.get<PosControlCenter>("/pos/control-center/", { params: { company_id: companyId } })).data,

  getShiftDetail: async (companyId: string, shiftId: string) =>
    (await apiClient.get<Record<string, unknown>>(`/pos/shifts/${shiftId}/detail/`, { params: { company_id: companyId } })).data,

  fetchShiftCloseReceiptHtml: async (companyId: string, shiftId: string, paperSize?: string) =>
    (
      await apiClient.get<string>(`/pos/shifts/${shiftId}/receipt/html/`, {
        params: { company_id: companyId, paper_size: paperSize || undefined },
        responseType: "text",
      })
    ).data,

  fetchShiftCloseReceiptPdfBlob: async (companyId: string, shiftId: string, paperSize?: string) =>
    (
      await apiClient.get<Blob>(`/pos/shifts/${shiftId}/receipt/pdf/`, {
        params: { company_id: companyId, paper_size: paperSize || undefined },
        responseType: "blob",
      })
    ).data,

  getReports: async (companyId: string, params: Record<string, string | undefined>) =>
    (await apiClient.get<PosReportData>("/pos/reports/", { params: { company_id: companyId, ...params } })).data,

  exportReportsBlob: async (companyId: string, params: Record<string, string | undefined>, format: "csv" | "xlsx" | "pdf") =>
    (
      await apiClient.get<Blob>("/pos/reports/export/", {
        params: { company_id: companyId, ...params, export_format: format },
        responseType: "blob",
      })
    ).data,

  getSmartRecovery: async (companyId: string) =>
    (await apiClient.get<PosSmartRecoverySummary>("/pos/smart-recovery/", { params: { company_id: companyId } })).data,

  getTerminalContext: async (companyId: string) =>
    (await apiClient.get<PosTerminalContext>("/pos/terminal/context/", { params: { company_id: companyId } })).data,

  searchCatalog: async (
    companyId: string,
    params: {
      register_id?: string;
      q?: string;
      category_id?: string;
      favorites_only?: boolean;
      page?: number;
      page_size?: number;
    },
    signal?: AbortSignal
  ) =>
    (
      await apiClient.get<PosCatalogResponse>("/pos/catalog/", {
        params: {
          company_id: companyId,
          register_id: params.register_id || undefined,
          q: params.q || undefined,
          category_id: params.category_id || undefined,
          favorites_only: params.favorites_only ? "1" : undefined,
          page: params.page || 1,
          page_size: params.page_size || 24,
        },
        signal,
      })
    ).data,

  toggleFavorite: async (companyId: string, productId: number, variantId?: number | null) =>
    (
      await apiClient.post<{ is_favorite: boolean }>(
        "/pos/catalog/favorites/toggle/",
        { product_id: productId, variant_id: variantId || null },
        { params: { company_id: companyId } }
      )
    ).data,

  calculateSale: async (companyId: string, payload: Record<string, unknown>) =>
    (
      await apiClient.post<{
        subtotal_gross: string;
        discount_total: string;
        subtotal_net: string;
        tax_total: string;
        total: string;
      }>("/pos/sales/calculate/", payload, { params: { company_id: companyId } })
    ).data,

  listSuspendedSales: async (companyId: string) =>
    (await apiClient.get<{ results: PosSale[] }>("/pos/sales/", { params: { company_id: companyId, status: "suspended" } })).data.results,

  saveOrSuspendSale: async (companyId: string, payload: Record<string, unknown>, saleId?: string | null) =>
    saleId
      ? (await apiClient.patch<PosSale>(`/pos/sales/${saleId}/`, payload, { params: { company_id: companyId } })).data
      : (await apiClient.post<PosSale>("/pos/sales/", payload, { params: { company_id: companyId } })).data,

  resumeSale: async (companyId: string, saleId: string, registerId?: string) =>
    (
      await apiClient.post<{ sale: PosSale; stock_warnings: string[] }>(
        `/pos/sales/${saleId}/`,
        { register_id: registerId },
        { params: { company_id: companyId } }
      )
    ).data,

  discardSale: async (companyId: string, saleId: string) =>
    (await apiClient.delete(`/pos/sales/${saleId}/`, { params: { company_id: companyId } })).data,

  searchCustomers: async (companyId: string, search: string) =>
    (
      await apiClient.get<{
        results: Array<{
          id: string;
          company_name: string;
          dni: string;
          email?: string;
          mobile?: string;
        }>;
      }>("/portal/contacts/", { params: { company_id: companyId, search: search || undefined, page_size: 20 } })
    ).data.results,

  quickCreateCustomer: async (
    companyId: string,
    payload: { company_name: string; dni: string; email?: string; mobile?: string }
  ) =>
    (
      await apiClient.post<{ id: string; company_name: string; dni: string }>(
        "/portal/contacts/",
        {
          ...payload,
          contact_type: "customer",
          identity_document_id: "3",
          type_organization_id: 2,
        },
        { params: { company_id: companyId } }
      )
    ).data,

  listPaymentMethods: async (companyId: string) =>
    (await apiClient.get<PosPaymentMethod[]>("/pos/payment-methods/", { params: { company_id: companyId } })).data,

  createPaymentMethod: async (companyId: string, payload: Partial<PosPaymentMethod>) =>
    (await apiClient.post<PosPaymentMethod>("/pos/payment-methods/", payload, { params: { company_id: companyId } })).data,

  updatePaymentMethod: async (companyId: string, methodId: string, payload: Partial<PosPaymentMethod>) =>
    (
      await apiClient.patch<PosPaymentMethod>(`/pos/payment-methods/${methodId}/`, payload, {
        params: { company_id: companyId },
      })
    ).data,

  confirmCheckout: async (
    companyId: string,
    payload: {
      idempotency_key: string;
      register_id: string;
      sale_id?: string | null;
      version?: number | null;
      document_mode: "pos_equivalent" | "fev";
      payments: Array<{ payment_method_id: string; received_amount: string; reference?: string }>;
      credit_amount?: string;
      credit_due_date?: string;
      credit_days?: number;
      cart?: Record<string, unknown>;
    }
  ) =>
    (
      await apiClient.post<{ sale: PosSale; idempotent_replay: boolean }>("/pos/checkout/", payload, {
        params: { company_id: companyId },
      })
    ).data,

  listSalesHistory: async (
    companyId: string,
    params: {
      q?: string;
      fiscal_status?: string;
      register_id?: string;
      date_from?: string;
      date_to?: string;
      page?: number;
      page_size?: number;
    }
  ) =>
    (
      await apiClient.get<{
        count: number;
        page: number;
        page_size: number;
        total_pages: number;
        results: PosSale[];
      }>("/pos/sales/history/", { params: { company_id: companyId, ...params } })
    ).data,

  getSaleDetail: async (companyId: string, saleId: string) =>
    (await apiClient.get<PosSale>(`/pos/sales/${saleId}/`, { params: { company_id: companyId } })).data,

  recoverSaleFiscal: async (companyId: string, saleId: string) =>
    (
      await apiClient.post<{ sale: PosSale }>(
        `/pos/sales/${saleId}/fiscal-recover/`,
        {},
        { params: { company_id: companyId } }
      )
    ).data,

  getReturnAvailability: async (companyId: string, saleId: string) =>
    (
      await apiClient.get<PosReturnAvailability>(`/pos/sales/${saleId}/return-availability/`, {
        params: { company_id: companyId },
      })
    ).data,

  listReturns: async (
    companyId: string,
    params: {
      q?: string;
      operation_kind?: string;
      fiscal_status?: string;
      date_from?: string;
      date_to?: string;
      page?: number;
      page_size?: number;
    }
  ) =>
    (
      await apiClient.get<{
        count: number;
        page: number;
        page_size: number;
        total_pages: number;
        results: PosReturn[];
      }>("/pos/returns/", { params: { company_id: companyId, ...params } })
    ).data,

  createReturn: async (companyId: string, payload: Record<string, unknown>) =>
    (
      await apiClient.post<{ pos_return: PosReturn; idempotent_replay: boolean }>("/pos/returns/", payload, {
        params: { company_id: companyId },
      })
    ).data,

  recoverReturnFiscal: async (companyId: string, returnId: string) =>
    (
      await apiClient.post<{ pos_return: PosReturn }>(
        `/pos/returns/${returnId}/fiscal-recover/`,
        {},
        { params: { company_id: companyId } }
      )
    ).data,

  fetchSaleReceiptHtml: async (companyId: string, saleId: string, paperSize?: string) =>
    (
      await apiClient.get<string>(`/pos/sales/${saleId}/receipt/html/`, {
        params: { company_id: companyId, paper_size: paperSize || undefined },
        responseType: "text",
      })
    ).data,

  fetchSaleReceiptPdfBlob: async (companyId: string, saleId: string, paperSize?: string) =>
    (
      await apiClient.get<Blob>(`/pos/sales/${saleId}/receipt/pdf/`, {
        params: { company_id: companyId, paper_size: paperSize || undefined },
        responseType: "blob",
      })
    ).data,

  sendSaleReceiptEmail: async (companyId: string, saleId: string, email: string, paperSize?: string) =>
    (
      await apiClient.post<{ sent: boolean; provider: string }>(
        `/pos/sales/${saleId}/receipt/email/`,
        { email, paper_size: paperSize || undefined },
        { params: { company_id: companyId } }
      )
    ).data,

  fetchReturnReceiptHtml: async (companyId: string, returnId: string, paperSize?: string) =>
    (
      await apiClient.get<string>(`/pos/returns/${returnId}/receipt/html/`, {
        params: { company_id: companyId, paper_size: paperSize || undefined },
        responseType: "text",
      })
    ).data,

  fetchReturnReceiptPdfBlob: async (companyId: string, returnId: string, paperSize?: string) =>
    (
      await apiClient.get<Blob>(`/pos/returns/${returnId}/receipt/pdf/`, {
        params: { company_id: companyId, paper_size: paperSize || undefined },
        responseType: "blob",
      })
    ).data,
};

export interface PosReturnAvailability {
  sale_id: string;
  sale_total: string;
  prior_credit_total: string;
  available_credit_amount: string;
  is_credit_sale?: boolean;
  real_paid_total?: string;
  prior_refunded_total?: string;
  max_refundable_amount?: string;
  receivable_balance_due?: string;
  lines: Array<{
    line_id: string;
    product_name: string;
    variant_sku: string;
    sold_quantity: string;
    returned_quantity: string;
    available_quantity: string;
    unit_total: string;
  }>;
}

export interface PosReturn {
  id: string;
  return_number: string;
  original_sale_id: string;
  original_sale_number: string;
  original_fiscal_number: string;
  original_cude: string;
  original_document_mode: string;
  customer_name: string;
  customer_dni: string;
  establishment_name: string;
  register_name: string;
  cashier_email: string;
  operation_kind: "full_return" | "partial_return" | "discount" | "void" | "exchange" | "debit_increase";
  operation_label: string;
  note_kind: "credit" | "debit";
  reason_code: string;
  reason_label: string;
  notes: string;
  return_to_inventory: boolean;
  item_condition: "good" | "damaged" | "defective" | "none";
  fiscal_number: string;
  cude: string;
  last_fiscal_error: string;
  commercial_status: string;
  fiscal_status: string;
  refund_status: string;
  inventory_status: string;
  subtotal_net: string;
  tax_total: string;
  total: string;
  refunded_total: string;
  confirmed_at: string | null;
  created_at: string;
  lines: Array<{
    id: string;
    original_line_id: string;
    product_name: string;
    variant_sku: string;
    quantity: string;
    unit_price: string;
    net_amount: string;
    tax_amount: string;
    total: string;
  }>;
  refunds: Array<{
    id: string;
    payment_method_id: string;
    payment_method_name: string;
    affects_cash_drawer: boolean;
    amount: string;
    reference: string;
    status: string;
    refunded_at: string;
  }>;
}

export interface PosPaymentMethod {
  id: string;
  name: string;
  code: string;
  category: "cash" | "card" | "transfer" | "other";
  payment_method_id: number;
  means_payment_id: number;
  means_payment_name: string;
  affects_cash_drawer: boolean;
  requires_reference: boolean;
  is_active: boolean;
  sort_order?: number;
}

export interface PosSalePayment {
  id: string;
  payment_method_id: string;
  payment_method_name: string;
  category: string;
  means_payment_id: number;
  affects_cash_drawer: boolean;
  received_amount: string;
  applied_amount: string;
  change_amount: string;
  reference: string;
  status: string;
  paid_at: string;
}

export interface PosFiscalAttempt {
  id: string;
  attempt_number: number;
  document_mode: string;
  status: string;
  http_status: number | null;
  provider_code: string;
  message: string;
  created_at: string;
}

export interface PosTerminalRegister {
  id: string;
  name: string;
  terminal_number: string;
  cashier_type: string;
  establishment_id: string;
  establishment_name: string;
  location_id: number | null;
  open_shift: {
    id: string;
    status: string;
    opened_at: string;
    cashier_email: string;
    opening_cash_amount: string;
  } | null;
}

export interface PosTerminalContext {
  company: { id: string; legal_name: string; nit: string; environment: string };
  cashier: {
    id: string;
    email: string;
    full_name: string;
    role: string;
    can_edit_price: boolean;
    max_discount_percent: string;
  };
  config: {
    default_document_mode: "pos_equivalent" | "fev";
    require_open_shift: boolean;
    thermal_paper_width_mm: number;
  };
  registers: PosTerminalRegister[];
  categories: Array<{ id: string; name: string }>;
  payment_methods: PosPaymentMethod[];
  suspended_count: number;
  default_customer: { id: null; name: string; dni: string };
}

export interface PosCatalogVariant {
  id: number;
  sku: string;
  barcode: string;
  label: string;
  price: string;
  base_price: string;
  price_includes_tax: boolean;
  available_stock: string;
}

export interface PosCatalogItem {
  id: number;
  name: string;
  commercial_reference: string;
  category_id: string | null;
  category_name: string;
  tax_behavior: string;
  unit_code: string;
  unit_name: string;
  allow_decimal: boolean;
  thumbnail_url: string;
  is_favorite: boolean;
  taxes: Array<{
    tax_id: string;
    code: string;
    name: string;
    rate: string;
    fixed_amount: string;
    kind: "percent" | "fixed";
  }>;
  default_variant: PosCatalogVariant;
  variants: PosCatalogVariant[];
  total_available_stock: string;
}

export interface PosCatalogResponse {
  page: number;
  page_size: number;
  total: number;
  has_next: boolean;
  exact_match: { product_id: number; variant: PosCatalogVariant } | null;
  results: PosCatalogItem[];
}

export interface PosSale {
  id: string;
  sale_number?: string;
  register_id: string;
  register_name?: string;
  establishment_id: string;
  establishment_name?: string;
  shift_id: string | null;
  cashier_email?: string;
  customer_id: string | null;
  customer_name: string;
  customer_dni: string;
  document_mode: "pos_equivalent" | "fev";
  sales_invoice_id?: string | null;
  document_uuid?: string | null;
  fiscal_number?: string;
  cude?: string;
  qr_url?: string;
  last_fiscal_error?: string;
  commercial_status: "draft" | "suspended" | "confirmed" | "discarded" | "cancelled";
  payment_status: string;
  fiscal_status: string;
  inventory_status: string;
  delivery_status: string;
  general_discount_type: "" | "percent" | "amount";
  general_discount_value: string;
  subtotal_gross: string;
  discount_total: string;
  subtotal_net: string;
  tax_total: string;
  total: string;
  paid_total?: string;
  credit_total?: string;
  credit_due_date?: string | null;
  credit_days?: number | null;
  receivable_account_id?: string | null;
  receivable_balance_due?: string | null;
  receivable_credit_balance?: string | null;
  receivable_status?: string | null;
  change_total?: string;
  notes: string;
  version: number;
  suspended_at: string | null;
  confirmed_at?: string | null;
  fiscal_validated_at?: string | null;
  updated_at: string;
  lines: Array<{
    id: string;
    product_id: number | null;
    variant_id: number | null;
    product_name: string;
    variant_sku: string;
    variant_label: string;
    barcode: string;
    unit_code: string;
    unit_name: string;
    allow_decimal_quantity: boolean;
    quantity: string;
    unit_price: string;
    original_unit_price: string;
    price_overridden: boolean;
    price_includes_tax: boolean;
    discount_type: "" | "percent" | "amount";
    discount_value: string;
    discount_amount: string;
    gross_amount: string;
    net_amount: string;
    tax_amount: string;
    total: string;
    taxes_snapshot?: Array<{
      tax_id: string;
      code?: string;
      name: string;
      rate: string | number;
      fixed_amount?: string | number;
      kind?: "percent" | "fixed";
    }>;
    notes: string;
  }>;
  payments?: PosSalePayment[];
  fiscal_attempts?: PosFiscalAttempt[];
}
