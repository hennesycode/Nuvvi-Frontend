import apiClient from "@/api/client";

export interface RadianCompanyConfig {
  id: string;
  environment: string;
  is_enabled: boolean;
  send_events_auto: boolean;
  mailbox_address: string;
  mailbox_provisioned: boolean;
  default_reception_person_uuid: string;
  active_event_numbering_id: number | null;
  active_event_prefix: string;
  active_event_resolution_number: string;
  last_plan_status: string;
  last_plan_message: string;
  last_mailbox_quota: {
    unlimited?: boolean;
    used?: number | null;
    limit?: number | null;
    remaining?: number | null;
    percent?: number | null;
    exhausted?: boolean;
    level?: string;
    message?: string | null;
  };
  last_synced_at: string | null;
}

export interface RadianReceptionPerson {
  id: string;
  matias_uuid: string;
  identity_document_id: number;
  identity_document_name: string;
  dni: string;
  dv: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  job_title: string;
  department: string;
  is_default: boolean;
  is_active: boolean;
}

export interface RadianEvent {
  id: string;
  event_code: "030" | "031" | "032" | "033" | "034";
  matias_event_id: number | null;
  event_number: string;
  cude: string;
  status: "PENDING" | "PROCESSING" | "ACCEPTED" | "REJECTED" | "CANCELLED" | "UNKNOWN";
  claim_code: string;
  notes: string;
  dian_status_code: string;
  dian_status_message: string;
  event_at: string | null;
  send_mail_count: number;
  last_error_code: string;
  last_error_message: string;
}

export interface RadianDocumentFile {
  id: string;
  matias_file_id: number | null;
  file_type: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash: string;
  created_at: string;
}

export interface RadianDeadline {
  id: string;
  goods_receipt_at: string;
  deadline_at: string;
  status: "active" | "expiring_soon" | "expired_for_claim" | "tacit_eligible" | "resolved";
}

export interface RadianDocument {
  id: string;
  environment: string;
  direction: "received" | "issued";
  matias_reception_id: number | null;
  cufe_cude: string;
  document_type_code: string;
  folio: string;
  issue_date: string | null;
  due_date: string | null;
  payment_form: "credit" | "cash" | "unknown";
  currency: string;
  total_amount: string;
  issuer_nit: string;
  issuer_name: string;
  issuer_email: string;
  receiver_nit: string;
  receiver_name: string;
  origin: "RECEIVED" | "IMPORTED" | "ISSUED";
  import_status: "PENDING" | "PROCESSING" | "COMPLETED" | "SKIPPED" | "FAILED";
  status_reason: string;
  radian_state: string;
  is_credit_eligible: boolean;
  last_synced_at: string | null;
  events: RadianEvent[];
  files: RadianDocumentFile[];
  deadline: RadianDeadline | null;
  available_actions: {
    allowed: string[];
    blocked_reasons: Record<string, string>;
  };
}

export interface RadianMailboxMessage {
  id: string;
  matias_message_id: number;
  from_email: string;
  to_email: string;
  subject: string;
  status: "PENDING" | "PROCESSED" | "FAILED" | "IGNORED";
  received_at: string | null;
  processed_at: string | null;
  has_attachments: boolean;
  error_message: string;
  reason_code: string;
  is_held: boolean;
  can_retry: boolean;
  document_id: string | null;
  document_folio: string;
}

export interface RadianSummaryResponse {
  kpis: {
    received_total: number;
    pending_management: number;
    accepted_total: number;
    requires_attention: number;
    issued_credit_total: number;
    expiring_deadlines: number;
  };
  config: RadianCompanyConfig;
  usage: {
    events_count: number;
    mailbox_receptions_count: number;
  };
}

export interface RadianDiagnosis {
  status: string;
  title: string;
  description: string;
  responsible: string;
  action_code: string;
  action_label: string;
  can_auto_recover: boolean;
}

export interface RadianBootstrapStatus {
  matias_connected: boolean;
  client_linked: boolean;
  plan_ok: boolean;
  has_reception_person: boolean;
  has_mailbox: boolean;
  has_event_numbering: boolean;
  remote_mode_mismatch: boolean;
  ready_for_reception: boolean;
  ready_for_events: boolean;
  missing_for_reception: string[];
  missing_for_events: string[];
}

export interface RadianAdminOverviewResponse {
  totals: {
    companies: number;
    configured: number;
    total_documents: number;
    pending_events: number;
  };
  companies: Array<{
    company_id: string;
    company_name: string;
    nit: string;
    environment: string;
    mailbox_address: string;
    mailbox_provisioned: boolean;
    has_event_numbering: boolean;
    send_events_auto: boolean;
    last_plan_status: string;
    documents_count: number;
    requires_attention_count: number;
  }>;
}

export const radianApi = {
  getSummary: async (companyId: string) =>
    (await apiClient.get<RadianSummaryResponse>("/radian/summary/", { params: { company_id: companyId } })).data,

  getConfig: async (companyId: string, sync = false) =>
    (
      await apiClient.get<{
        config: RadianCompanyConfig;
        people: RadianReceptionPerson[];
        bootstrap?: RadianBootstrapStatus;
      }>("/radian/config/", {
        params: { company_id: companyId, sync: sync ? "1" : undefined },
      })
    ).data,

  setEventsMode: async (companyId: string, sendEvents: boolean) =>
    (
      await apiClient.put<{ config: RadianCompanyConfig }>(
        "/radian/config/mode/",
        { send_events: sendEvents },
        { params: { company_id: companyId } }
      )
    ).data,

  syncNumbering: async (companyId: string) =>
    (await apiClient.get("/radian/config/numbering/", { params: { company_id: companyId } })).data,

  registerNumbering: async (companyId: string, payload: Record<string, unknown>) =>
    (await apiClient.post("/radian/config/numbering/", payload, { params: { company_id: companyId } })).data,

  createPerson: async (companyId: string, payload: Record<string, unknown>) =>
    (await apiClient.post<RadianReceptionPerson>("/radian/reception-people/", payload, { params: { company_id: companyId } })).data,

  setDefaultPerson: async (companyId: string, personUuid: string) =>
    (
      await apiClient.post(
        `/radian/reception-people/${personUuid}/default/`,
        {},
        { params: { company_id: companyId } }
      )
    ).data,

  deletePerson: async (companyId: string, personUuid: string) =>
    (
      await apiClient.delete(`/radian/reception-people/${personUuid}/`, {
        params: { company_id: companyId },
      })
    ).data,

  listDocuments: async (companyId: string, params: { direction?: string; state?: string; query?: string }) =>
    (
      await apiClient.get<{ results: RadianDocument[] }>("/radian/documents/", {
        params: { company_id: companyId, ...params },
      })
    ).data.results,

  syncDocuments: async (companyId: string, direction = "all") =>
    (await apiClient.post("/radian/documents/sync/", { direction }, { params: { company_id: companyId } })).data,

  getDocumentDetail: async (companyId: string, documentId: string) =>
    (
      await apiClient.get<{ document: RadianDocument; diagnosis: RadianDiagnosis }>(
        `/radian/documents/${documentId}/`,
        { params: { company_id: companyId } }
      )
    ).data,

  deleteDocument: async (companyId: string, documentId: string) =>
    (await apiClient.delete(`/radian/documents/${documentId}/`, { params: { company_id: companyId } })).data,

  syncDocumentFiles: async (companyId: string, documentId: string) =>
    (await apiClient.post(`/radian/documents/${documentId}/files/sync/`, {}, { params: { company_id: companyId } })).data,

  downloadDocumentFile: async (companyId: string, documentId: string, fileId: string, fileName: string) => {
    const resp = await apiClient.get(`/radian/documents/${documentId}/files/${fileId}/download/`, {
      params: { company_id: companyId },
      responseType: "blob",
    });
    const url = URL.createObjectURL(resp.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  },

  importTrackId: async (companyId: string, trackId: string, receptionPersonUuid?: string) =>
    (
      await apiClient.post(
        "/radian/imports/track-id/",
        { trackId, reception_person_uuid: receptionPersonUuid || undefined },
        { params: { company_id: companyId } }
      )
    ).data,

  importExcel: async (companyId: string, file: File, receptionPersonUuid?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (receptionPersonUuid) form.append("reception_person_uuid", receptionPersonUuid);
    return (await apiClient.post("/radian/imports/excel/", form, { params: { company_id: companyId } })).data;
  },

  importBulkKeys: async (companyId: string, documentKeys: string[], receptionPersonUuid?: string) =>
    (
      await apiClient.post(
        "/radian/imports/bulk-keys/",
        { document_keys: documentKeys, reception_person_uuid: receptionPersonUuid || undefined },
        { params: { company_id: companyId } }
      )
    ).data,

  sendEvent: async (
    companyId: string,
    documentId: string,
    payload: { code: string; notes?: string; claim_code?: string; reception_person_uuid?: string }
  ) =>
    (
      await apiClient.post(`/radian/documents/${documentId}/events/`, payload, {
        params: { company_id: companyId },
      })
    ).data,

  sendBulkAck: async (companyId: string, documentIds: string[], receptionPersonUuid?: string) =>
    (
      await apiClient.post(
        "/radian/events/bulk-ack/",
        { document_ids: documentIds, reception_person_uuid: receptionPersonUuid || undefined },
        { params: { company_id: companyId } }
      )
    ).data,

  sendTacitAcceptance: async (companyId: string, documentId: string, notes?: string) =>
    (
      await apiClient.post(
        `/radian/documents/${documentId}/tacit-acceptance/`,
        { notes: notes || undefined },
        { params: { company_id: companyId } }
      )
    ).data,

  cancelEvent: async (companyId: string, eventId: string) =>
    (await apiClient.post(`/radian/events/${eventId}/cancel/`, {}, { params: { company_id: companyId } })).data,

  resendEventEmail: async (companyId: string, eventId: string) =>
    (await apiClient.post(`/radian/events/${eventId}/resend-email/`, {}, { params: { company_id: companyId } })).data,

  reconcileEvent: async (companyId: string, eventId: string) =>
    (await apiClient.post(`/radian/events/${eventId}/reconcile/`, {}, { params: { company_id: companyId } })).data,

  diagnoseDocument: async (companyId: string, documentId: string) =>
    (await apiClient.post(`/radian/documents/${documentId}/diagnose/`, {}, { params: { company_id: companyId } })).data,

  escalateDocument: async (companyId: string, documentId: string, reason?: string) =>
    (
      await apiClient.post<{ review_id: string; reference: string; status: string }>(
        `/radian/documents/${documentId}/escalate/`,
        { reason },
        { params: { company_id: companyId } }
      )
    ).data,

  listMailbox: async (companyId: string, params: { status?: string; query?: string }) =>
    (
      await apiClient.get<{
        address: string;
        provisioned: boolean;
        quota: RadianCompanyConfig["last_mailbox_quota"];
        results: RadianMailboxMessage[];
      }>("/radian/mailbox/", { params: { company_id: companyId, ...params } })
    ).data,

  syncMailbox: async (companyId: string) =>
    (await apiClient.post("/radian/mailbox/sync/", {}, { params: { company_id: companyId } })).data,

  retryMailboxMessage: async (companyId: string, matiasMessageId: number) =>
    (await apiClient.post(`/radian/mailbox/${matiasMessageId}/`, {}, { params: { company_id: companyId } })).data,

  getImportHistory: async (companyId: string) =>
    (await apiClient.get<{ results: unknown[] }>("/radian/imports/history/", { params: { company_id: companyId } })).data
      .results,

  exportDocumentsZip: async (companyId: string, documentIds?: string[]) =>
    (
      await apiClient.post<{ export_id?: string; status?: string; download_url?: string }>(
        "/radian/documents/export-zip/",
        documentIds?.length ? { document_ids: documentIds } : {},
        { params: { company_id: companyId } }
      )
    ).data,

  getAdminOverview: async () =>
    (await apiClient.get<RadianAdminOverviewResponse>("/radian/admin/overview/")).data,
};
