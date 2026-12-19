import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import {
  leadsAdminApi,
  type LeadDetail,
  type LeadFunnelStage,
  type LeadStatus,
  type LeadSummaryItem,
} from "@/services/leadsApi";

const STATUS_OPTIONS: ReadonlyArray<{ value: LeadStatus; label: string; badgeClass: string }> = [
  { value: "to_contact", label: "Por contactar", badgeClass: "bg-[#EDF8FF] text-[#246FC1] border-[#BFDDFB]" },
  { value: "no_response", label: "Sin respuesta", badgeClass: "bg-[#FFF4E5] text-[#B45309] border-[#FCD9A4]" },
  { value: "following_up", label: "En seguimiento", badgeClass: "bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]" },
  { value: "in_review", label: "En revisión", badgeClass: "bg-[#F3E8FF] text-[#7E22CE] border-[#E9D5FF]" },
  { value: "converted", label: "Convertido", badgeClass: "bg-[#D8F5EB] text-[#178C68] border-[#A7E6D1]" },
  { value: "closed_lost", label: "No concretado", badgeClass: "bg-[#FDE8E8] text-[#C94455] border-[#F8B4B4]" },
];

const STAGE_OPTIONS: ReadonlyArray<{ value: LeadFunnelStage; label: string; badgeClass: string }> = [
  { value: "step_1", label: "Paso 1 · Contacto", badgeClass: "bg-[#F4F9FF] text-[#39566F] border-[#D9ECFA]" },
  { value: "step_2", label: "Paso 2 · Empresa", badgeClass: "bg-[#E8F4FF] text-[#1E5FA6] border-[#BFDDFB]" },
  { value: "step_3", label: "Paso 3 · Plan elegido", badgeClass: "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]" },
  { value: "pending_payment", label: "Pendiente de pago", badgeClass: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]" },
  { value: "completed", label: "Pago completado", badgeClass: "bg-[#D8F5EB] text-[#178C68] border-[#A7E6D1]" },
];

const DOC_VOLUME_LABELS: Record<string, string> = {
  up_to_10: "Hasta 10 / mes",
  "11_to_50": "11 a 50 / mes",
  "51_to_100": "51 a 100 / mes",
  over_100: "Más de 100 / mes",
};

const PAYROLL_SIZE_LABELS: Record<string, string> = {
  "1_to_2": "1 a 2 empleados",
  "3_to_10": "3 a 10 empleados",
  "11_to_25": "11 a 25 empleados",
  over_25: "Más de 25 empleados",
};

const SOURCE_LABELS: Record<string, string> = {
  comenzar: "Formulario /comenzar",
  cotizacion_empresarial: "Cotización empresarial",
  contacto_web: "Contacto web",
  landing_nomina: "Landing nómina",
};

const statusMeta = (status: LeadStatus) =>
  STATUS_OPTIONS.find((item) => item.value === status) ?? STATUS_OPTIONS[0];

const stageMeta = (stage: LeadFunnelStage) =>
  STAGE_OPTIONS.find((item) => item.value === stage) ?? STAGE_OPTIONS[0];

const formatSource = (source: string) =>
  SOURCE_LABELS[source] ?? source.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const formatCop = (value: string | number | null | undefined) => {
  if (value === null || value === undefined || value === "") return "A medida";
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return "A medida";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(num);
};

const formatDateTime = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

const toDatetimeLocal = (iso: string | null | undefined) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
};

const whatsappLink = (phone: string, firstName: string) => {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  const full = digits.startsWith("57") ? digits : `57${digits}`;
  const text = encodeURIComponent(
    `Hola ${firstName || ""}, te escribimos de Nuvvi para acompañarte con tu registro y resolver cualquier inquietud.`,
  );
  return `https://wa.me/${full}?text=${text}`;
};

function LeadManageModal({
  leadId,
  onClose,
}: {
  leadId: string | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [noteType, setNoteType] = useState<"note_added" | "contact_attempt">("contact_attempt");
  const [noteText, setNoteText] = useState("");
  const [draftStatus, setDraftStatus] = useState<LeadStatus | "">("");
  const [draftAssignee, setDraftAssignee] = useState<string>("");
  const [draftFollowup, setDraftFollowup] = useState<string>("");

  const detailQuery = useQuery({
    queryKey: ["admin-lead-detail", leadId],
    queryFn: () => leadsAdminApi.get(leadId!),
    enabled: Boolean(leadId),
  });

  const assigneesQuery = useQuery({
    queryKey: ["admin-lead-assignees"],
    queryFn: () => leadsAdminApi.assignees(),
    staleTime: 60_000,
    enabled: Boolean(leadId),
  });

  const lead: LeadDetail | undefined = detailQuery.data;

  const effectiveStatus: LeadStatus = (draftStatus || lead?.status || "to_contact") as LeadStatus;
  const effectiveAssignee = draftAssignee !== "" ? draftAssignee : lead?.assigned_to ? String(lead.assigned_to) : "";
  const effectiveFollowup = draftFollowup !== "" ? draftFollowup : toDatetimeLocal(lead?.next_followup_at);

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-leads"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-leads-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-lead-detail", leadId] }),
    ]);
  };

  const updateMutation = useMutation({
    mutationFn: () =>
      leadsAdminApi.update(leadId!, {
        status: effectiveStatus,
        assigned_to: effectiveAssignee ? Number(effectiveAssignee) : null,
        next_followup_at: effectiveFollowup ? new Date(effectiveFollowup).toISOString() : null,
      }),
    onSuccess: async () => {
      await refreshAll();
      setDraftStatus("");
      setDraftAssignee("");
      setDraftFollowup("");
      inventoryToast.success("Seguimiento actualizado correctamente.");
    },
    onError: () => {
      inventoryToast.error("No pudimos actualizar el seguimiento del prospecto.");
    },
  });

  const noteMutation = useMutation({
    mutationFn: () =>
      leadsAdminApi.addNote(leadId!, {
        activity_type: noteType,
        description: noteText.trim(),
        status: effectiveStatus,
        next_followup_at: effectiveFollowup ? new Date(effectiveFollowup).toISOString() : null,
      }),
    onSuccess: async () => {
      await refreshAll();
      setNoteText("");
      setDraftStatus("");
      setDraftFollowup("");
      inventoryToast.success("Registro añadido a la bitácora.");
    },
    onError: () => {
      inventoryToast.error("No pudimos guardar la nota.");
    },
  });

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 1500);
    } catch {
      inventoryToast.error("No se pudo copiar al portapapeles.");
    }
  };

  const isBusy = updateMutation.isPending || noteMutation.isPending;
  const offer = lead?.selected_offer?.name ? lead.selected_offer : lead?.recommended_offer;
  const waUrl = lead ? whatsappLink(lead.phone, lead.first_name) : null;

  return (
    <Modal
      open={Boolean(leadId)}
      onClose={onClose}
      size="lg"
      busy={isBusy}
      title={lead ? lead.company_name || lead.full_name || "Detalle del prospecto" : "Cargando prospecto..."}
      description={
        lead
          ? `${formatSource(lead.source)} · Última actividad: ${formatDateTime(lead.last_activity_at)}`
          : "Obteniendo información actualizada del prospecto."
      }
      icon={<UserPlus size={20} />}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#6C8398]">
            Los cambios quedan registrados en la bitácora con fecha y responsable.
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isBusy}>
              Cerrar
            </Button>
            <Button
              type="button"
              onClick={() => updateMutation.mutate()}
              disabled={!lead || isBusy}
              className="bg-[#246FC1] text-white hover:bg-[#1B59A1]"
            >
              {updateMutation.isPending ? "Guardando..." : "Guardar seguimiento"}
            </Button>
          </div>
        </div>
      }
    >
      {detailQuery.isLoading ? (
        <div className="animate-pulse space-y-4">
          <div className="h-24 rounded-2xl bg-[#EDF8FF]" />
          <div className="h-40 rounded-2xl bg-[#F4F9FF]" />
        </div>
      ) : detailQuery.isError || !lead ? (
        <div className="rounded-2xl border border-[#F8B4B4] bg-[#FEF2F2] p-5 text-sm text-[#B91C1C]">
          No pudimos cargar el detalle de este prospecto. Intenta nuevamente.
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Left column: Captured data + timeline */}
          <div className="space-y-4 min-w-0">
            {/* Badges header */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold",
                  stageMeta(lead.funnel_stage).badgeClass,
                )}
              >
                {lead.funnel_stage_label}
              </span>
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold",
                  statusMeta(lead.status).badgeClass,
                )}
              >
                {lead.status_label}
              </span>
              {lead.accepted_terms && lead.accepted_privacy && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#A7E6D1] bg-[#EBFBF5] px-2.5 py-1 text-[11px] font-semibold text-[#178C68]">
                  <ShieldCheck size={12} />
                  Consentimientos OK
                </span>
              )}
            </div>

            {/* Contact card */}
            <section className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                Datos de contacto
              </p>
              <p className="font-manrope text-base font-extrabold text-[#102F4B]">
                {lead.full_name || "Sin nombre"}
              </p>
              <div className="flex flex-wrap gap-2">
                {lead.email && (
                  <button
                    type="button"
                    onClick={() => void copyValue("email", lead.email)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-semibold text-[#102F4B] transition hover:border-[#4F9FF0]"
                  >
                    <Mail size={13} className="text-[#246FC1]" />
                    <span className="break-all">{lead.email}</span>
                    {copiedField === "email" ? <Check size={12} className="text-[#178C68]" /> : <Copy size={12} className="text-[#6C8398]" />}
                  </button>
                )}
                {lead.phone && (
                  <button
                    type="button"
                    onClick={() => void copyValue("phone", lead.phone)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-semibold text-[#102F4B] transition hover:border-[#4F9FF0] tabular-nums"
                  >
                    <Phone size={13} className="text-[#246FC1]" />
                    <span>{lead.phone}</span>
                    {copiedField === "phone" ? <Check size={12} className="text-[#178C68]" /> : <Copy size={12} className="text-[#6C8398]" />}
                  </button>
                )}
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#A7E6D1] bg-[#EBFBF5] px-3 py-1.5 text-xs font-bold text-[#178C68] transition hover:bg-[#D8F5EB]"
                  >
                    <MessageCircle size={13} />
                    Abrir WhatsApp
                  </a>
                )}
              </div>
              {lead.consented_at && (
                <p className="text-[11px] text-[#6C8398]">
                  Aceptó términos y privacidad el {formatDateTime(lead.consented_at)}
                </p>
              )}
            </section>

            {/* Company & volume card */}
            <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                Empresa, módulos y volumen
              </p>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs text-[#6C8398]">Razón social / negocio</span>
                  <p className="font-semibold text-[#102F4B]">{lead.company_name || "Pendiente"}</p>
                </div>
                <div>
                  <span className="text-xs text-[#6C8398]">Tipo / Documento</span>
                  <p className="font-semibold text-[#102F4B] tabular-nums">
                    {lead.person_type === "natural"
                      ? "Persona natural"
                      : lead.person_type === "juridica"
                        ? "Persona jurídica"
                        : "Sin definir"}
                    {lead.document_display ? ` · ${lead.document_display}` : ""}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#6C8398]">Documentos / mes</span>
                  <p className="font-semibold text-[#102F4B]">
                    {DOC_VOLUME_LABELS[lead.doc_volume] || "No indicado"}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#6C8398]">Empleados en nómina</span>
                  <p className="font-semibold text-[#102F4B]">
                    {PAYROLL_SIZE_LABELS[lead.payroll_size] || "No aplica"}
                  </p>
                </div>
              </div>
              {lead.modules?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {lead.modules.map((mod) => (
                    <span
                      key={mod}
                      className="rounded-full border border-[#D9ECFA] bg-[#EDF8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#246FC1]"
                    >
                      {mod}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Plan offer card */}
            {offer?.name && (
              <section className="rounded-2xl border border-[#BFDDFB] bg-gradient-to-br from-[#F4FAFF] to-[#EDF8FF] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#246FC1]">
                    <Sparkles size={13} />
                    {lead.selected_offer?.name && !lead.selected_offer?.isRecommended
                      ? "Plan seleccionado por el cliente"
                      : "Plan recomendado"}
                  </span>
                  <span className="text-xs font-bold text-[#178C68]">
                    {offer.billingCycle === "yearly" ? "Pago anual" : "Pago mensual"}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-manrope text-lg font-extrabold text-[#102F4B]">{offer.name}</p>
                  <p className="font-manrope text-lg font-extrabold text-[#246FC1] tabular-nums">
                    {offer.quoteOnly ? "A medida" : formatCop(offer.price)}
                  </p>
                </div>
              </section>
            )}

            {/* Activity timeline */}
            <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                Bitácora de actividad ({lead.activities.length})
              </p>
              <div className="max-h-60 space-y-3 overflow-y-auto pr-1">
                {lead.activities.map((act) => (
                  <div key={act.id} className="relative flex gap-3 border-l-2 border-[#D9ECFA] pl-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[#102F4B]">{act.activity_type_label}</span>
                        <span className="text-[11px] text-[#6C8398]">{formatDateTime(act.created_at)}</span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#39566F]">{act.description}</p>
                      <p className="mt-0.5 text-[10px] font-semibold text-[#6C8398]">Por: {act.actor_name}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right column: Customer service follow-up controls */}
          <div className="space-y-4 min-w-0">
            <section className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 space-y-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#39566F]">
                Gestión de seguimiento
              </p>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#39566F]">Estado de gestión</span>
                <select
                  value={effectiveStatus}
                  onChange={(e) => setDraftStatus(e.target.value as LeadStatus)}
                  className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm font-semibold text-[#102F4B] outline-none focus:border-[#4F9FF0]"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#39566F]">Responsable asignado</span>
                <select
                  value={effectiveAssignee}
                  onChange={(e) => setDraftAssignee(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none focus:border-[#4F9FF0]"
                >
                  <option value="">Sin asignar</option>
                  {(assigneesQuery.data ?? []).map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.full_name || member.email}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#39566F]">Próximo seguimiento</span>
                <input
                  type="datetime-local"
                  value={effectiveFollowup}
                  onChange={(e) => setDraftFollowup(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none focus:border-[#4F9FF0]"
                />
              </label>
            </section>

            <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#39566F]">
                Registrar nota o llamada
              </p>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F4F9FF] p-1">
                <button
                  type="button"
                  onClick={() => setNoteType("contact_attempt")}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-xs font-bold transition",
                    noteType === "contact_attempt"
                      ? "bg-white text-[#246FC1] shadow-sm"
                      : "text-[#6C8398] hover:text-[#102F4B]",
                  )}
                >
                  Intento de contacto
                </button>
                <button
                  type="button"
                  onClick={() => setNoteType("note_added")}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-xs font-bold transition",
                    noteType === "note_added"
                      ? "bg-white text-[#246FC1] shadow-sm"
                      : "text-[#6C8398] hover:text-[#102F4B]",
                  )}
                >
                  Nota interna
                </button>
              </div>
              <textarea
                rows={4}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Ej. Se llamó a las 10:30 AM, pidió que lo contacten mañana por la tarde con cotización anual..."
                className="w-full resize-none rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 text-sm text-[#102F4B] placeholder:text-[#94A8BA] outline-none focus:border-[#4F9FF0] focus:bg-white"
              />
              <Button
                type="button"
                onClick={() => noteMutation.mutate()}
                disabled={!noteText.trim() || isBusy}
                className="w-full bg-[#102F4B] text-white hover:bg-[#1B4266]"
              >
                <Send size={14} className="mr-1.5" />
                {noteMutation.isPending ? "Guardando..." : "Registrar en bitácora"}
              </Button>
            </section>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function AdminProspectsPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  const queryParams = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), page_size: "20" });
    if (search.trim()) params.set("search", search.trim());
    if (statusFilter) params.set("status", statusFilter);
    if (stageFilter) params.set("funnel_stage", stageFilter);
    if (sourceFilter) params.set("source", sourceFilter);
    return params.toString();
  }, [page, search, sourceFilter, stageFilter, statusFilter]);

  const listQuery = useQuery({
    queryKey: ["admin-leads", queryParams],
    queryFn: () => leadsAdminApi.list(queryParams),
    refetchInterval: 15_000,
  });

  const summaryQuery = useQuery({
    queryKey: ["admin-leads-summary"],
    queryFn: () => leadsAdminApi.summary(),
    refetchInterval: 15_000,
  });

  const leads: LeadSummaryItem[] = listQuery.data?.results ?? [];
  const total = listQuery.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));
  const summary = summaryQuery.data;

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setStageFilter("");
    setSourceFilter("");
    setPage(1);
  };

  const kpis = [
    {
      label: "Total",
      value: summary?.total ?? 0,
      status: "",
      icon: Users,
      tone: "text-[#102F4B] bg-[#EDF8FF]",
    },
    {
      label: "Por contactar",
      value: summary?.by_status.to_contact ?? 0,
      status: "to_contact",
      icon: UserPlus,
      tone: "text-[#246FC1] bg-[#E8F0FE]",
    },
    {
      label: "Sin respuesta",
      value: summary?.by_status.no_response ?? 0,
      status: "no_response",
      icon: Phone,
      tone: "text-[#B45309] bg-[#FFF4E5]",
    },
    {
      label: "En seguimiento",
      value: summary?.by_status.following_up ?? 0,
      status: "following_up",
      icon: CalendarClock,
      tone: "text-[#4338CA] bg-[#EEF2FF]",
    },
    {
      label: "En revisión",
      value: summary?.by_status.in_review ?? 0,
      status: "in_review",
      icon: Clock,
      tone: "text-[#7E22CE] bg-[#F3E8FF]",
    },
    {
      label: "Convertidos",
      value: summary?.by_status.converted ?? 0,
      status: "converted",
      icon: CheckCircle2,
      tone: "text-[#178C68] bg-[#D8F5EB]",
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.25, 0.1, 0.25, 1] }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#A7E6D1] bg-[#EBFBF5] px-3 py-1 text-[11px] font-bold text-[#178C68]">
            <span className="h-2 w-2 rounded-full bg-[#178C68] animate-pulse" />
            En tiempo real · {summary?.today ?? 0} hoy
          </div>
          <h1 className="mt-2 font-manrope text-2xl font-extrabold text-[#102F4B]">
            Gestión de prospectos
          </h1>
          <p className="mt-1 text-sm text-[#6C8398]">
            Seguimiento en tiempo real de interesados, formularios web y solicitudes pendientes.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void listQuery.refetch();
            void summaryQuery.refetch();
          }}
          className="self-start border-[#D9ECFA] bg-white text-[#246FC1] hover:bg-[#EDF8FF] lg:self-end"
        >
          <RefreshCw
            size={15}
            className={cn("mr-1.5", (listQuery.isFetching || summaryQuery.isFetching) && "animate-spin")}
          />
          Actualizar
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => {
          const active = statusFilter === kpi.status && (kpi.status !== "" || statusFilter === "");
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => {
                setStatusFilter(kpi.status);
                setPage(1);
              }}
              className={cn(
                "flex items-center gap-3 rounded-2xl border bg-white p-3.5 text-left transition hover:border-[#4F9FF0]",
                active && kpi.status !== ""
                  ? "border-[#246FC1] ring-2 ring-[#246FC1]/12"
                  : "border-[#D9ECFA] shadow-[0_2px_12px_rgba(79,159,240,0.04)]",
              )}
            >
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", kpi.tone)}>
                <Icon size={17} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-[#6C8398]">{kpi.label}</p>
                <p className="font-manrope text-lg font-extrabold text-[#102F4B] tabular-nums">
                  {kpi.value}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_2px_12px_rgba(79,159,240,0.04)] sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#39566F]">Buscar</span>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Nombre, correo, teléfono, empresa o NIT/CC"
                className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-sm text-[#102F4B] outline-none focus:border-[#4F9FF0] focus:bg-white"
              />
            </div>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#39566F]">Estado de gestión</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 text-sm text-[#102F4B] outline-none focus:border-[#4F9FF0]"
            >
              <option value="">Todos</option>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#39566F]">Avance del embudo</span>
            <select
              value={stageFilter}
              onChange={(e) => {
                setStageFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 text-sm text-[#102F4B] outline-none focus:border-[#4F9FF0]"
            >
              <option value="">Todos</option>
              {STAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#39566F]">Origen</span>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 text-sm text-[#102F4B] outline-none focus:border-[#4F9FF0]"
            >
              <option value="">Todos</option>
              {(summary?.sources ?? []).map((src) => (
                <option key={src} value={src}>
                  {formatSource(src)}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              onClick={resetFilters}
              className="h-10 w-full border-[#D9ECFA] text-[#39566F] lg:w-auto"
            >
              Limpiar
            </Button>
          </div>
        </div>
      </section>

      {/* Table / Cards */}
      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        {listQuery.isLoading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-16 animate-pulse rounded-xl bg-[#F4F9FF]" />
            ))}
          </div>
        ) : listQuery.isError ? (
          <div className="p-8 text-center">
            <p className="font-bold text-[#102F4B]">No pudimos cargar los prospectos.</p>
            <Button type="button" onClick={() => void listQuery.refetch()} className="mt-3 bg-[#246FC1] text-white">
              Reintentar
            </Button>
          </div>
        ) : leads.length === 0 ? (
          <div className="p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EDF8FF] text-[#246FC1]">
              <UserPlus size={22} />
            </div>
            <p className="mt-3 font-manrope text-base font-extrabold text-[#102F4B]">
              No hay prospectos para estos filtros
            </p>
            <p className="mt-1 text-sm text-[#6C8398]">
              Apenas alguien complete el Paso 1 en /comenzar aparecerá aquí automáticamente.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E6F1FA] bg-[#F8FCFF] text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                  <tr>
                    <th className="px-4 py-3">Prospecto</th>
                    <th className="px-4 py-3">Empresa / Documento</th>
                    <th className="px-4 py-3">Origen y avance</th>
                    <th className="px-4 py-3">Plan de interés</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Actividad</th>
                    <th className="px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF6FC]">
                  {leads.map((lead) => {
                    const offer = lead.selected_offer?.name ? lead.selected_offer : lead.recommended_offer;
                    return (
                      <tr key={lead.id} className="transition hover:bg-[#F8FCFF]/90">
                        <td className="px-4 py-3.5">
                          <p className="font-bold text-[#102F4B]">{lead.full_name || "Sin nombre"}</p>
                          <p className="text-xs text-[#6C8398]">{lead.email || "—"}</p>
                          {lead.phone && <p className="text-xs text-[#526E85] tabular-nums">{lead.phone}</p>}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#102F4B]">{lead.company_name || "Pendiente"}</p>
                          <p className="text-xs text-[#6C8398] tabular-nums">
                            {lead.document_display || "Sin documento aún"}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
                              stageMeta(lead.funnel_stage).badgeClass,
                            )}
                          >
                            {lead.funnel_stage_label}
                          </span>
                          <p className="mt-1 text-[11px] text-[#6C8398]">{formatSource(lead.source)}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          {offer?.name ? (
                            <>
                              <p className="font-semibold text-[#102F4B]">{offer.name}</p>
                              <p className="text-xs text-[#6C8398] tabular-nums">
                                {offer.quoteOnly ? "A medida" : formatCop(offer.price)}
                              </p>
                            </>
                          ) : (
                            <span className="text-xs text-[#94A8BA]">Por definir</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
                              statusMeta(lead.status).badgeClass,
                            )}
                          >
                            {lead.status_label}
                          </span>
                          {lead.assigned_to_name && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#6C8398]">
                              <UserCheck size={11} />
                              {lead.assigned_to_name}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#526E85]">
                          {formatDateTime(lead.last_activity_at)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedLeadId(lead.id)}
                            className="border-[#D9ECFA] text-[#246FC1] hover:bg-[#EDF8FF]"
                          >
                            <Eye size={14} className="mr-1.5" />
                            Gestionar
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="divide-y divide-[#EEF6FC] lg:hidden">
              {leads.map((lead) => {
                const offer = lead.selected_offer?.name ? lead.selected_offer : lead.recommended_offer;
                return (
                  <div key={lead.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#102F4B]">
                          {lead.full_name || "Sin nombre"}
                        </p>
                        <p className="truncate text-xs text-[#6C8398]">{lead.email || lead.phone || "—"}</p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold",
                          statusMeta(lead.status).badgeClass,
                        )}
                      >
                        {lead.status_label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#39566F]">
                      <Building2 size={13} className="text-[#246FC1]" />
                      <span className="font-semibold">{lead.company_name || "Empresa pendiente"}</span>
                      {lead.document_display && (
                        <span className="text-[#6C8398] tabular-nums">· {lead.document_display}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-[10px] font-bold",
                          stageMeta(lead.funnel_stage).badgeClass,
                        )}
                      >
                        {lead.funnel_stage_label}
                      </span>
                      {offer?.name && (
                        <span className="rounded-full border border-[#D9ECFA] bg-[#F8FCFF] px-2.5 py-0.5 text-[10px] font-bold text-[#246FC1]">
                          {offer.name}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#6C8398]">{formatDateTime(lead.last_activity_at)}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedLeadId(lead.id)}
                        className="border-[#D9ECFA] text-[#246FC1]"
                      >
                        <Eye size={13} className="mr-1" />
                        Gestionar
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[#E6F1FA] px-4 py-3 text-xs text-[#526E85]">
                <span>
                  Página {page} de {totalPages} · {total} registros
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight size={14} />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <LeadManageModal leadId={selectedLeadId} onClose={() => setSelectedLeadId(null)} />
    </motion.div>
  );
}
