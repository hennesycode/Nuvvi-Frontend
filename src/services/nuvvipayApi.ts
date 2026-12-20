import axios from "axios";
import apiClient from "@/api/client";
import { env } from "@/config/env";

export interface NuvviPaySubscription {
  exists: boolean;
  id: number | null;
  status: string;
  status_label: string;
  plan_name: string;
  billing_cycle: string;
  current_period_start: string | null;
  current_period_end: string | null;
  auto_renew?: boolean;
  is_active: boolean;
  access_covered: boolean;
  reason: string;
}

export interface NuvviPayConfig {
  is_active: boolean;
  capture_notifications: boolean;
  capture_sms: boolean;
  local_alerts_enabled: boolean;
  updated_at: string | null;
}

export interface NuvviPayDevice {
  id: string;
  name: string;
  device_uid: string;
  platform: "android" | "ios" | "unknown";
  platform_label: string;
  app_version: string;
  is_active: boolean;
  is_online: boolean;
  last_seen_at: string | null;
  last_sync_at: string | null;
  revoked_at: string | null;
  created_at: string | null;
  paired_by_name: string;
}

export interface NuvviPayPairing {
  code: string;
  expires_at: string;
  expires_in_seconds: number;
  created_at: string | null;
}

export interface NuvviPayStats {
  today_count: number;
  today_total: number;
  nequi_today_count: number;
  nequi_today_total: number;
  daviplata_today_count: number;
  daviplata_today_total: number;
  total_count: number;
  total_amount: number;
  active_devices: number;
  online_devices: number;
}

export interface NuvviPayCompanyInfo {
  id: string;
  tenant_id: number | null;
  legal_name: string;
  trade_name: string;
  nit: string;
  verification_digit?: string;
  role?: string;
  role_label?: string;
}

export interface NuvviPayContext {
  company: NuvviPayCompanyInfo;
  subscription: NuvviPaySubscription;
  subscription_active: boolean;
  config: NuvviPayConfig;
  devices: NuvviPayDevice[];
  active_pairing: NuvviPayPairing | null;
  stats: NuvviPayStats;
  server_time: string;
  websocket_path: string;
}

export interface NuvviPayMovement {
  id: string;
  client_event_id: string;
  source: "nequi" | "daviplata";
  source_label: string;
  kind: "notification" | "sms" | "manual";
  kind_label: string;
  amount_cop: number;
  sender_name: string;
  title: string;
  body: string;
  raw_text: string;
  received_at: string;
  created_at: string;
  confidence: number;
  rule: string;
  reason: string;
  device_id: string | null;
  device_name: string;
  company_id: string;
}

export interface NuvviPayMovementsResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  has_next: boolean;
  has_previous: boolean;
  results: NuvviPayMovement[];
}

export type NuvviPaySocketEvent =
  | { event: "connection.ready"; company: NuvviPayCompanyInfo; config: NuvviPayConfig; subscription: NuvviPaySubscription; device: NuvviPayDevice | null; server_time: string }
  | { event: "pong"; server_time: string }
  | { event: "movement.created"; movement: NuvviPayMovement }
  | { event: "movement.ack"; client_request_id?: string; created: boolean; duplicated: boolean; movement: NuvviPayMovement }
  | { event: "config.updated"; config: NuvviPayConfig }
  | { event: "device.updated"; device: NuvviPayDevice }
  | { event: "device.heartbeat.ack"; device_id: string; server_time: string }
  | { event: "error"; code: string; detail?: string; subscription?: NuvviPaySubscription };

function companyHeaders(companyId: string) {
  return { "X-Company-ID": companyId };
}

export const nuvvipayApi = {
  async getContext(companyId: string): Promise<NuvviPayContext> {
    const { data } = await apiClient.get<NuvviPayContext>("/nuvvipay/context/", {
      headers: companyHeaders(companyId),
    });
    return data;
  },

  async updateConfig(companyId: string, payload: Partial<Pick<NuvviPayConfig, "is_active" | "capture_notifications" | "capture_sms" | "local_alerts_enabled">>): Promise<NuvviPayConfig> {
    const { data } = await apiClient.patch<NuvviPayConfig>("/nuvvipay/config/", payload, {
      headers: companyHeaders(companyId),
    });
    return data;
  },

  async createPairing(companyId: string): Promise<NuvviPayPairing> {
    const { data } = await apiClient.post<NuvviPayPairing>("/nuvvipay/pairing/", {}, {
      headers: companyHeaders(companyId),
    });
    return data;
  },

  async revokeDevice(companyId: string, deviceId: string): Promise<NuvviPayDevice> {
    const { data } = await apiClient.post<NuvviPayDevice>(
      `/nuvvipay/devices/${encodeURIComponent(deviceId)}/revoke/`,
      {},
      { headers: companyHeaders(companyId) },
    );
    return data;
  },

  async getMovements(
    companyId: string,
    params: {
      page?: number;
      page_size?: number;
      source?: string;
      kind?: string;
      search?: string;
      device_id?: string;
    } = {},
  ): Promise<NuvviPayMovementsResponse> {
    const { data } = await apiClient.get<NuvviPayMovementsResponse>("/nuvvipay/movements/", {
      headers: companyHeaders(companyId),
      params: {
        company_id: companyId,
        page: params.page || 1,
        page_size: params.page_size || 50,
        ...(params.source ? { source: params.source } : {}),
        ...(params.kind ? { kind: params.kind } : {}),
        ...(params.search ? { search: params.search } : {}),
        ...(params.device_id ? { device_id: params.device_id } : {}),
      },
    });
    return data;
  },
};

export function buildNuvviPayWebSocketUrl(companyId: string, token: string): string {
  const base = env.API_BASE_URL.replace(/\/+$/, "").replace(/^http/i, (match) => (match.toLowerCase() === "https" ? "wss" : "ws"));
  const params = new URLSearchParams({ token, company_id: companyId });
  return `${base}/ws/nuvvipay/?${params.toString()}`;
}

export async function refreshNuvviPayAccessToken(): Promise<string | null> {
  const refresh = localStorage.getItem("refresh_token");
  if (!refresh) return null;
  try {
    const { data } = await axios.post<{ access: string; refresh?: string }>(
      `${env.API_BASE_URL}${env.API_PREFIX}/auth/token/refresh/`,
      { refresh },
    );
    if (!data?.access) return null;
    localStorage.setItem("access_token", data.access);
    if (data.refresh) localStorage.setItem("refresh_token", data.refresh);
    return data.access;
  } catch {
    return null;
  }
}

export function formatNuvviPayCop(value: number | null | undefined): string {
  if (value === null || value === undefined) return "$ 0";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNuvviPayDate(value?: string | null, withTime = true): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
  }).format(date);
}

export function relativeTime(value?: string | null): string {
  if (!value) return "Sin actividad";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin actividad";
  const diff = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Hace instantes";
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Hace ${days} d`;
  return formatNuvviPayDate(value, false);
}
