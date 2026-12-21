import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Infinity as InfinityIcon,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Slash,
  Trash2,
  Webhook,
} from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { inventoryApiError } from "@/pages/portal/inventoryValidation";
import { WebhooksPanel, type WebhookEventCatalogItem } from "./WebhooksPanel";

export interface ApiKeyItem {
  id: number;
  name: string;
  public_key: string;
  secret_masked: string;
  status: "active" | "inactive" | "revoked";
  is_active: boolean;
  created_at: string;
  regenerated_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  expires_at: null;
  created_by_name?: string | null;
}

interface ApiKeyWithSecret extends ApiKeyItem {
  secret_key: string;
}

interface ApiKeysSectionProps {
  companyId: string;
  canManage: boolean;
  companyName?: string;
  sectionBadge?: string;
  title?: string;
  description?: ReactNode;
  docsLink?: string | null;
  webhookEventFilter?: (event: WebhookEventCatalogItem) => boolean;
  webhookIntroText?: string;
}

const NAME_REGEX = /^[\w\s\-.áéíóúÁÉÍÓÚñÑ]{3,100}$/;

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("es-CO", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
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

export function ApiKeysSection({
  companyId,
  canManage,
  companyName,
  sectionBadge = "Sección 2 · Integración API",
  title = "Conecta tu software · API Keys y Webhooks",
  description,
  docsLink = "/facturacion/api/documentacion",
  webhookEventFilter,
  webhookIntroText,
}: ApiKeysSectionProps) {
  const queryClient = useQueryClient();
  const [sectionTab, setSectionTab] = useState<"keys" | "webhooks">("keys");

  const [createOpen, setCreateOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);

  const [revealOpen, setRevealOpen] = useState(false);
  const [confirmCopyOpen, setConfirmCopyOpen] = useState(false);
  const [revealedKey, setRevealedKey] = useState<ApiKeyWithSecret | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [copiedField, setCopiedField] = useState<"public" | "secret" | "both" | number | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    type: "revoke" | "regenerate" | "delete";
    item: ApiKeyItem;
  } | null>(null);

  const keysQuery = useQuery({
    queryKey: ["company-api-keys", companyId],
    enabled: Boolean(companyId && canManage),
    queryFn: async () =>
      (await apiClient.get<{ results: ApiKeyItem[] }>("/api-keys/", { params: { company_id: companyId } })).data.results,
  });

  const trimmedName = useMemo(() => keyName.replace(/\s+/g, " ").trim(), [keyName]);
  const nameValidation = useMemo(() => {
    if (!trimmedName) return { valid: false, message: "Ingresa un nombre para identificar la conexión." };
    if (trimmedName.length < 3) return { valid: false, message: "Debe tener al menos 3 caracteres." };
    if (trimmedName.length > 100) return { valid: false, message: "No puede superar los 100 caracteres." };
    if (!NAME_REGEX.test(trimmedName)) {
      return { valid: false, message: "Usa solo letras, números, espacios, guiones o puntos." };
    }
    const duplicate = (keysQuery.data || []).some((k) => k.name.toLowerCase() === trimmedName.toLowerCase());
    if (duplicate) return { valid: false, message: "Ya existe una API Key con este nombre en la empresa." };
    return { valid: true, message: "Nombre válido y disponible." };
  }, [trimmedName, keysQuery.data]);

  const copyText = async (text: string, field: "public" | "secret" | "both" | number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
    } catch {
      inventoryToast.error("No se pudo copiar", "Selecciona el texto manualmente y presiona Ctrl+C.");
    }
  };

  const openRevealFlow = (payload: ApiKeyWithSecret) => {
    setRevealedKey(payload);
    setShowSecret(false);
    setCopiedField(null);
    setRevealOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<ApiKeyWithSecret>(
          "/api-keys/",
          { name: trimmedName },
          { params: { company_id: companyId } }
        )
      ).data,
    onSuccess: async (data) => {
      setCreateOpen(false);
      setKeyName("");
      setNameTouched(false);
      await queryClient.invalidateQueries({ queryKey: ["company-api-keys", companyId] });
      openRevealFlow(data);
    },
    onError: (err: any) => {
      inventoryToast.error("No se pudo crear la API Key", inventoryApiError(err?.response?.data) || "Verifica el nombre.");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async (item: ApiKeyItem) =>
      (await apiClient.post<ApiKeyItem>(`/api-keys/${item.id}/toggle/`, {}, { params: { company_id: companyId } })).data,
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ["company-api-keys", companyId] });
      inventoryToast.success(
        updated.is_active ? "API Key activada" : "API Key desactivada",
        `La conexión "${updated.name}" quedó ${updated.is_active ? "habilitada" : "apagada"}.`
      );
    },
    onError: (err: any) => {
      inventoryToast.error("No se pudo cambiar el estado", inventoryApiError(err?.response?.data));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (item: ApiKeyItem) =>
      (await apiClient.post<ApiKeyItem>(`/api-keys/${item.id}/revoke/`, {}, { params: { company_id: companyId } })).data,
    onSuccess: async (updated) => {
      setConfirmAction(null);
      await queryClient.invalidateQueries({ queryKey: ["company-api-keys", companyId] });
      inventoryToast.info("API Key revocada", `"${updated.name}" quedó revocada. Puedes generar una nueva clave cuando lo necesites.`);
    },
    onError: (err: any) => {
      inventoryToast.error("No se pudo revocar", inventoryApiError(err?.response?.data));
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: async (item: ApiKeyItem) =>
      (
        await apiClient.post<ApiKeyWithSecret>(
          `/api-keys/${item.id}/regenerate/`,
          {},
          { params: { company_id: companyId } }
        )
      ).data,
    onSuccess: async (data) => {
      setConfirmAction(null);
      await queryClient.invalidateQueries({ queryKey: ["company-api-keys", companyId] });
      openRevealFlow(data);
    },
    onError: (err: any) => {
      inventoryToast.error("No se pudo generar la nueva clave", inventoryApiError(err?.response?.data));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (item: ApiKeyItem) => {
      await apiClient.delete(`/api-keys/${item.id}/`, { params: { company_id: companyId } });
      return item;
    },
    onSuccess: async (deleted) => {
      setConfirmAction(null);
      await queryClient.invalidateQueries({ queryKey: ["company-api-keys", companyId] });
      inventoryToast.success("API Key eliminada", `Se eliminó permanentemente "${deleted.name}".`);
    },
    onError: (err: any) => {
      inventoryToast.error("No se pudo eliminar", inventoryApiError(err?.response?.data));
    },
  });

  const keys = keysQuery.data || [];

  return (
    <section
      id="api-keys-section"
      aria-labelledby="api-keys-heading"
      className="rounded-3xl border border-[#CFE3F5] bg-white p-5 shadow-[0_10px_30px_rgba(16,47,75,0.05)] sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EEF6FC] pb-5">
        <div className="flex items-start gap-3.5">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#102F4B] to-[#246FC1] text-white shadow-sm">
            <KeyRound size={22} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#246FC1]">
                {sectionBadge}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#BFE6D7] bg-[#ECF9F3] px-2.5 py-0.5 text-[11px] font-bold text-[#147A5A]">
                <InfinityIcon size={12} />
                Sin vencimiento · Permanente
              </span>
            </div>
            <h2 id="api-keys-heading" className="mt-1.5 text-xl font-extrabold tracking-tight text-[#102F4B]">
              {title}
            </h2>
            {description !== undefined ? (
              description
            ) : (
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-[#526E85]">
                Genera credenciales seguras (<strong className="text-[#102F4B]">API Key Public</strong> y{" "}
                <strong className="text-[#102F4B]">API Key Secret</strong>) y configura <strong className="text-[#102F4B]">Webhooks</strong> firmados con HMAC-SHA256 para conectar {companyName || "tu empresa"} en tiempo real.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {docsLink && (
            <Link
              to={docsLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2.5 text-xs font-bold text-[#102F4B] transition hover:bg-[#F1F8FF]"
            >
              <BookOpen size={14} className="text-[#246FC1]" />
              Documentación API
            </Link>
          )}
          {canManage && sectionTab === "keys" && (
            <button
              type="button"
              onClick={() => {
                setKeyName("");
                setNameTouched(false);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#1F5FA8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
            >
              <Plus size={15} />
              Generar nueva API Key
            </button>
          )}
        </div>
      </div>

      {canManage && (
        <div role="tablist" className="mt-4 inline-flex gap-1 rounded-2xl border border-[#D9ECFA] bg-[#F4F9FD] p-1">
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === "keys"}
            onClick={() => setSectionTab("keys")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              sectionTab === "keys" ? "bg-white text-[#246FC1] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]"
            }`}
          >
            <KeyRound size={14} />
            API Keys (Public &amp; Secret)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === "webhooks"}
            onClick={() => setSectionTab("webhooks")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              sectionTab === "webhooks" ? "bg-white text-[#246FC1] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]"
            }`}
          >
            <Webhook size={14} />
            Webhooks en tiempo real
          </button>
        </div>
      )}

      {!canManage ? (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[#F5DFB0] bg-[#FFF8EA] p-4 text-xs text-[#7D5508]">
          <ShieldAlert size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-extrabold">Acceso restringido al administrador principal</p>
            <p className="mt-0.5">
              Solo el usuario propietario o administrador principal de la empresa puede crear, activar, revocar o restablecer API Keys y Webhooks.
            </p>
          </div>
        </div>
      ) : sectionTab === "webhooks" ? (
        <div className="mt-5">
          <WebhooksPanel
            companyId={companyId}
            canManage={canManage}
            eventFilter={webhookEventFilter}
            introText={webhookIntroText}
          />
        </div>
      ) : keysQuery.isLoading ? (
        <div className="mt-5 flex items-center justify-center gap-2 rounded-2xl border border-[#EEF6FC] bg-[#F8FCFF] py-10 text-xs font-semibold text-[#526E85]">
          <Loader2 size={16} className="animate-spin text-[#246FC1]" />
          Cargando conexiones API...
        </div>
      ) : keys.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-[#CBE0F4] bg-[#F8FCFF] px-6 py-10 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-white text-[#246FC1] shadow-sm ring-1 ring-[#D9ECFA]">
            <KeyRound size={22} />
          </div>
          <h3 className="text-sm font-extrabold text-[#102F4B]">Aún no has creado ninguna API Key</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#526E85]">
            Crea tu primera conexión API asignándole un nombre. Recibirás tu clave pública y tu clave secreta cifrada una única vez.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1F5FA8]"
          >
            <Plus size={14} />
            Crear mi primera API Key
          </button>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {keys.map((item) => {
            const isRevoked = item.status === "revoked";
            const isActive = item.is_active && !isRevoked;
            const statusBadge = isRevoked
              ? { label: "Revocada", cls: "border-[#F3C5CE] bg-[#FDEEEF] text-[#9B2C3F]" }
              : isActive
                ? { label: "Activa", cls: "border-[#BFE6D7] bg-[#ECF9F3] text-[#147A5A]" }
                : { label: "Desactivada", cls: "border-[#D9ECFA] bg-[#F4F9FD] text-[#526E85]" };

            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-4 transition ${
                  isRevoked
                    ? "border-[#F3D7DC] bg-[#FFF9FA]"
                    : isActive
                      ? "border-[#D9ECFA] bg-white hover:border-[#B5D6F2]"
                      : "border-[#E3ECF4] bg-[#FAFCFE]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-[#102F4B]">{item.name}</h3>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.cls}`}>
                        {statusBadge.label}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#246FC1]">
                        <InfinityIcon size={11} />
                        Permanente
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#526E85]">
                      Generada el <strong className="text-[#102F4B]">{formatDate(item.created_at)}</strong>
                      {item.regenerated_at && (
                        <>
                          {" · "}Última rotación: <strong className="text-[#102F4B]">{formatDate(item.regenerated_at)}</strong>
                        </>
                      )}
                      {item.revoked_at && (
                        <>
                          {" · "}Revocada: <strong className="text-[#9B2C3F]">{formatDate(item.revoked_at)}</strong>
                        </>
                      )}
                      {item.last_used_at && (
                        <>
                          {" · "}Último uso: <strong>{formatDate(item.last_used_at)}</strong>
                        </>
                      )}
                    </p>
                  </div>

                  {/* Acciones rápidas */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isActive}
                      disabled={isRevoked || toggleMutation.isPending}
                      onClick={() => toggleMutation.mutate(item)}
                      title={
                        isRevoked
                          ? "API Key revocada: genera una nueva clave para habilitarla"
                          : isActive
                            ? "Apagar API Key"
                            : "Encender API Key"
                      }
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        isActive
                          ? "border-[#BFE6D7] bg-[#ECF9F3] text-[#147A5A] hover:bg-[#DCF3EA]"
                          : "border-[#D9ECFA] bg-white text-[#526E85] hover:bg-[#F4F9FD]"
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
                      {isActive ? "Encendida" : "Apagada"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmAction({ type: "regenerate", item })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
                    >
                      <RefreshCw size={13} />
                      {isRevoked ? "Restablecer clave" : "Generar nueva clave"}
                    </button>

                    {!isRevoked && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: "revoke", item })}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5DFB0] bg-[#FFF8EA] px-3 py-1.5 text-xs font-bold text-[#8A5A12] hover:bg-[#FDEFD1]"
                      >
                        <Slash size={13} />
                        Revocar
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setConfirmAction({ type: "delete", item })}
                      aria-label={`Eliminar ${item.name}`}
                      title="Eliminar API Key"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#F3C5CE] bg-white px-2.5 py-1.5 text-xs font-bold text-[#9B2C3F] hover:bg-[#FDEEEF]"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Credenciales: Public + Secret bloqueada */}
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#526E85]">API Key Public</p>
                      <p className="truncate font-mono text-xs font-semibold text-[#102F4B] select-all">{item.public_key}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(item.public_key, item.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
                    >
                      {copiedField === item.id ? <Check size={12} /> : <Copy size={12} />}
                      {copiedField === item.id ? "Copiada" : "Copiar"}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#526E85]">API Key Secret</p>
                      <p className="truncate font-mono text-xs font-semibold text-[#526E85]">{item.secret_masked}</p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#EEF6FC] px-2 py-1 text-[10px] font-bold text-[#526E85]">
                      <Lock size={11} />
                      Bloqueada
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal 1: Solicitar nombre con validación en tiempo real */}
      <Modal
        open={createOpen}
        onClose={() => !createMutation.isPending && setCreateOpen(false)}
        title="Generar nueva API Key"
        description="Asigna un nombre descriptivo para identificar esta conexión externa."
        icon={<KeyRound size={20} />}
        size="sm"
        busy={createMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={createMutation.isPending}
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!nameValidation.valid || createMutation.isPending}
              onClick={() => createMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50"
            >
              {createMutation.isPending && <Loader2 size={14} className="animate-spin" />}
              Generar API Key
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="api-key-name" className="text-xs font-bold text-[#102F4B]">
                Nombre de la API Key
              </label>
              <span className="text-[11px] font-semibold text-[#526E85]">{trimmedName.length}/100</span>
            </div>
            <input
              id="api-key-name"
              type="text"
              value={keyName}
              onChange={(e) => {
                setKeyName(e.target.value);
                if (!nameTouched) setNameTouched(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && nameValidation.valid && !createMutation.isPending) {
                  e.preventDefault();
                  createMutation.mutate();
                }
              }}
              placeholder="Ej. ERP Principal, Tienda Web, POS Sucursal"
              maxLength={100}
              className={`mt-1.5 h-11 w-full rounded-xl border bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 ${
                nameTouched
                  ? nameValidation.valid
                    ? "border-[#178C68] focus-visible:outline-[#178C68]"
                    : "border-[#DC2626] focus-visible:outline-[#DC2626]"
                  : "border-[#D9ECFA] focus-visible:outline-[#246FC1]"
              }`}
            />
            {nameTouched && (
              <p
                className={`mt-1.5 flex items-center gap-1.5 text-xs font-semibold ${
                  nameValidation.valid ? "text-[#147A5A]" : "text-[#DC2626]"
                }`}
              >
                {nameValidation.valid ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                {nameValidation.message}
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 text-xs text-[#526E85]">
            <p className="font-bold text-[#102F4B]">¿Qué se generará?</p>
            <ul className="mt-1 space-y-1">
              <li>• Una <strong>API Key Public</strong> para identificar tu integración.</li>
              <li>• Una <strong>API Key Secret</strong> cifrada (solo visible una única vez).</li>
              <li>• Vigencia <strong>permanente</strong> (no expira automáticamente).</li>
            </ul>
          </div>
        </div>
      </Modal>

      {/* Modal 2: Revelación única de Public + Secret */}
      <Modal
        open={revealOpen && Boolean(revealedKey)}
        onClose={() => setConfirmCopyOpen(true)}
        title="¡Tu API Key está lista!"
        description={revealedKey ? `Conexión: ${revealedKey.name}` : undefined}
        icon={<ShieldCheck size={20} />}
        size="md"
        busy
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (!revealedKey) return;
                copyText(
                  `API Key Public: ${revealedKey.public_key}\nAPI Key Secret: ${revealedKey.secret_key}`,
                  "both"
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
            >
              {copiedField === "both" ? <Check size={14} /> : <Copy size={14} />}
              {copiedField === "both" ? "¡Ambas copiadas!" : "Copiar ambas claves"}
            </button>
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
        {revealedKey && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="font-extrabold">Por favor, copia tu API Key Secret ahora</p>
                <p className="mt-0.5">
                  Por seguridad, esta clave secreta se cifra en nuestro servidor y <strong>no la vas a poder volver a ver</strong> después de cerrar esta ventana.
                </p>
              </div>
            </div>

            {/* Public Key */}
            <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#526E85]">
                  API Key Public (Clave pública)
                </span>
                <button
                  type="button"
                  onClick={() => copyText(revealedKey.public_key, "public")}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
                >
                  {copiedField === "public" ? <Check size={12} /> : <Copy size={12} />}
                  {copiedField === "public" ? "Copiada" : "Copiar"}
                </button>
              </div>
              <p className="mt-1.5 break-all rounded-xl border border-[#E5F0FA] bg-white px-3 py-2 font-mono text-xs font-bold text-[#102F4B] select-all">
                {revealedKey.public_key}
              </p>
            </div>

            {/* Secret Key con ojito y asteriscos */}
            <div className="rounded-2xl border border-red-200 bg-red-50/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#9B2C3F]">
                  API Key Secret (Clave privada · Única vez)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B] hover:bg-[#F1F8FF]"
                    aria-label={showSecret ? "Ocultar clave secreta" : "Mostrar clave secreta"}
                  >
                    {showSecret ? <EyeOff size={13} /> : <Eye size={13} />}
                    {showSecret ? "Ocultar" : "Ver clave"}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(revealedKey.secret_key, "secret")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#246FC1] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1F5FA8]"
                  >
                    {copiedField === "secret" ? <Check size={12} /> : <Copy size={12} />}
                    {copiedField === "secret" ? "¡Copiada!" : "Copiar"}
                  </button>
                </div>
              </div>
              <p className="mt-1.5 break-all rounded-xl border border-red-200 bg-white px-3 py-2.5 font-mono text-xs font-bold text-[#102F4B] select-all">
                {showSecret ? revealedKey.secret_key : maskWithAsterisks(revealedKey.secret_key)}
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal 3: Confirmación de que ya copió la API */}
      <Modal
        open={confirmCopyOpen}
        onClose={() => setConfirmCopyOpen(false)}
        title="¿Confirmas que ya copiaste tu API Key?"
        icon={<AlertTriangle size={20} />}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmCopyOpen(false)}
              className="rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
            >
              No, volver
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmCopyOpen(false);
                setRevealOpen(false);
                setRevealedKey(null);
                setShowSecret(false);
                inventoryToast.success("API Key guardada", "La clave quedó habilitada y protegida en tu lista.");
              }}
              className="rounded-xl bg-[#178C68] px-4 py-2 text-xs font-bold text-white hover:bg-[#137456]"
            >
              Sí, ya la copié
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[#39566F]">
          ¿Estás seguro? Una vez confirmes, la <strong>API Key Secret</strong> quedará bloqueada y no podrás volver a visualizarla. Si la extravías, tendrás que generar una nueva clave.
        </p>
      </Modal>

      {/* Modal de confirmación para Revocar / Regenerar / Eliminar */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={() =>
          !revokeMutation.isPending &&
          !regenerateMutation.isPending &&
          !deleteMutation.isPending &&
          setConfirmAction(null)
        }
        title={
          confirmAction?.type === "revoke"
            ? "Revocar API Key"
            : confirmAction?.type === "regenerate"
              ? confirmAction.item.status === "revoked"
                ? "Restablecer API Key"
                : "Generar nueva clave secreta"
              : "Eliminar API Key"
        }
        size="sm"
        busy={revokeMutation.isPending || regenerateMutation.isPending || deleteMutation.isPending}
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
                className="rounded-xl bg-[#D97706] px-4 py-2 text-xs font-bold text-white hover:bg-[#B45309] disabled:opacity-50"
              >
                {revokeMutation.isPending ? "Revocando..." : "Sí, revocar"}
              </button>
            )}
            {confirmAction?.type === "regenerate" && (
              <button
                type="button"
                disabled={regenerateMutation.isPending}
                onClick={() => regenerateMutation.mutate(confirmAction.item)}
                className="rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50"
              >
                {regenerateMutation.isPending ? "Generando..." : "Generar nueva clave"}
              </button>
            )}
            {confirmAction?.type === "delete" && (
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(confirmAction.item)}
                className="rounded-xl bg-[#9B2C3F] px-4 py-2 text-xs font-bold text-white hover:bg-[#7F2132] disabled:opacity-50"
              >
                {deleteMutation.isPending ? "Eliminando..." : "Sí, eliminar"}
              </button>
            )}
          </div>
        }
      >
        {confirmAction?.type === "revoke" && (
          <p className="text-sm text-[#39566F]">
            La conexión <strong>{confirmAction.item.name}</strong> dejará de aceptar peticiones de inmediato. Podrás generar o restablecer una nueva clave más adelante.
          </p>
        )}
        {confirmAction?.type === "regenerate" && (
          <p className="text-sm text-[#39566F]">
            Se generará una nueva <strong>API Key Secret</strong> para <strong>{confirmAction.item.name}</strong> y la clave anterior dejará de funcionar de inmediato. Se abrirá la ventana para copiarla una única vez.
          </p>
        )}
        {confirmAction?.type === "delete" && (
          <p className="text-sm text-[#39566F]">
            ¿Estás seguro de eliminar permanentemente la API Key <strong>{confirmAction.item.name}</strong>? Esta acción no se puede deshacer y cualquier integración que la use dejará de funcionar.
          </p>
        )}
      </Modal>
    </section>
  );
}
