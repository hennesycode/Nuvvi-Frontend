import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Eye,
  EyeOff,
  Globe,
  History,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Slash,
  Trash2,
  Webhook,
} from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { inventoryApiError } from "@/pages/portal/inventoryValidation";

export interface WebhookEventCatalogItem {
  code: string;
  label: string;
  category: string;
}

export interface WebhookEndpointItem {
  id: number;
  name: string;
  url: string;
  events: string[];
  signing_secret_masked: string;
  status: "active" | "inactive" | "revoked";
  is_active: boolean;
  created_at: string;
  regenerated_at: string | null;
  revoked_at: string | null;
  last_delivered_at: string | null;
  last_status_code: number | null;
}

interface WebhookWithSecret extends WebhookEndpointItem {
  signing_secret: string;
}

interface WebhookDeliveryItem {
  id: number;
  event_id: string;
  event_type: string;
  status: "delivered" | "failed";
  http_status: number | null;
  latency_ms: number | null;
  response_excerpt: string;
  created_at: string;
}

const NAME_REGEX = /^[\w\s\-.áéíóúÁÉÍÓÚñÑ]{3,100}$/;

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  } catch {
    return value;
  }
}

function maskWithAsterisks(secret: string): string {
  if (!secret) return "****************";
  const visiblePrefix = secret.slice(0, 12);
  const maskedLen = Math.max(16, secret.length - visiblePrefix.length);
  return `${visiblePrefix}${"*".repeat(maskedLen)}`;
}

function validateHttpsUrl(raw: string): { valid: boolean; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, message: "Ingresa la URL destino que recibirá los eventos." };
  try {
    const parsed = new URL(trimmed);
    const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
      return { valid: false, message: "Por seguridad, la URL debe iniciar con https://." };
    }
    return { valid: true, message: "URL válida y segura." };
  } catch {
    return { valid: false, message: "Formato de URL inválido (ej. https://tuapp.com/webhooks/nuvvi)." };
  }
}

export function WebhooksPanel({
  companyId,
  canManage,
  eventFilter,
  introText,
}: {
  companyId: string;
  canManage: boolean;
  eventFilter?: (event: WebhookEventCatalogItem) => boolean;
  introText?: string;
}) {
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>(["*"]);
  const [touched, setTouched] = useState(false);

  const [revealOpen, setRevealOpen] = useState(false);
  const [confirmCopyOpen, setConfirmCopyOpen] = useState(false);
  const [revealedWebhook, setRevealedWebhook] = useState<WebhookWithSecret | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [historyWebhook, setHistoryWebhook] = useState<WebhookEndpointItem | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: "revoke" | "regenerate" | "delete";
    item: WebhookEndpointItem;
  } | null>(null);

  const webhooksQuery = useQuery({
    queryKey: ["company-webhooks", companyId],
    enabled: Boolean(companyId && canManage),
    queryFn: async () =>
      (
        await apiClient.get<{ results: WebhookEndpointItem[]; event_catalog: WebhookEventCatalogItem[] }>(
          "/api-keys/webhooks/",
          { params: { company_id: companyId } }
        )
      ).data,
  });

  const deliveriesQuery = useQuery({
    queryKey: ["company-webhook-deliveries", companyId, historyWebhook?.id],
    enabled: Boolean(companyId && historyWebhook?.id),
    queryFn: async () =>
      (
        await apiClient.get<{ results: WebhookDeliveryItem[] }>(
          `/api-keys/webhooks/${historyWebhook?.id}/deliveries/`,
          { params: { company_id: companyId } }
        )
      ).data.results,
  });

  const endpoints = useMemo(() => webhooksQuery.data?.results || [], [webhooksQuery.data?.results]);
  const eventCatalog = useMemo(() => {
    const catalog = webhooksQuery.data?.event_catalog || [];
    return eventFilter ? catalog.filter(eventFilter) : catalog;
  }, [webhooksQuery.data?.event_catalog, eventFilter]);

  const trimmedName = useMemo(() => name.replace(/\s+/g, " ").trim(), [name]);
  const nameCheck = useMemo(() => {
    if (!trimmedName) return { valid: false, message: "Asigna un nombre al webhook." };
    if (trimmedName.length < 3 || !NAME_REGEX.test(trimmedName)) {
      return { valid: false, message: "Mínimo 3 caracteres (letras, números, guiones o puntos)." };
    }
    if (endpoints.some((e) => e.name.toLowerCase() === trimmedName.toLowerCase())) {
      return { valid: false, message: "Ya existe un webhook con ese nombre." };
    }
    return { valid: true, message: "Nombre disponible." };
  }, [trimmedName, endpoints]);

  const urlCheck = useMemo(() => validateHttpsUrl(url), [url]);
  const formValid = nameCheck.valid && urlCheck.valid && selectedEvents.length > 0;

  const toggleEventCode = (code: string) => {
    if (code === "*") {
      setSelectedEvents((prev) => (prev.includes("*") ? [] : ["*"]));
      return;
    }
    setSelectedEvents((prev) => {
      const withoutAll = prev.filter((c) => c !== "*");
      return withoutAll.includes(code) ? withoutAll.filter((c) => c !== code) : [...withoutAll, code];
    });
  };

  const openRevealFlow = (payload: WebhookWithSecret) => {
    setRevealedWebhook(payload);
    setShowSecret(false);
    setCopiedSecret(false);
    setRevealOpen(true);
  };

  const copySecret = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      inventoryToast.error("No se pudo copiar", "Selecciona el secreto manualmente y presiona Ctrl+C.");
    }
  };

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<WebhookWithSecret>(
          "/api-keys/webhooks/",
          { name: trimmedName, url: url.trim(), events: selectedEvents },
          { params: { company_id: companyId } }
        )
      ).data,
    onSuccess: async (data) => {
      setCreateOpen(false);
      setName("");
      setUrl("");
      setSelectedEvents(["*"]);
      setTouched(false);
      await queryClient.invalidateQueries({ queryKey: ["company-webhooks", companyId] });
      openRevealFlow(data);
    },
    onError: (err: any) => {
      inventoryToast.error("No se pudo crear el Webhook", inventoryApiError(err?.response?.data));
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async (item: WebhookEndpointItem) =>
      (await apiClient.post<WebhookEndpointItem>(`/api-keys/webhooks/${item.id}/toggle/`, {}, { params: { company_id: companyId } })).data,
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ["company-webhooks", companyId] });
      inventoryToast.success(
        updated.is_active ? "Webhook activado" : "Webhook desactivado",
        `"${updated.name}" quedó ${updated.is_active ? "habilitado" : "pausado"}.`
      );
    },
    onError: (err: any) => inventoryToast.error("Error al cambiar estado", inventoryApiError(err?.response?.data)),
  });

  const testMutation = useMutation({
    mutationFn: async (item: WebhookEndpointItem) =>
      (
        await apiClient.post<{ endpoint: WebhookEndpointItem; delivery: WebhookDeliveryItem }>(
          `/api-keys/webhooks/${item.id}/test/`,
          {},
          { params: { company_id: companyId } }
        )
      ).data,
    onSuccess: async ({ delivery }) => {
      await queryClient.invalidateQueries({ queryKey: ["company-webhooks", companyId] });
      if (delivery.status === "delivered") {
        inventoryToast.success(
          "Webhook verificado en tiempo real",
          `HTTP ${delivery.http_status} · Latencia ${delivery.latency_ms ?? 0} ms.`
        );
      } else {
        inventoryToast.error(
          "Entrega de prueba fallida",
          `HTTP ${delivery.http_status ?? "sin respuesta"} · ${delivery.response_excerpt || "Revisa la URL destino."}`
        );
      }
    },
    onError: (err: any) => inventoryToast.error("No se pudo probar el Webhook", inventoryApiError(err?.response?.data)),
  });

  const revokeMutation = useMutation({
    mutationFn: async (item: WebhookEndpointItem) =>
      (await apiClient.post<WebhookEndpointItem>(`/api-keys/webhooks/${item.id}/revoke/`, {}, { params: { company_id: companyId } })).data,
    onSuccess: async (updated) => {
      setConfirmAction(null);
      await queryClient.invalidateQueries({ queryKey: ["company-webhooks", companyId] });
      inventoryToast.info("Webhook revocado", `"${updated.name}" quedó revocado.`);
    },
    onError: (err: any) => inventoryToast.error("No se pudo revocar", inventoryApiError(err?.response?.data)),
  });

  const regenerateMutation = useMutation({
    mutationFn: async (item: WebhookEndpointItem) =>
      (await apiClient.post<WebhookWithSecret>(`/api-keys/webhooks/${item.id}/regenerate/`, {}, { params: { company_id: companyId } })).data,
    onSuccess: async (data) => {
      setConfirmAction(null);
      await queryClient.invalidateQueries({ queryKey: ["company-webhooks", companyId] });
      openRevealFlow(data);
    },
    onError: (err: any) => inventoryToast.error("No se pudo rotar el secreto", inventoryApiError(err?.response?.data)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (item: WebhookEndpointItem) => {
      await apiClient.delete(`/api-keys/webhooks/${item.id}/`, { params: { company_id: companyId } });
      return item;
    },
    onSuccess: async (deleted) => {
      setConfirmAction(null);
      await queryClient.invalidateQueries({ queryKey: ["company-webhooks", companyId] });
      inventoryToast.success("Webhook eliminado", `Se eliminó "${deleted.name}".`);
    },
    onError: (err: any) => inventoryToast.error("No se pudo eliminar", inventoryApiError(err?.response?.data)),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5F0FA] bg-[#F8FCFF] p-4">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-[#246FC1] ring-1 ring-[#D9ECFA]">
            <Activity size={18} />
          </div>
          <div>
            <p className="text-xs font-extrabold text-[#102F4B]">Eventos en tiempo real firmados con HMAC-SHA256</p>
            <p className="mt-0.5 text-[11px] text-[#526E85]">
              {introText ?? "Recibe notificaciones instantáneas cuando se validen o rechacen facturas, notas, ventas POS, RADIAN o se agote el cupo."}
              {" "}Cada petición incluye la cabecera <code className="font-mono font-bold text-[#102F4B]">X-Nuvvi-Signature</code>.
            </p>
          </div>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setName("");
              setUrl("");
              setSelectedEvents(["*"]);
              setTouched(false);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1F5FA8]"
          >
            <Plus size={14} />
            Nuevo Webhook
          </button>
        )}
      </div>

      {webhooksQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#EEF6FC] bg-[#F8FCFF] py-10 text-xs font-semibold text-[#526E85]">
          <Loader2 size={16} className="animate-spin text-[#246FC1]" />
          Cargando webhooks...
        </div>
      ) : endpoints.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBE0F4] bg-[#F8FCFF] px-6 py-10 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-white text-[#246FC1] shadow-sm ring-1 ring-[#D9ECFA]">
            <Webhook size={22} />
          </div>
          <h3 className="text-sm font-extrabold text-[#102F4B]">Sin webhooks configurados</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#526E85]">
            Conecta un endpoint HTTPS para recibir eventos en tiempo real con firma criptográfica HMAC-SHA256 y monitoreo de entregas.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1F5FA8]"
            >
              <Plus size={14} />
              Configurar primer Webhook
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {endpoints.map((item) => {
            const isRevoked = item.status === "revoked";
            const isActive = item.is_active && !isRevoked;
            const statusBadge = isRevoked
              ? { label: "Revocado", cls: "border-[#F3C5CE] bg-[#FDEEEF] text-[#9B2C3F]" }
              : isActive
                ? { label: "Activo", cls: "border-[#BFE6D7] bg-[#ECF9F3] text-[#147A5A]" }
                : { label: "Pausado", cls: "border-[#D9ECFA] bg-[#F4F9FD] text-[#526E85]" };

            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-4 transition ${
                  isRevoked ? "border-[#F3D7DC] bg-[#FFF9FA]" : "border-[#D9ECFA] bg-white hover:border-[#B5D6F2]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-[#102F4B]">{item.name}</h3>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.cls}`}>
                        {statusBadge.label}
                      </span>
                      {item.last_status_code != null && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.last_status_code >= 200 && item.last_status_code < 300
                              ? "bg-[#ECF9F3] text-[#147A5A]"
                              : "bg-[#FDEEEF] text-[#9B2C3F]"
                          }`}
                        >
                          Último HTTP {item.last_status_code}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 truncate font-mono text-xs text-[#246FC1]">
                      <Globe size={12} className="shrink-0" />
                      {item.url}
                    </p>
                    <p className="mt-1 text-[11px] text-[#526E85]">
                      Creado: <strong className="text-[#102F4B]">{formatDate(item.created_at)}</strong>
                      {item.last_delivered_at && (
                        <>
                          {" · "}Última entrega: <strong>{formatDate(item.last_delivered_at)}</strong>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isActive}
                      disabled={isRevoked || toggleMutation.isPending}
                      onClick={() => toggleMutation.mutate(item)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                        isActive
                          ? "border-[#BFE6D7] bg-[#ECF9F3] text-[#147A5A]"
                          : "border-[#D9ECFA] bg-white text-[#526E85]"
                      }`}
                    >
                      <span
                        className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                          isActive ? "bg-[#178C68]" : "bg-[#B8C7D6]"
                        }`}
                      >
                        <span
                          className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                            isActive ? "translate-x-3.5" : "translate-x-0.5"
                          }`}
                        />
                      </span>
                      {isActive ? "Activo" : "Pausado"}
                    </button>

                    <button
                      type="button"
                      disabled={isRevoked || testMutation.isPending}
                      onClick={() => testMutation.mutate(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF] disabled:opacity-50"
                    >
                      <Send size={12} />
                      Probar
                    </button>

                    <button
                      type="button"
                      onClick={() => setHistoryWebhook(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-bold text-[#102F4B] hover:bg-[#F1F8FF]"
                    >
                      <History size={12} />
                      Entregas
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmAction({ type: "regenerate", item })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
                    >
                      <RefreshCw size={12} />
                      {isRevoked ? "Restablecer" : "Nuevo secreto"}
                    </button>

                    {!isRevoked && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: "revoke", item })}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#F5DFB0] bg-[#FFF8EA] px-2.5 py-1.5 text-xs font-bold text-[#8A5A12] hover:bg-[#FDEFD1]"
                        title="Revocar Webhook"
                      >
                        <Slash size={12} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setConfirmAction({ type: "delete", item })}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#F3C5CE] bg-white px-2.5 py-1.5 text-xs font-bold text-[#9B2C3F] hover:bg-[#FDEEEF]"
                      title="Eliminar Webhook"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF6FC] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(item.events || []).map((ev) => (
                      <span
                        key={ev}
                        className="rounded-lg bg-[#F1F8FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#246FC1]"
                      >
                        {ev}
                      </span>
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#526E85]">
                    <Lock size={11} />
                    {item.signing_secret_masked}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal crear Webhook */}
      <Modal
        open={createOpen}
        onClose={() => !createMutation.isPending && setCreateOpen(false)}
        title="Configurar nuevo Webhook"
        description="Envía eventos firmados en tiempo real hacia tu plataforma externa."
        icon={<Webhook size={20} />}
        size="md"
        busy={createMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={createMutation.isPending}
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#246FC1]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!formValid || createMutation.isPending}
              onClick={() => createMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50"
            >
              {createMutation.isPending && <Loader2 size={14} className="animate-spin" />}
              Crear Webhook
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="wh-name" className="text-xs font-bold text-[#102F4B]">Nombre del Webhook</label>
            <input
              id="wh-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setTouched(true);
              }}
              placeholder="Ej. ERP Producción, Sincronizador Contable"
              className="mt-1 h-10 w-full rounded-xl border border-[#D9ECFA] px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]"
            />
            {touched && (
              <p className={`mt-1 flex items-center gap-1 text-xs font-semibold ${nameCheck.valid ? "text-[#147A5A]" : "text-[#DC2626]"}`}>
                {nameCheck.valid ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                {nameCheck.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="wh-url" className="text-xs font-bold text-[#102F4B]">URL destino (HTTPS)</label>
            <input
              id="wh-url"
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setTouched(true);
              }}
              placeholder="https://api.tuempresa.com/webhooks/nuvvi"
              className="mt-1 h-10 w-full rounded-xl border border-[#D9ECFA] px-3 font-mono text-xs text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]"
            />
            {touched && (
              <p className={`mt-1 flex items-center gap-1 text-xs font-semibold ${urlCheck.valid ? "text-[#147A5A]" : "text-[#DC2626]"}`}>
                {urlCheck.valid ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                {urlCheck.message}
              </p>
            )}
          </div>

          <div>
            <p className="text-xs font-bold text-[#102F4B]">Patrones y eventos en tiempo real</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {eventCatalog.map((evt) => {
                const checked = selectedEvents.includes(evt.code);
                return (
                  <button
                    key={evt.code}
                    type="button"
                    onClick={() => toggleEventCode(evt.code)}
                    className={`flex items-start gap-2 rounded-xl border p-2.5 text-left text-xs transition ${
                      checked
                        ? "border-[#246FC1] bg-[#F1F8FF] text-[#102F4B]"
                        : "border-[#E5F0FA] bg-white text-[#526E85] hover:border-[#B5D6F2]"
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border ${
                        checked ? "border-[#246FC1] bg-[#246FC1] text-white" : "border-[#B8C7D6] bg-white"
                      }`}
                    >
                      {checked && <Check size={11} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-bold">{evt.label}</span>
                      <span className="block font-mono text-[10px] text-[#526E85]">{evt.code}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal revelación única del Signing Secret */}
      <Modal
        open={revealOpen && Boolean(revealedWebhook)}
        onClose={() => setConfirmCopyOpen(true)}
        title="¡Webhook configurado!"
        description={revealedWebhook ? `Endpoint: ${revealedWebhook.name}` : undefined}
        icon={<ShieldCheck size={20} />}
        size="md"
        busy
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setConfirmCopyOpen(true)}
              className="rounded-xl bg-[#246FC1] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1F5FA8]"
            >
              Aceptar
            </button>
          </div>
        }
      >
        {revealedWebhook && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="font-extrabold">Copia tu Signing Secret ahora porque no lo volverás a ver</p>
                <p className="mt-0.5">
                  Úsalo en tu servidor para validar la firma <code className="font-mono font-bold">X-Nuvvi-Signature</code> (HMAC-SHA256) y garantizar que cada evento proviene de NUVVI.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-red-200 bg-red-50/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#9B2C3F]">
                  Webhook Signing Secret (Única vez)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B] hover:bg-[#F1F8FF]"
                  >
                    {showSecret ? <EyeOff size={13} /> : <Eye size={13} />}
                    {showSecret ? "Ocultar" : "Ver secreto"}
                  </button>
                  <button
                    type="button"
                    onClick={() => copySecret(revealedWebhook.signing_secret)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#246FC1] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1F5FA8]"
                  >
                    {copiedSecret ? <Check size={12} /> : <Copy size={12} />}
                    {copiedSecret ? "¡Copiado!" : "Copiar"}
                  </button>
                </div>
              </div>
              <p className="mt-1.5 break-all rounded-xl border border-red-200 bg-white px-3 py-2.5 font-mono text-xs font-bold text-[#102F4B] select-all">
                {showSecret ? revealedWebhook.signing_secret : maskWithAsterisks(revealedWebhook.signing_secret)}
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal confirmación de copia */}
      <Modal
        open={confirmCopyOpen}
        onClose={() => setConfirmCopyOpen(false)}
        title="¿Confirmas que ya copiaste el Signing Secret?"
        icon={<AlertTriangle size={20} />}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmCopyOpen(false)}
              className="rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#246FC1]"
            >
              No, volver
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmCopyOpen(false);
                setRevealOpen(false);
                setRevealedWebhook(null);
                setShowSecret(false);
                inventoryToast.success("Webhook guardado", "El endpoint quedó activo y listo para emitir eventos.");
              }}
              className="rounded-xl bg-[#178C68] px-4 py-2 text-xs font-bold text-white hover:bg-[#137456]"
            >
              Sí, ya lo copié
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#39566F]">
          Una vez confirmes, el secreto de firma quedará bloqueado. Si lo pierdes, podrás generar uno nuevo desde la tarjeta del Webhook.
        </p>
      </Modal>

      {/* Modal historial de entregas */}
      <Modal
        open={Boolean(historyWebhook)}
        onClose={() => setHistoryWebhook(null)}
        title={historyWebhook ? `Entregas recientes · ${historyWebhook.name}` : "Entregas"}
        size="lg"
      >
        {deliveriesQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#526E85]">
            <Loader2 size={16} className="animate-spin text-[#246FC1]" />
            Cargando entregas...
          </div>
        ) : !(deliveriesQuery.data || []).length ? (
          <p className="py-8 text-center text-xs text-[#526E85]">
            Aún no hay entregas registradas. Usa el botón <strong>Probar</strong> para verificar conectividad y firma en tiempo real.
          </p>
        ) : (
          <div className="space-y-2">
            {(deliveriesQuery.data || []).map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] px-3.5 py-2.5 text-xs">
                <div>
                  <span className="font-mono font-bold text-[#102F4B]">{d.event_type}</span>
                  <span className="ml-2 text-[11px] text-[#526E85]">{formatDate(d.created_at)}</span>
                </div>
                <div className="flex items-center gap-2">
                  {d.latency_ms != null && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#526E85]">
                      <Clock3 size={11} />
                      {d.latency_ms} ms
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      d.status === "delivered" ? "bg-[#ECF9F3] text-[#147A5A]" : "bg-[#FDEEEF] text-[#9B2C3F]"
                    }`}
                  >
                    {d.status === "delivered" ? `HTTP ${d.http_status}` : `Error ${d.http_status ?? ""}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Modal confirmar acción */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={
          confirmAction?.type === "revoke"
            ? "Revocar Webhook"
            : confirmAction?.type === "regenerate"
              ? "Generar nuevo Signing Secret"
              : "Eliminar Webhook"
        }
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#246FC1]"
            >
              Cancelar
            </button>
            {confirmAction?.type === "revoke" && (
              <button
                type="button"
                disabled={revokeMutation.isPending}
                onClick={() => revokeMutation.mutate(confirmAction.item)}
                className="rounded-xl bg-[#D97706] px-4 py-2 text-xs font-bold text-white"
              >
                Sí, revocar
              </button>
            )}
            {confirmAction?.type === "regenerate" && (
              <button
                type="button"
                disabled={regenerateMutation.isPending}
                onClick={() => regenerateMutation.mutate(confirmAction.item)}
                className="rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white"
              >
                Generar nuevo secreto
              </button>
            )}
            {confirmAction?.type === "delete" && (
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(confirmAction.item)}
                className="rounded-xl bg-[#9B2C3F] px-4 py-2 text-xs font-bold text-white"
              >
                Sí, eliminar
              </button>
            )}
          </div>
        }
      >
        <p className="text-sm text-[#39566F]">
          {confirmAction?.type === "revoke" && `El Webhook "${confirmAction.item.name}" dejará de recibir eventos inmediatamente.`}
          {confirmAction?.type === "regenerate" && `Se generará un nuevo secreto HMAC-SHA256 para "${confirmAction.item.name}". El anterior dejará de ser válido.`}
          {confirmAction?.type === "delete" && `¿Seguro que deseas eliminar permanentemente "${confirmAction.item.name}"?`}
        </p>
      </Modal>
    </div>
  );
}
