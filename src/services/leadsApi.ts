import axios from "axios";
import { API_URL } from "@/config/env";
import apiClient from "@/api/client";
import type { ApiResponse } from "@/types";

export type LeadFunnelStage =
  | "step_1"
  | "step_2"
  | "step_3"
  | "pending_payment"
  | "completed";

export type LeadStatus =
  | "to_contact"
  | "no_response"
  | "following_up"
  | "in_review"
  | "converted"
  | "closed_lost";

export interface LeadOfferSnapshot {
  kind: "plan" | "bundle";
  id: number;
  name: string;
  billingCycle: "monthly" | "yearly";
  price: string | null;
  quoteOnly: boolean;
  isRecommended?: boolean;
}

export interface LeadActivity {
  id: string;
  activity_type:
    | "captured"
    | "stage_updated"
    | "status_changed"
    | "note_added"
    | "contact_attempt"
    | "assigned";
  activity_type_label: string;
  description: string;
  metadata: Record<string, unknown>;
  actor: number | null;
  actor_name: string;
  created_at: string;
}

export interface LeadSummaryItem {
  id: string;
  source: string;
  source_path: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  email: string;
  person_type: "" | "juridica" | "natural";
  company_name: string;
  document_type: "" | "NIT" | "CC";
  document_number: string;
  verification_digit: string;
  document_display: string;
  modules: string[];
  doc_volume: string;
  payroll_size: string;
  billing_cycle: "" | "monthly" | "yearly";
  recommended_offer: Partial<LeadOfferSnapshot>;
  selected_offer: Partial<LeadOfferSnapshot>;
  funnel_stage: LeadFunnelStage;
  funnel_stage_label: string;
  status: LeadStatus;
  status_label: string;
  assigned_to: number | null;
  assigned_to_name: string;
  next_followup_at: string | null;
  activity_count: number;
  last_activity_at: string;
  created_at: string;
  updated_at: string;
}

export interface LeadDetail extends LeadSummaryItem {
  accepted_terms: boolean;
  accepted_privacy: boolean;
  consented_at: string | null;
  preferred_plan_id: string;
  extra_data: Record<string, unknown>;
  notes: string;
  activities: LeadActivity[];
}

export interface LeadKpiSummary {
  total: number;
  today: number;
  by_status: Record<LeadStatus, number>;
  by_stage: Record<LeadFunnelStage, number>;
  sources: string[];
}

export interface LeadAssignee {
  id: number;
  full_name: string;
  email: string;
  admin_role: string;
}

export interface PublicLeadCapturePayload {
  session_token?: string | null;
  source?: string;
  source_path?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  email?: string;
  accepted_terms?: boolean;
  accepted_privacy?: boolean;
  person_type?: "" | "juridica" | "natural";
  company_name?: string;
  document_type?: "" | "NIT" | "CC";
  document_number?: string;
  verification_digit?: string;
  modules?: string[];
  doc_volume?: string;
  payroll_size?: string;
  preferred_plan_id?: string;
  billing_cycle?: "" | "monthly" | "yearly";
  recommended_offer?: LeadOfferSnapshot | Record<string, unknown>;
  selected_offer?: LeadOfferSnapshot | Record<string, unknown>;
  extra_data?: Record<string, unknown>;
  funnel_stage?: LeadFunnelStage;
}

const SESSION_KEY = "nuvvi_onboarding_session_token";

export function getStoredLeadSessionToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function setStoredLeadSessionToken(token: string) {
  try {
    window.sessionStorage.setItem(SESSION_KEY, token);
  } catch {
    // ignore storage quota errors
  }
}

export function clearStoredLeadSessionToken() {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

/**
 * Public, fire-and-forget lead capture/update.
 * Uses raw axios (no Authorization header, no /login redirect interceptor)
 * so stale tokens in localStorage never break /comenzar or other public forms.
 */
export async function syncPublicLead(
  payload: PublicLeadCapturePayload,
): Promise<string | null> {
  const existingToken = payload.session_token ?? getStoredLeadSessionToken();
  try {
    const { data } = await axios.post<{
      session_token: string;
      funnel_stage: LeadFunnelStage;
      updated: boolean;
    }>(
      `${API_URL}/public/leads/`,
      {
        ...payload,
        ...(existingToken ? { session_token: existingToken } : {}),
      },
      { timeout: 6000 },
    );
    if (data?.session_token) {
      setStoredLeadSessionToken(data.session_token);
      return data.session_token;
    }
    return existingToken;
  } catch {
    return existingToken;
  }
}

export const leadsAdminApi = {
  async list(params: string) {
    const { data } = await apiClient.get<ApiResponse<LeadSummaryItem>>(`/leads/?${params}`);
    return data;
  },
  async summary() {
    const { data } = await apiClient.get<LeadKpiSummary>("/leads/summary/");
    return data;
  },
  async assignees() {
    const { data } = await apiClient.get<LeadAssignee[]>("/leads/assignees/");
    return data;
  },
  async get(id: string) {
    const { data } = await apiClient.get<LeadDetail>(`/leads/${id}/`);
    return data;
  },
  async update(
    id: string,
    payload: Partial<{
      status: LeadStatus;
      assigned_to: number | null;
      next_followup_at: string | null;
      notes: string;
    }>,
  ) {
    const { data } = await apiClient.patch<LeadDetail>(`/leads/${id}/`, payload);
    return data;
  },
  async addNote(
    id: string,
    payload: {
      activity_type: "note_added" | "contact_attempt";
      description: string;
      status?: LeadStatus;
      next_followup_at?: string | null;
    },
  ) {
    const { data } = await apiClient.post<LeadDetail>(`/leads/${id}/notes/`, payload);
    return data;
  },
  async remove(id: string) {
    await apiClient.delete(`/leads/${id}/`);
  },
};
