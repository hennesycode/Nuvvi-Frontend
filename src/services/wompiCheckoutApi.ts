import axios from "axios";
import { API_URL } from "@/config/env";

export interface WompiPublicMethod {
  key: string;
  label: string;
  wompi_code: string;
  category: string;
}

export interface WompiAcceptanceInfo {
  presigned_acceptance?: {
    acceptance_token?: string;
    permalink?: string;
    type?: string;
  };
  presigned_personal_data_auth?: {
    acceptance_token?: string;
    permalink?: string;
    type?: string;
  };
}

export interface WompiPublicConfig {
  is_enabled: boolean;
  ready_for_online_payment: boolean;
  can_charge_direct_api: boolean;
  environment: "sandbox" | "production";
  public_key: string;
  merchant_name: string;
  methods: WompiPublicMethod[];
  acceptance: WompiAcceptanceInfo;
  reason?: string;
}

export interface PseBank {
  code: string;
  name: string;
}

export interface CheckoutBillingData {
  person_type: "juridica" | "natural";
  document_type: "NIT" | "CC" | "CE" | "PP" | "TI" | "DIE";
  document_number: string;
  legal_name: string;
  email: string;
  phone: string;
  department: string;
  city: string;
  address: string;
  tax_regime: string;
  fiscal_responsibilities?: string;
}

export interface CheckoutAccountData {
  same_as_billing: boolean;
  first_name?: string;
  last_name?: string;
  document_type?: "NIT" | "CC" | "CE" | "PP" | "TI" | "DIE";
  document_number?: string;
  email?: string;
  phone?: string;
}

export interface PublicCheckoutOrder {
  id: string;
  reference: string;
  environment: "sandbox" | "production";
  offer_kind: "plan" | "bundle";
  offer_id: number;
  offer_name: string;
  billing_cycle: "monthly" | "yearly";
  currency: string;
  amount_in_cents: number;
  amount_cop: number;
  pricing_summary?: {
    plan_amount_in_cents: number;
    certificate_amount_in_cents: number;
    certificate_included: boolean;
    total_amount_in_cents: number;
  };
  selected_method_key: string;
  selected_method_label?: string;
  wompi_payment_type: string;
  wompi_transaction_id: string;
  status: "draft" | "pending" | "approved" | "declined" | "voided" | "error";
  wompi_status_raw: string;
  status_message: string;
  payment_url: string;
  paid_at: string | null;
  created_at: string;
  welcome_email_sent?: boolean;
  account_created?: boolean;
  subscription_created?: boolean;
  provisioned?: boolean;
  billing_summary?: {
    person_type: string;
    document_type: string;
    document_number: string;
    verification_digit: string;
    legal_name: string;
    email: string;
    department: string;
    city: string;
    address: string;
    tax_regime: string;
  };
  account_summary?: {
    same_as_billing: boolean;
    full_name: string;
    email: string;
    username: string;
    document_type: string;
    document_number: string;
  };
  subscription_summary?: {
    id: number;
    status: string;
    period_start: string;
    next_billing_date: string;
    matias_sync_status: string;
    matias_assigned_documents: number;
  } | null;
}

export interface CreateOrderResponse {
  order: PublicCheckoutOrder;
  web_checkout_url: string;
  redirect_url: string;
  wompi_ready: boolean;
}

export interface ChargeOrderResponse {
  order: PublicCheckoutOrder;
  async_payment_url?: string;
  use_web_checkout?: boolean;
  web_checkout_url?: string;
  already_paid?: boolean;
  transaction?: {
    id?: string;
    status?: string;
    status_message?: string;
    extra?: Record<string, unknown>;
  };
}

export const wompiCheckoutApi = {
  async getMethods(): Promise<WompiPublicConfig> {
    const { data } = await axios.get<WompiPublicConfig>(`${API_URL}/public/checkout/wompi-methods/`);
    return data;
  },

  async getPseBanks(): Promise<PseBank[]> {
    const { data } = await axios.get<{ banks: PseBank[] }>(`${API_URL}/public/checkout/pse-banks/`);
    return data.banks ?? [];
  },

  async createOrder(payload: {
    offer_kind: "plan" | "bundle";
    offer_id: number;
    billing_cycle: "monthly" | "yearly";
    payment_method_key: string;
    session_token?: string | null;
    billing_data: CheckoutBillingData;
    account_data?: CheckoutAccountData;
  }): Promise<CreateOrderResponse> {
    const { data } = await axios.post<CreateOrderResponse>(
      `${API_URL}/public/checkout/orders/`,
      payload,
    );
    return data;
  },

  async chargeOrder(
    reference: string,
    payload: {
      acceptance_token: string;
      accept_personal_auth?: string;
      payment_data?: Record<string, unknown>;
    },
  ): Promise<ChargeOrderResponse> {
    const { data } = await axios.post<ChargeOrderResponse>(
      `${API_URL}/public/checkout/orders/${encodeURIComponent(reference)}/charge/`,
      payload,
    );
    return data;
  },

  async getOrderStatus(reference: string, txId?: string | null): Promise<PublicCheckoutOrder> {
    const qs = txId ? `?id=${encodeURIComponent(txId)}` : "";
    const { data } = await axios.get<{ order: PublicCheckoutOrder }>(
      `${API_URL}/public/checkout/orders/${encodeURIComponent(reference)}/status/${qs}`,
    );
    return data.order;
  },

  /**
   * Tokenizes card directly against Wompi using ONLY the public_key.
   * Raw PAN / CVV NEVER touch Nuvvi's backend servers (PCI-DSS best practice).
   */
  async tokenizeCard(
    publicKey: string,
    environment: "sandbox" | "production",
    card: {
      number: string;
      cvc: string;
      exp_month: string;
      exp_year: string;
      card_holder: string;
    },
  ): Promise<string> {
    const base =
      environment === "sandbox" ? "https://sandbox.wompi.co/v1" : "https://production.wompi.co/v1";
    const { data } = await axios.post<{ data?: { id?: string } }>(
      `${base}/tokens/cards`,
      card,
      {
        headers: {
          Authorization: `Bearer ${publicKey}`,
          "Content-Type": "application/json",
        },
      },
    );
    const token = data?.data?.id;
    if (!token) throw new Error("Wompi no devolvió un token válido para la tarjeta.");
    return token;
  },
};
