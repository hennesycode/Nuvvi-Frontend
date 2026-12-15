export type NoteType = "credit" | "debit";

export type AdjustmentKind =
  | "full_cancellation"
  | "return"
  | "discount"
  | "price_adjustment"
  | "debit_value";

export interface NoteReasonOption {
  id: string;
  code: string;
  name: string;
}

export interface NoteLineTax {
  tax_id: string;
  code: string;
  name: string;
  kind: "percent" | "fixed";
  rate: string;
  taxable_base?: string;
  amount?: string;
}

export interface InvoiceNoteLineBalance {
  line_id: string;
  variant_id: string | null;
  product_id: string | null;
  product_name: string;
  variant_sku: string;
  description: string;
  unit_id: string;
  unit_code: string;
  unit_name: string;
  original_quantity: string;
  credited_quantity: string;
  available_quantity: string;
  unit_price: string;
  net_unit_price: string;
  price_includes_tax: boolean;
  discount_type: string;
  discount_value: string;
  original_total: string;
  credited_amount: string;
  available_amount: string;
  taxes: NoteLineTax[];
}

export interface InvoiceCommercialSummary {
  invoice_id: string;
  fiscal_number: string;
  warehouse_id?: string | null;
  location_id?: string | null;
  original_total: string;
  validated_credit_total: string;
  inflight_credit_total: string;
  validated_debit_total: string;
  inflight_debit_total: string;
  available_credit_amount: string;
  commercial_adjusted_total: string;
  commercial_status: "unadjusted" | "partially_adjusted" | "cancelled" | "with_debit_charges";
  commercial_status_label: string;
  has_prior_notes: boolean;
  can_full_cancel: boolean;
  lines: InvoiceNoteLineBalance[];
}

export interface ElectronicNoteRow {
  id: string;
  company: string;
  environment: string;
  note_type: NoteType;
  note_type_label: string;
  adjustment_kind: AdjustmentKind;
  adjustment_kind_label: string;
  source_invoice: string;
  source_invoice_number: string;
  source_invoice_prefix: string;
  source_invoice_date: string | null;
  source_invoice_cufe: string;
  customer_name: string;
  customer_dni: string;
  customer_snapshot: Record<string, any>;
  correction_code: string;
  correction_name: string;
  operation_type_id: number;
  notes: string;
  physical_return: boolean;
  location: number | null;
  inventory_received: boolean;
  inventory_movement_id: string | null;
  inventory_state: string;
  currency: string;
  subtotal_gross: string;
  line_discount_total: string;
  global_discount_total: string;
  subtotal_net: string;
  tax_total: string;
  total: string;
  status: string;
  prefix: string;
  number: number | null;
  fiscal_number: string;
  display_number: string;
  cude: string;
  matias_uuid: string;
  zip_key: string;
  quota_state: string;
  last_error: string;
  rejection_reason: string;
  issued_at: string | null;
  validated_at: string | null;
  created_at: string;
  updated_at: string;
  last_email_status: string;
  lines?: Array<{
    id: string;
    source_line_id: string | null;
    product_name: string;
    variant_sku: string;
    description: string;
    unit_name: string;
    unit_code: string;
    quantity: string;
    unit_price: string;
    subtotal: string;
    tax_total: string;
    total: string;
    taxes: NoteLineTax[];
  }>;
}

export interface NoteSummary {
  note_type: NoteType;
  total_today: string;
  total_month: string;
  validated_count: number;
  draft_count: number;
  pending_count: number;
  rejected_count: number;
}
