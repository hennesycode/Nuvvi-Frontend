import axios from "axios";
import apiClient from "@/api/client";
import { env } from "@/config/env";

export interface NuvviPaySubscription {
  exists: boolean;
  id: number | null;
  status: string;
  status_label: string;
  plan_name: string;
  plan_type?: string;
  is_nuvvipay_only?: boolean;
  billing_cycle: string;
  current_period_start: string | null;
  current_period_end: string | null;
  auto_renew?: boolean;
  is_active: boolean;
  access_covered: boolean;
  limits?: {
    max_devices: number | null;
    max_notifications_per_month: number | null;
    used_devices: number;
    used_notifications_month: number;
  };
  features?: {
    voice_alerts: boolean;
    ios_shortcuts: boolean;
    api_access: boolean;
  };
  reason: string;
}

export interface NuvviPayConfig {
  is_active: boolean;
  capture_notifications: boolean;
  capture_sms: boolean;
  local_alerts_enabled: boolean;
  voice_id?: string;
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
  bancolombia_today_count: number;
  bancolombia_today_total: number;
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

export interface NuvviPayVoiceOption {
  id: string;
  name?: string;
  label: string;
  country?: string;
  locale: string;
  gender: string;
  description?: string;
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
  voices?: NuvviPayVoiceOption[];
  default_voice?: string;
}

export interface NuvviPayShortcutStatus {
  configured: boolean;
  token_prefix: string;
  token_last4: string;
  token_masked: string;
  created_at: string | null;
  last_used_at: string | null;
  ingest_url: string;
  connected: boolean;
  ios_devices: NuvviPayDevice[];
  supported_sources: Array<{ code: string; label: string }>;
}

export interface NuvviPayShortcutTokenResponse extends NuvviPayShortcutStatus {
  token: string;
  webhook_url: string;
  connection_webhook_url?: string;
  unified_notification_webhook_url?: string;
  notification_webhook_urls?: {
    nequi: string;
    daviplata: string;
    bancolombia: string;
  };
  sms_webhook_url?: string;
  header_name: string;
  sample_connection: Record<string, unknown>;
  sample_notification: Record<string, unknown>;
}

export interface NuvviPayMovement {
  id: string;
  client_event_id: string;
  source: "nequi" | "daviplata" | "bancolombia";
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
  voice_id?: string;
  voice_text?: string;
  voice_url?: string;
  voice_ttl_seconds?: number;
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

function companyParams(companyId: string) {
  return { company_id: companyId };
}

export const nuvvipayApi = {
  async getContext(companyId: string): Promise<NuvviPayContext> {
    const { data } = await apiClient.get<NuvviPayContext>("/nuvvipay/context/", {
      params: companyParams(companyId),
    });
    return data;
  },

  async updateConfig(
    companyId: string,
    payload: Partial<
      Pick<NuvviPayConfig, "is_active" | "capture_notifications" | "capture_sms" | "local_alerts_enabled" | "voice_id">
    >,
  ): Promise<NuvviPayConfig> {
    const { data } = await apiClient.patch<NuvviPayConfig>("/nuvvipay/config/", payload, {
      params: companyParams(companyId),
    });
    return data;
  },

  async getShortcutStatus(companyId: string): Promise<NuvviPayShortcutStatus> {
    const { data } = await apiClient.get<NuvviPayShortcutStatus>("/nuvvipay/shortcuts/token/", {
      params: companyParams(companyId),
    });
    return data;
  },

  async createShortcutToken(companyId: string): Promise<NuvviPayShortcutTokenResponse> {
    const { data } = await apiClient.post<NuvviPayShortcutTokenResponse>(
      "/nuvvipay/shortcuts/token/",
      {},
      { params: companyParams(companyId) },
    );
    return data;
  },

  async revokeShortcutToken(companyId: string): Promise<NuvviPayShortcutStatus> {
    const { data } = await apiClient.delete<NuvviPayShortcutStatus>("/nuvvipay/shortcuts/token/", {
      params: companyParams(companyId),
    });
    return data;
  },

  async revokeDevice(companyId: string, deviceId: string): Promise<NuvviPayDevice> {
    const { data } = await apiClient.post<NuvviPayDevice>(
      `/nuvvipay/devices/${encodeURIComponent(deviceId)}/revoke/`,
      {},
      { params: companyParams(companyId) },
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

  async getMovementVoiceBlob(companyId: string, movementId: string, voice?: string): Promise<Blob> {
    const { data } = await apiClient.get<Blob>(
      `/nuvvipay/movements/${encodeURIComponent(movementId)}/voice/`,
      {
        params: {
          company_id: companyId,
          ...(voice ? { voice } : {}),
        },
        responseType: "blob",
        timeout: 15000,
      },
    );
    return data;
  },

  async getVoicePreviewBlob(
    companyId: string,
    params: {
      voice?: string;
      amount_cop: number;
      source: string;
      device_name: string;
    },
  ): Promise<Blob> {
    const { data } = await apiClient.get<Blob>("/nuvvipay/voice/preview/", {
      params: {
        company_id: companyId,
        ...(params.voice ? { voice: params.voice } : {}),
        amount_cop: Math.max(1, Math.round(params.amount_cop)),
        source: params.source,
        device_name: params.device_name,
      },
      responseType: "blob",
      timeout: 15000,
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
