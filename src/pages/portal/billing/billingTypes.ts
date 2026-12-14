export interface InvoiceSummary {
  billed_today: string;
  billed_month: string;
  drafts: number;
  pending: number;
  rejected: number;
  validated_total: number;
  real_validated?: number;
  simulated_validated?: number;
  simulated_total?: string;
  currency: string;
  generated_at: string;
}

export interface InvoiceRow {
  id: string;
  status: string;
  status_label: string;
  prefix: string | null;
  number: string | null;
  display_number: string;
  customer_name: string;
  customer_dni: string;
  currency: string;
  total: string | null;
  issued_at: string | null;
  version?: number;
  client_uuid?: string;
  document_uuid: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcquirerLookupResult {
  status:
    | "found"
    | "partial"
    | "not_found"
    | "mismatch"
    | "sandbox_unavailable"
    | "invalid"
    | "timeout"
    | "upstream_error"
    | "unavailable"
    | "not_configured"
    | "rate_limited";
  message: string;
  data: {
    company_name?: string;
    email?: string;
    dni?: string;
    identity_document_id?: string;
    identity_document_code?: string;
    country_id?: string;
    city_id?: string;
    address?: string;
    mobile?: string;
  };
  warnings: string[];
  provider_code: string;
  http_status: number | null;
  response_time_ms: number | null;
}

export interface CatalogRecord {
  id?: string | number;
  code?: string | number;
  name?: string;
  country_name?: string;
  description?: string;
  document_name?: string;
  abbreviation?: string;
  name_city?: string;
  city_code?: string;
  name_department?: string;
  department?: { id?: string | number; code?: string; name_department?: string };
  postal_code?: Array<{ postal_code?: string }> | string;
}

export interface ContactRow {
  id: string;
  company_name: string;
  dni: string;
  email: string;
  identity_document_id: string;
  identity_document_code: string;
  identity_document_name: string;
  verification_digit: string;
  type_organization_id: number;
  country_id: string;
  department_id: string;
  department_name: string;
  city_id: string;
  city_name: string;
  address: string;
  mobile: string;
  postal_code: string;
  tax_regime_id: string;
  tax_regime_name: string;
  tax_level_id: string;
  tax_level_name: string;
  is_active: boolean;
}

export interface InvoiceLineDraft {
  key: number;
  variant: number;
  product_name: string;
  variant_sku: string;
  quantity: string;
  price: string;
  discount_percent: string;
  tax_label: string;
  available: number;
}
