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
  auto_print_receipt: boolean;
  require_open_shift: boolean;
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
  movement_type: "cash_in" | "cash_out";
  amount: string;
  reason: string;
  created_by_email: string;
  created_at: string;
}

export interface PosShift {
  id: string;
  register: string;
  register_name: string;
  terminal_number: string;
  establishment_name: string;
  cashier_email: string;
  status: "open" | "closed";
  opened_at: string;
  closed_at: string | null;
  opening_cash_amount: string;
  expected_cash_amount: string;
  counted_cash_amount: string | null;
  cash_difference: string | null;
  opening_notes: string;
  closing_notes: string;
  cash_movements: PosCashMovement[];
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

  closeShift: async (companyId: string, shiftId: string, payload: { counted_cash_amount: string; closing_notes?: string }) =>
    (await apiClient.post<PosShift>(`/pos/shifts/${shiftId}/close/`, payload, { params: { company_id: companyId } })).data,

  addCashMovement: async (
    companyId: string,
    shiftId: string,
    payload: { movement_type: "cash_in" | "cash_out"; amount: string; reason: string }
  ) =>
    (await apiClient.post<PosCashMovement>(`/pos/shifts/${shiftId}/cash-movements/`, payload, { params: { company_id: companyId } })).data,
};
