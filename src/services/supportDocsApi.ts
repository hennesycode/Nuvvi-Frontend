import apiClient from "@/api/client";

export interface SupplierProfile {
  id: string;
  contact_id: string;
  environment: string;
  internal_code: string;
  tax_residence: "resident" | "non_resident" | "pending";
  invoicing_obligation: "obligated" | "not_obligated" | "pending";
  vat_condition: string;
  commercial_name: string;
  phone: string;
  commercial_contact_name: string;
  economic_activity: string;
  classification_confirmed: boolean;
  notes: string;
  is_active: boolean;
  identity_document_id: string;
  dni: string;
  verification_digit: string;
  company_name: string;
  type_organization_id: number;
  email: string;
  mobile: string;
  country_id: string;
  country_name: string;
  city_id: string;
  city_name: string;
  address: string;
  postal_code: string;
  is_eligible_support_document: boolean;
}

export interface SupportDocumentLine {
  id: string;
  line_order: number;
  code: string;
  description: string;
  quantity: string;
  unit_name: string;
  unit_price: string;
  discount_amount: string;
  line_extension_amount: string;
  operation_date: string;
  description_code: string;
  tax_amount: string;
  retention_amount: string;
}

export interface SupportDocument {
  id: string;
  environment: string;
  supplier_id: string;
  supplier_name: string;
  supplier_dni: string;
  supplier_residence: string;
  generation_mode: "individual" | "weekly_accumulated";
  operation_type_id: number;
  operation_date: string;
  issue_date: string | null;
  payment_method: string;
  currency: string;
  subtotal_amount: string;
  discount_total: string;
  tax_total: string;
  retention_total: string;
  total_fiscal: string;
  net_commercial_total: string;
  adjustable_balance: string;
  prefix: string;
  internal_reference?: string;
  document_number?: string;
  fiscal_number: string;
  is_simulated?: boolean;
  cuds: string;
  status: string;
  commercial_status: string;
  last_error: string;
  notes: string;
  created_at: string;
  lines: SupportDocumentLine[];
  files: Array<{ id: string; file_type: string; file_name: string; size_bytes: number }>;
}

export interface SupportDocumentOperation {
  id: string;
  supplier_id: string;
  supplier_name: string;
  supplier_dni: string;
  operation_date: string;
  fiscal_week: string;
  deadline_date: string;
  currency: string;
  description: string;
  quantity: string;
  unit_price: string;
  total_amount: string;
  status: string;
  support_document_id: string | null;
}

export interface HistoricalReferenceDiscrepancy {
  code: string;
  severity: "warning" | "error";
  xml_reference_id: string;
  xml_reference_uuid: string;
  source_fiscal_number: string;
  source_cuds: string;
  snapshot_fiscal_number: string;
  message: string;
}

export interface SupportAdjustmentNote {
  id: string;
  source_document_id: string;
  source_fiscal_number: string;
  source_internal_reference?: string;
  source_cuds: string;
  source_snapshot?: Record<string, unknown>;
  supplier_name: string;
  correction_type: "full_cancellation" | "partial_adjustment" | "supplier_correction";
  discrepancy_response_id: string;
  discrepancy_description: string;
  prefix: string;
  internal_reference?: string;
  document_number?: string;
  fiscal_number: string;
  is_simulated?: boolean;
  historical_discrepancy?: HistoricalReferenceDiscrepancy | null;
  cuds: string;
  total_fiscal: string;
  status: string;
  last_error: string;
  created_at: string;
}

export interface SupportDocumentConfigResponse {
  config: {
    id: string;
    software_id: string;
    software_identification: string;
    software_type_id: number;
    ds_resolution_number: string;
    ds_prefix: string;
    ds_active: boolean;
    na_prefix: string;
    na_active: boolean;
  };
  readiness: {
    software_configured: boolean;
    certificate_active: boolean;
    ds_numbering_active: boolean;
    na_numbering_active: boolean;
    ready_for_sandbox: boolean;
    ready_for_production: boolean;
    missing: string[];
  };
}

export const supportDocsApi = {
  listSuppliers: async (companyId: string, params?: { query?: string; obligation?: string; residence?: string }) =>
    (
      await apiClient.get<{
        kpis: { total: number; active: number; not_obligated: number; non_resident: number };
        results: SupplierProfile[];
      }>("/suppliers/", { params: { company_id: companyId, ...params } })
    ).data,

  createSupplier: async (companyId: string, payload: Record<string, unknown>) =>
    (await apiClient.post<SupplierProfile>("/suppliers/", payload, { params: { company_id: companyId } })).data,

  updateSupplier: async (companyId: string, supplierId: string, payload: Record<string, unknown>) =>
    (await apiClient.put<SupplierProfile>(`/suppliers/${supplierId}/`, payload, { params: { company_id: companyId } })).data,

  toggleSupplierActive: async (companyId: string, supplierId: string) =>
    (await apiClient.post<SupplierProfile>(`/suppliers/${supplierId}/toggle-active/`, {}, { params: { company_id: companyId } })).data,

  lookupSupplierNit: async (companyId: string, dni: string) =>
    (await apiClient.post("/suppliers/lookup-nit/", { dni }, { params: { company_id: companyId } })).data,

  getConfig: async (companyId: string, sync = false) =>
    (
      await apiClient.get<SupportDocumentConfigResponse>("/support-documents/config/", {
        params: { company_id: companyId, sync: sync ? "1" : undefined },
      })
    ).data,

  saveConfigAction: async (companyId: string, payload: Record<string, unknown>) =>
    (await apiClient.post<SupportDocumentConfigResponse>("/support-documents/config/", payload, { params: { company_id: companyId } })).data,

  listDocuments: async (
    companyId: string,
    params?: { status?: string; query?: string; scope?: "all" | "real" | "simulated" }
  ) =>
    (
      await apiClient.get<{
        kpis: {
          total_count: number;
          total_value: string;
          pending_count: number;
          adjusted_count: number;
          simulated_count?: number;
        };
        results: SupportDocument[];
      }>("/support-documents/documents/", { params: { company_id: companyId, ...params } })
    ).data,

  createDraft: async (companyId: string, payload: Record<string, unknown>) =>
    (await apiClient.post<SupportDocument>("/support-documents/documents/", payload, { params: { company_id: companyId } })).data,

  updateDraft: async (companyId: string, docId: string, payload: Record<string, unknown>) =>
    (await apiClient.put<SupportDocument>(`/support-documents/documents/${docId}/`, payload, { params: { company_id: companyId } })).data,

  getDetail: async (companyId: string, docId: string) =>
    (
      await apiClient.get<{
        document: SupportDocument;
        diagnosis: { status: string; title: string; description: string; responsible: string; action_label: string };
        adjustment_notes: SupportAdjustmentNote[];
      }>(`/support-documents/documents/${docId}/`, { params: { company_id: companyId } })
    ).data,

  deleteDraft: async (companyId: string, docId: string) =>
    (await apiClient.delete(`/support-documents/documents/${docId}/`, { params: { company_id: companyId } })).data,

  emitDocument: async (companyId: string, docId: string, simulate = false) =>
    (await apiClient.post<SupportDocument>(`/support-documents/documents/${docId}/emit/`, { simulate }, { params: { company_id: companyId } })).data,

  reconcileDocument: async (companyId: string, docId: string) =>
    (await apiClient.post<SupportDocument>(`/support-documents/documents/${docId}/reconcile/`, {}, { params: { company_id: companyId } })).data,

  cloneDocument: async (companyId: string, docId: string) =>
    (await apiClient.post<SupportDocument>(`/support-documents/documents/${docId}/clone/`, {}, { params: { company_id: companyId } })).data,

  escalateDocument: async (companyId: string, docId: string, reason?: string) =>
    (await apiClient.post(`/support-documents/documents/${docId}/escalate/`, { reason }, { params: { company_id: companyId } })).data,

  downloadZip: async (companyId: string, docId: string, fiscalNumber?: string) => {
    const resp = await apiClient.get(`/support-documents/documents/${docId}/zip/`, {
      params: { company_id: companyId },
      responseType: "blob",
    });
    const url = URL.createObjectURL(resp.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `DS_${fiscalNumber || docId}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  },

  sendEmail: async (companyId: string, docId: string, recipientEmail: string) =>
    (await apiClient.post(`/support-documents/documents/${docId}/send-email/`, { recipient_email: recipientEmail }, { params: { company_id: companyId } })).data,

  downloadFile: async (companyId: string, fileId: string, fileName: string) => {
    const resp = await apiClient.get(`/support-documents/files/${fileId}/download/`, {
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

  listOperations: async (companyId: string) =>
    (await apiClient.get<{ results: SupportDocumentOperation[] }>("/support-documents/operations/", { params: { company_id: companyId } })).data.results,

  createOperation: async (companyId: string, payload: Record<string, unknown>) =>
    (await apiClient.post<SupportDocumentOperation>("/support-documents/operations/", payload, { params: { company_id: companyId } })).data,

  groupOperations: async (companyId: string, payload: { supplier_id: string; fiscal_week: string }) =>
    (await apiClient.post<SupportDocument>("/support-documents/operations/group/", payload, { params: { company_id: companyId } })).data,

  listAdjustmentNotes: async (companyId: string, params?: { scope?: "all" | "real" | "simulated" }) =>
    (
      await apiClient.get<{ results: SupportAdjustmentNote[] }>("/support-documents/adjustment-notes/", {
        params: { company_id: companyId, ...params },
      })
    ).data.results,

  listAdjustmentNotesWithKpis: async (companyId: string, params?: { scope?: "all" | "real" | "simulated" }) =>
    (
      await apiClient.get<{
        kpis?: { total_count: number; validated_count: number; total_value: string; simulated_count: number };
        results: SupportAdjustmentNote[];
      }>("/support-documents/adjustment-notes/", {
        params: { company_id: companyId, ...params },
      })
    ).data,

  createAdjustmentNote: async (companyId: string, payload: Record<string, unknown>) =>
    (await apiClient.post<SupportAdjustmentNote>("/support-documents/adjustment-notes/", payload, { params: { company_id: companyId } })).data,

  updateAdjustmentNote: async (companyId: string, noteId: string, payload: Record<string, unknown>) =>
    (await apiClient.put<SupportAdjustmentNote>(`/support-documents/adjustment-notes/${noteId}/`, payload, { params: { company_id: companyId } })).data,

  emitAdjustmentNote: async (companyId: string, noteId: string, simulate = false) =>
    (await apiClient.post<SupportAdjustmentNote>(`/support-documents/adjustment-notes/${noteId}/emit/`, { simulate }, { params: { company_id: companyId } })).data,

  reconcileAdjustmentNote: async (companyId: string, noteId: string) =>
    (await apiClient.post<SupportAdjustmentNote>(`/support-documents/adjustment-notes/${noteId}/reconcile/`, {}, { params: { company_id: companyId } })).data,

  downloadAdjustmentNoteZip: async (companyId: string, noteId: string, fiscalNumber?: string) => {
    const resp = await apiClient.get(`/support-documents/adjustment-notes/${noteId}/zip/`, {
      params: { company_id: companyId },
      responseType: "blob",
    });
    const url = URL.createObjectURL(resp.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `NA_${fiscalNumber || noteId}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  },

  sendAdjustmentNoteEmail: async (companyId: string, noteId: string, recipientEmail: string) =>
    (await apiClient.post(`/support-documents/adjustment-notes/${noteId}/send-email/`, { recipient_email: recipientEmail }, { params: { company_id: companyId } })).data,

  getAdminOverview: async () =>
    (
      await apiClient.get<{
        totals: { configured: number; support_documents: number; adjustment_notes: number };
      }>("/support-documents/admin/overview/")
    ).data,
};
