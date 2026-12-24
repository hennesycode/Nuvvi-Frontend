import apiClient from "@/api/client";

export type PlatformIssuerProfile = {
  id: string;
  environment: "sandbox" | "production";
  is_platform_issuer: boolean;
  legal_name: string;
  trade_name: string;
  nit: string;
  verification_digit: string;
  email: string;
  owner_first_name: string;
  owner_last_name: string;
  identity_document_id: string;
  identity_document_code: string;
  identity_document_name: string;
  organization_type_id: string;
  organization_type_code: string;
  organization_type_name: string;
  accounting_regime_id: string;
  accounting_regime_code: string;
  accounting_regime_name: string;
  fiscal_regime_id: string;
  fiscal_regime_code: string;
  fiscal_regime_name: string;
  country_id: string;
  department_id: string;
  city_id: string;
  address: string;
  mobile: string;
  phone: string;
  notes: string;
  local_status: string;
  onboarding_status: string;
  updated_at: string | null;
  is_iva_responsible: boolean;
};

export type MatiasPoolSummary = {
  connected: boolean;
  environment: string;
  type?: string;
  plan_name?: string;
  is_unlimited?: boolean;
  valid_until?: string | null;
  limit?: number;
  consumed?: number;
  available?: number | null;
  assigned_total?: number;
  reason?: string;
};

export type PlatformIssuerSummary = {
  environment: "sandbox" | "production";
  platform_has_limit: false;
  uses_client_uuid: false;
  requires_inventory: false;
  company: PlatformIssuerProfile;
  local_usage: {
    invoices_validated: number;
    invoices_draft: number;
    invoices_pending: number;
    invoices_rejected: number;
    credit_notes_validated: number;
    debit_notes_validated: number;
    total_documents_consumed: number;
  };
  matias_pool: MatiasPoolSummary;
};

export type ServiceInvoicePayload = {
  environment: "sandbox" | "production";
  customer: {
    company_name: string;
    dni: string;
    email: string;
    identity_document_code: string;
    verification_digit?: string;
    type_organization_id: number;
    tax_regime_id?: string;
    tax_level_id?: string;
    country_id?: string;
    department_id?: string;
    city_id?: string;
    identity_document_id?: string;
    address?: string;
    mobile?: string;
    department_name?: string;
    city_name?: string;
  };
  lines: Array<{
    name: string;
    description?: string;
    quantity: string;
    unit_price: string;
    unit_code?: string;
    unit_name?: string;
    tax_rate: string;
    price_includes_tax?: boolean;
    discount_percent?: string;
  }>;
  payment_terms: "cash" | "credit";
  means_payment_id: number;
  credit_due_date?: string | null;
  credit_days?: number | null;
  notes?: string;
  payment_reference?: string;
};

export async function fetchPlatformIssuerSummary(environment?: "sandbox" | "production") {
  const { data } = await apiClient.get<PlatformIssuerSummary>("/invoicing/platform/issuer/", {
    params: environment ? { environment } : undefined,
  });
  return data;
}

export async function syncPlatformIssuerFromMatias(environment: "sandbox" | "production") {
  const { data } = await apiClient.post<{
    synced: boolean;
    environment: string;
    reason?: string;
    updated_fields?: string[];
    company: PlatformIssuerProfile;
  }>("/invoicing/platform/issuer/sync/", { environment });
  return data;
}

export async function updatePlatformIssuerProfile(
  environment: "sandbox" | "production",
  payload: Partial<PlatformIssuerProfile>
) {
  const { data } = await apiClient.patch<{ company: PlatformIssuerProfile; updated_fields: string[] }>(
    "/invoicing/platform/issuer/",
    { ...payload, environment }
  );
  return data;
}

export async function createPlatformServiceInvoice(payload: ServiceInvoicePayload) {
  const { data } = await apiClient.post("/invoicing/platform/service-invoices/", payload);
  return data;
}

export type MatiasCatalogOptionRow = {
  id?: string | number;
  code?: string | number;
  name?: string;
  name_means_payment?: string;
  means_payment?: string;
  name_payment?: string;
  label?: string;
  description?: string;
  document_name?: string;
  abbreviation?: string;
  name_city?: string;
  name_department?: string;
  country_name?: string;
  department_id?: string | number;
  department?: { id?: string | number; name_department?: string };
};

export type AdminCompanyCatalogs = {
  countries?: MatiasCatalogOptionRow[];
  departments?: MatiasCatalogOptionRow[];
  cities?: MatiasCatalogOptionRow[];
  identity_documents?: MatiasCatalogOptionRow[];
  organization_types?: MatiasCatalogOptionRow[];
  accounting_regimes?: MatiasCatalogOptionRow[];
  fiscal_regimes?: MatiasCatalogOptionRow[];
  payment_means?: MatiasCatalogOptionRow[];
};

export async function fetchAdminCatalogs(environment: "sandbox" | "production") {
  const { data } = await apiClient.get<AdminCompanyCatalogs>("/admin/companies/catalogs/", {
    params: { environment },
  });
  return data;
}

export type PlatformClientOption = {
  key: string;
  source: "nuvvi_client" | "previous_invoice" | "custom";
  company_name: string;
  dni: string;
  verification_digit?: string;
  email: string;
  mobile: string;
  address: string;
  identity_document_id?: string;
  identity_document_code: string;
  type_organization_id: number;
  tax_regime_id?: string;
  tax_level_id?: string;
  country_id?: string;
  department_id?: string;
  city_id?: string;
};

export type PlatformPlanOption = {
  id: number;
  code: string;
  name: string;
  plan_type: string;
  short_description: string;
  monthly_price: string | null;
  yearly_price: string | null;
  max_documents_per_month: number | null;
  max_employees: number | null;
  quote_only: boolean;
};

export type PlatformBundleOption = {
  id: number;
  slug: string;
  name: string;
  short_description: string;
  billing_plan_name: string;
  payroll_plan_name: string;
  discount_percent: string;
  monthly_price: string | null;
  yearly_price: string | null;
  quote_only: boolean;
};

export type PlatformInvoiceCatalog = {
  environment: "sandbox" | "production";
  issuer: PlatformIssuerProfile;
  clients: PlatformClientOption[];
  plans: PlatformPlanOption[];
  bundles: PlatformBundleOption[];
  catalogs: AdminCompanyCatalogs;
};

export async function fetchPlatformInvoiceCatalog(environment: "sandbox" | "production") {
  const { data } = await apiClient.get<PlatformInvoiceCatalog>("/invoicing/platform/invoice-catalog/", {
    params: { environment },
  });
  return data;
}

export async function updatePlatformServiceInvoice(invoiceId: string, payload: ServiceInvoicePayload) {
  const { data } = await apiClient.put(`/invoicing/platform/service-invoices/${invoiceId}/`, payload);
  return data;
}
