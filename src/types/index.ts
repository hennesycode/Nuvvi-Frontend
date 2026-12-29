export interface ImpersonationInfo {
  active: boolean;
  company_id: string;
  company_name: string;
  company_nit?: string;
  impersonated_by_id: number | null;
  impersonated_by_email: string;
  impersonated_by_name: string;
}

export interface User {
  id: number;
  email: string;
  username?: string;
  full_name: string;
  first_name?: string;
  last_name?: string;
  admin_role?: "superadmin" | "finance" | "support" | "company" | "";
  admin_role_label?: string;
  identification_type?: string;
  identification_number?: string;
  country?: string;
  department?: string;
  city?: string;
  address?: string;
  phone_country_code?: string;
  phone_number?: string;
  last_login?: string | null;
  invitation_sent_at?: string | null;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  must_change_password?: boolean;
  impersonation?: ImpersonationInfo | null;
  created_at: string;
  updated_at: string;
}

export interface Tenant {
  id: number;
  name: string;
  legal_name: string;
  nit: string;
  email: string;
  phone: string;
  status: "active" | "suspended" | "blocked" | "pending";
  created_at: string;
  updated_at: string;
}

export interface Plan {
  id: number;
  code: string;
  slug: string | null;
  name: string;
  description: string;
  short_description: string;
  target_audience: string;
  commercial_badge: string;
  display_order: number;
  catalog_status: "draft" | "published" | "retired" | "archived";
  visibility: "public" | "private" | "link" | "quote";
  plan_type: "invoicing" | "payroll_addon" | "enterprise" | "nuvvipay";
  category: number | null;
  features: { title: string; items: { title: string; description: string; is_visible?: boolean }[] }[];
  monthly_price: string | null;
  yearly_price: string | null;
  monthly_certificate_fee: string;
  checkout_certificate_fee?: string;
  quote_only: boolean;
  annual_document_quota: number | null;
  max_users: number | null;
  accountant_users: number | null;
  max_issuers: number;
  max_branches: number | null;
  max_documents_per_month: number | null;
  max_employees: number | null;
  max_devices?: number | null;
  max_notifications_per_month?: number | null;
  requires_base_plan: boolean;
  certificate_included_annual: boolean;
  support_level: "standard" | "priority" | "custom";
  has_inventory: boolean;
  has_cash_register: boolean;
  has_api_access: boolean;
  has_voice_alerts?: boolean;
  has_ios_shortcuts?: boolean;
  commercial_status: "legacy" | "proposal" | "approved";
  tax_validation_status: "unknown" | "pending" | "validated";
  tax_validation_note: string;
  quotation_scope: Record<string, string | number | boolean>;
  validated_capabilities: { code: string; name: string; level: string }[];
  plan_capabilities: { id: number; scope_level: string; included_in_proposal: boolean; capability: { code: string; name: string; validation_status: "pending" | "available" | "unavailable" } }[];
  is_active: boolean;
  parent_plan: number | null;
  version_number: number;
  created_at: string;
  updated_at: string;
}

export interface PlanBundle {
  quote_only: boolean;
  features: Plan["features"] | null;
  id: number;
  slug: string;
  name: string;
  short_description: string;
  billing_plan: number;
  payroll_plan: number;
  billing_plan_details: Plan;
  payroll_plan_details: Plan;
  monthly_price: string | null;
  yearly_price: string | null;
  certificate_included_annual?: boolean;
  checkout_certificate_fee?: string;
  discount_percent: number;
  display_order: number;
  commercial_status: "proposal" | "approved";
  is_active: boolean;
}

export interface Capability {
  id: number;
  code: string;
  name: string;
  description: string;
  validation_status: "pending" | "available" | "unavailable";
  validation_notes: string;
  reviewed_at: string | null;
}

export interface PlanCategory {
  id: number;
  name: string;
  description: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface MatiasQuotaBreakdown {
  nuvvi_validated_total: number;
  location_total_count?: number;
  in_flight_committed: number;
  external_or_unlinked: number;
  by_module: Array<{
    module: string;
    label: string;
    count: number;
    total: number;
  }>;
  by_location: Array<{
    company: string;
    location: string;
    count: number;
    total: number;
    details?: {
      fev: number;
      electronic_notes: number;
      pos_sales: number;
      pos_returns: number;
      support_documents: number;
      adjustment_notes: number;
    };
  }>;
}

export interface MatiasQuotaInfo {
  sync_status: "not_synced" | "synced" | "error" | "deleted";
  quota_id: number | null;
  base_quota: number;
  rollover_documents: number;
  rollover_expires_at: string | null;
  assigned_documents: number;
  consumed_documents: number;
  committed_documents?: number;
  available_documents: number;
  consumption_percent: number;
  start_date: string | null;
  end_date: string | null;
  last_synced_at: string | null;
  sync_error: string;
  breakdown?: MatiasQuotaBreakdown | null;
}

export interface Subscription {
  id: number;
  tenant: number;
  tenant_detail: { id: number; name: string; nit?: string; email?: string; phone?: string };
  plan: number;
  bundle: number | null;
  plan_snapshot: Record<string, any>;
  status: "pending" | "active" | "past_due" | "inactive" | "archived" | "trialing" | "suspended" | "canceled" | "expired";
  billing_cycle: "monthly" | "quarterly" | "semiannual" | "yearly";
  billing_anchor_day: number | null;
  current_period_start: string;
  current_period_end: string;
  planned_period_start: string | null;
  planned_period_end: string | null;
  price_snapshot: string;
  discount_percent?: string;
  auto_renew?: boolean;
  requires_electronic_invoice?: boolean;
  whatsapp_reminders_enabled?: boolean;
  whatsapp_reminder_days?: number;
  matias_quota?: MatiasQuotaInfo;
  certificate_summary?: {
    status: string;
    amount_cop: number;
    billing_cycle?: string;
    period_start: string;
    valid_until: string;
    included_with_annual: boolean;
  } | null;
  pending_plan_change?: {
    plan: number | null;
    bundle: number | null;
    billing_cycle: string;
    price: string | null;
    plan_name: string;
  } | null;
  currency: string;
  pricing_breakdown: SubscriptionPricingBreakdown;
  addons: SubscriptionAddon[];
  payments: SubscriptionPayment[];
  permissions: Record<string, boolean>;
  effective_limits: Record<string, any>;
  usage: SubscriptionUsage[];
  history: SubscriptionHistory[];
  created_at: string;
  updated_at: string;
}

export interface SubscriptionPricingBreakdown {
  base_price: string;
  frequency: "monthly" | "quarterly" | "semiannual" | "yearly";
  price_source: string | null;
  price_formula: string | null;
  catalog_discount_percent: number | null;
  addons: { code: string; name: string; quantity: number; unit_price: string; billing_cycle: string; total: string; currency: string }[];
  amount_due: string;
  currency: string;
}

export interface SubscriptionCreateInput {
  tenant: number;
  plan?: number;
  bundle?: number;
  billing_cycle: "monthly" | "quarterly" | "semiannual" | "yearly";
  planned_start: string;
  planned_end?: string;
  agreed_price?: string;
  discount_percent?: string;
  auto_renew?: boolean;
  requires_electronic_invoice?: boolean;
  whatsapp_reminders_enabled?: boolean;
  whatsapp_reminder_days?: number;
}

export interface SubscriptionAddon {
  id: number;
  subscription: number;
  code: string;
  name_snapshot: string;
  quantity: number;
  unit_price_snapshot: string;
  total_price: string;
  permissions: Record<string, boolean>;
  limits: Record<string, any>;
  status: "active" | "suspended" | "expired" | "canceled";
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
}

export interface SubscriptionPayment {
  id: number;
  subscription: number;
  subscription_detail?: {
    id: number;
    status: Subscription["status"];
    tenant_id: number;
    tenant_name: string;
    tenant_nit: string;
    tenant_phone: string;
    plan_name: string;
    billing_cycle: Subscription["billing_cycle"];
    requires_electronic_invoice?: boolean;
  };
  period_start: string | null;
  period_end: string | null;
  payment_kind: "initial" | "renewal" | "partial";
  plan_name_snapshot?: string;
  amount: string;
  currency: string;
  payment_method: string;
  provider: string;
  provider_reference: string;
  status: "pending" | "confirmed" | "failed" | "refunded";
  externally_verified_at: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface SubscriptionUsage {
  module: string;
  quota: number;
  committed_documents: number;
  consumed_documents: number;
  period_starts_at: string;
  period_ends_at: string;
  company_id: string | null;
  company_nit_snapshot: string;
  company__legal_name: string | null;
  company__nit: string | null;
}

export interface SubscriptionHistory {
  id: number;
  action: string;
  from_status: string;
  to_status: string;
  details: Record<string, any>;
  created_at: string;
}

export interface ApiResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface AuditLog {
  id: number;
  action: string;
  entity: string;
  entity_id: number | null;
  status: "success" | "error" | "warning";
  status_label: string;
  message: string;
  error_message: string;
  request_method: string;
  request_path: string;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  created_at_colombia: string;
  actor: number | null;
  actor_name: string;
  actor_email: string;
  actor_username: string;
  actor_identification: string;
}

export interface MatiasConnection {
  id: number;
  name: string;
  environment: "sandbox" | "production";
  environment_label: string;
  base_url: string;
  default_base_url: string;
  enabled: boolean;
  timeout_seconds: number;
  retry_attempts: number;
  token_generation_endpoint: string;
  auth_method: string;
  token_preview: string;
  token_external_id: string;
  token_name: string;
  token_expires_at: string | null;
  token_created_at: string | null;
  authenticated_user_id: string;
  authenticated_user_email: string;
  account_email: string;
  parent_company_uuid: string;
  external_company_id: string;
  external_company_name: string;
  external_company_nit: string;
  account_main_email: string;
  linked_companies_count: number;
  external_company_status: string;
  membership_plan: string;
  membership_status: string;
  membership_expires_at: string | null;
  membership_documents_available: number | null;
  membership_documents_consumed: number | null;
  membership_company_limit: number | null;
  membership_summary: Record<string, unknown>;
  connection_status: string;
  operational_status: string;
  environment_detected: string;
  multicompany_verified: boolean;
  last_test_at: string | null;
  last_success_at: string | null;
  last_error_at: string | null;
  last_error_code: string;
  last_error_message: string;
  last_response_time_ms: number | null;
  last_test_results: Array<{ label: string; endpoint?: string; http_status?: number | null; response_time_ms?: number | null; status: "success" | "error" | "warning"; detail: string; json_keys?: string[]; payload_sanitized?: unknown }>;
  catalogs_status: string;
  catalogs_synced_count: number;
  catalogs_total_count: number;
  catalogs_last_attempt_at: string | null;
  catalogs_last_synced_at: string | null;
  catalogs_detail: Array<{ endpoint: string; name: string; records: number | null; status: string; last_attempt_at?: string; last_synced_at: string; http_status?: number | null; response_time_ms?: number | null; error: string }>;
}

export interface MatiasCatalogData {
  environment: "sandbox" | "production";
  endpoint: string;
  name: string;
  status: string;
  error_message: string;
  records_count: number | null;
  last_synced_at: string | null;
  results: Array<Record<string, unknown>>;
}

export interface CompanyProviderLink {
  id: number;
  provider: string;
  environment: "sandbox" | "production";
  parent_company_uuid: string;
  matias_company_id: string;
  matias_client_uuid: string;
  remote_name: string;
  remote_nit: string;
  remote_email: string;
  provider_status: string;
  provider_status_label: string;
  enabled_in_provider: boolean;
  last_sync_at: string | null;
  last_success_at: string | null;
  last_error_code: string;
  last_error_message: string;
  last_remote_snapshot: Record<string, unknown>;
}

export interface CompanySyncAttempt {
  id: number;
  operation: string;
  request_identifier: string | null;
  http_method: string;
  endpoint: string;
  http_status: number | null;
  successful: boolean;
  error_code: string;
  error_message: string;
  response_time_ms: number | null;
  created_at: string;
}

export interface Company {
  id: string;
  tenant?: number | null;
  legal_name: string;
  trade_name?: string;
  nit: string;
  email: string;
  owner_first_name: string;
  owner_last_name: string;
  owner_user: number | null;
  access_user?: {
    id: number;
    email: string;
    username: string;
    first_name: string;
    last_name: string;
    full_name: string;
    is_active: boolean;
    last_login: string | null;
  } | null;
  identity_document_id: string;
  identity_document_code: string;
  identity_document_name: string;
  verification_digit: string;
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
  assigned_executive: string;
  local_status: string;
  local_status_label: string;
  onboarding_status: string;
  onboarding_status_label: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  provider_link: CompanyProviderLink | null;
  recent_attempts: CompanySyncAttempt[];
}
