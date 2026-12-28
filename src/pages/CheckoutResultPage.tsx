import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, MotionConfig } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  KeyRound,
  Mail,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import { AmbientCloudSky3D } from "@/components/home/CloudFlight3D";
import { wompiCheckoutApi } from "@/services/wompiCheckoutApi";

const formatCop = (cents: number) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format((cents || 0) / 100);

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

const TAX_REGIME_LABELS: Record<string, string> = {
  no_responsable_iva: "No responsable de IVA",
  responsable_iva: "Responsable de IVA",
  regimen_simple: "Régimen Simple de Tributación",
  gran_contribuyente: "Gran contribuyente",
  autorretenedor: "Autorretenedor",
};

export function CheckoutResultPage() {
  const [searchParams] = useSearchParams();
  const reference = searchParams.get("ref") || "";
  const txId = searchParams.get("id");
  const mode = searchParams.get("mode");

  const statusQuery = useQuery({
    queryKey: ["checkout-order-status", reference, txId],
    queryFn: () => wompiCheckoutApi.getOrderStatus(reference, txId),
    enabled: Boolean(reference),
                    refetchInterval: (query) => {
      const data = query.state.data;
      if (mode === "offline") return false;
      if (data?.status === "pending") return 4000;
      if (data?.status === "approved" && !data?.provisioned && !data?.subscription_summary?.id) return 5000;
      return false;
    },
  });

  const order = statusQuery.data;
  const isApproved = order?.status === "approved";
  const isProvisioned =
    isApproved &&
    Boolean(
      order?.provisioned ??
        (order?.subscription_summary?.id && order?.account_summary?.email),
    );
  const isActivating = isApproved && !isProvisioned;
  const isRejected =
    order?.status === "declined" ||
    order?.status === "error" ||
    order?.status === "voided";
  const isOffline = mode === "offline" && !isApproved && !isRejected;

  const billing = order?.billing_summary;
  const account = order?.account_summary;
  const docDisplay = billing?.document_number
    ? billing.document_type === "NIT" && billing.verification_digit
      ? `NIT ${billing.document_number}-${billing.verification_digit}`
      : `${billing.document_type} ${billing.document_number}`
    : "—";

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden text-[#102F4B] font-sans antialiased">
        <AmbientCloudSky3D />

        {/* Subtle header */}
        <header className="relative z-20 mx-auto flex max-w-[820px] items-center justify-between px-4 py-5 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl border border-[#D9ECFA] bg-white/85 px-3 py-1.5 backdrop-blur-md shadow-sm transition hover:bg-white"
          >
            <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-7 w-7" />
            <span className="font-manrope text-sm font-extrabold tracking-tight text-[#102F4B]">
              NUVVI
            </span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white/85 px-3 py-1 text-[11px] font-bold text-[#246FC1]">
            <ShieldCheck size={13} className="text-[#178C68]" />
            Validador de pago Wompi
          </span>
        </header>

        <main className="relative z-20 mx-auto max-w-[820px] px-4 pb-16 pt-2 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="w-full overflow-hidden rounded-[26px] border border-[#D9ECFA] bg-white/95 shadow-[0_24px_64px_rgba(16,47,75,0.1)] backdrop-blur-xl"
          >
            {!reference ? (
              <div className="p-8 text-center sm:p-10">
                <XCircle className="mx-auto h-14 w-14 text-[#C94455]" />
                <h1 className="mt-4 font-manrope text-2xl font-extrabold text-[#102F4B]">
                  No encontramos una referencia de pago
                </h1>
                <p className="mt-2 text-sm text-[#6C8398]">
                  Inicia tu proceso de suscripción desde la página principal.
                </p>
                <Link
                  to="/comenzar"
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-6 py-3 text-sm font-bold text-white hover:bg-[#1B59A1]"
                >
                  Ir a comenzar
                  <ArrowRight size={16} />
                </Link>
              </div>
            ) : statusQuery.isLoading ? (
              <div className="p-10 text-center">
                <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
                  <motion.span
                    animate={{ scale: [1, 1.35, 1], opacity: [0.5, 0, 0.5] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute inset-0 rounded-full bg-[#4F9FF0]/25"
                  />
                  <RefreshCw className="relative h-10 w-10 animate-spin text-[#246FC1]" />
                </div>
                <h1 className="mt-5 font-manrope text-2xl font-extrabold text-[#102F4B]">
                  Validando tu pago con Wompi...
                </h1>
                <p className="mt-2 text-sm text-[#6C8398]">
                  Consultamos directamente el estado de tu referencia <strong className="text-[#102F4B]">{reference}</strong>.
                </p>
              </div>
            ) : statusQuery.isError || !order ? (
              <div className="p-8 text-center sm:p-10">
                <XCircle className="mx-auto h-14 w-14 text-[#C94455]" />
                <h1 className="mt-4 font-manrope text-2xl font-extrabold text-[#102F4B]">
                  No pudimos consultar esta orden
                </h1>
                <p className="mt-2 text-sm text-[#6C8398]">
                  Verifica la referencia <strong className="text-[#102F4B]">{reference}</strong> o reintenta en unos segundos.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void statusQuery.refetch()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-5 py-3 text-sm font-bold text-white"
                  >
                    <RefreshCw size={15} />
                    Reintentar validación
                  </button>
                  <Link
                    to="/comenzar"
                    className="inline-flex items-center rounded-xl border border-[#D9ECFA] bg-white px-5 py-3 text-sm font-semibold text-[#39566F]"
                  >
                    Volver a comenzar
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {/* Animated Status Banner */}
                <div
                  className={`relative overflow-hidden px-6 py-8 text-center sm:px-9 sm:py-10 ${
                    isApproved
                      ? "bg-gradient-to-b from-[#EBFBF5] via-[#F4FCF9] to-white"
                      : isRejected
                        ? "bg-gradient-to-b from-[#FEF2F2] via-[#FFF7F7] to-white"
                        : "bg-gradient-to-b from-[#EDF8FF] via-[#F6FAFE] to-white"
                  }`}
                >
                  {isApproved && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: [0, 0.9, 0.5], scale: [0.8, 1.15, 1] }}
                      transition={{ duration: 1.4, ease: "easeOut" }}
                      className="pointer-events-none absolute -top-12 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full bg-[#178C68]/15 blur-2xl"
                    />
                  )}

                  <motion.div
                    initial={{ scale: 0.5, rotate: isApproved ? -12 : 0, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 280, damping: 20 }}
                    className={`relative mx-auto flex h-20 w-20 items-center justify-center rounded-3xl border shadow-md ${
                      isApproved
                        ? "border-[#A7E6D1] bg-white text-[#178C68]"
                        : isRejected
                          ? "border-[#F8B4B4] bg-white text-[#C94455]"
                          : "border-[#BFDDFB] bg-white text-[#246FC1]"
                    }`}
                  >
                    {isApproved ? (
                      <CheckCircle2 className="h-11 w-11" />
                    ) : isRejected ? (
                      <XCircle className="h-11 w-11" />
                    ) : (
                      <motion.span
                        animate={{ rotate: 360 }}
                        transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
                      >
                        <Clock className="h-11 w-11" />
                      </motion.span>
                    )}
                  </motion.div>

                  <div className="mt-4">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                        isApproved
                          ? "bg-[#D8F5EB] text-[#178C68]"
                          : isRejected
                            ? "bg-[#FDE8E8] text-[#C94455]"
                            : "bg-[#EDF8FF] text-[#246FC1]"
                      }`}
                    >
                      <Sparkles size={12} />
                      {isProvisioned
                        ? "Pago validado · Cuenta activa"
                        : isActivating
                          ? "Pago aprobado · Activando cuenta"
                          : isRejected
                            ? "Pago no aprobado"
                            : isOffline
                              ? "Orden guardada · Pendiente de enlace"
                              : "En espera de respuesta de Wompi"}
                    </span>
                  </div>

                  <h1 className="mt-3 font-manrope text-2xl font-extrabold tracking-tight text-[#102F4B] sm:text-3xl">
                    {isProvisioned
                      ? "¡Gracias por tu compra!"
                      : isActivating
                        ? "Pago recibido, activando tu cuenta"
                        : isRejected
                          ? "No pudimos completar tu pago"
                          : isOffline
                            ? "¡Registramos tu solicitud!"
                            : "Estamos verificando tu transacción"}
                  </h1>

                  <p className="mx-auto mt-2 max-w-[540px] text-sm leading-relaxed text-[#526E85]">
                    {isProvisioned
                      ? order?.welcome_email_sent
                        ? "Tu suscripción Nuvvi quedó activa y enviamos tus datos de acceso y bienvenida a tu correo."
                        : "Tu suscripción Nuvvi quedó activa. Estamos terminando de enviar el correo con tus datos de acceso."
                      : isActivating
                        ? "Wompi ya confirmó tu pago y no se volverá a cobrar. Estamos finalizando la activación de tu empresa y suscripción."
                        : isRejected
                          ? order.status_message || "La entidad financiera no aprobó la transacción. Puedes reintentar con otro método de pago."
                          : isOffline
                            ? "Guardamos todos tus datos de facturación y tu plan elegido. Nuestro equipo te enviará el enlace seguro de pago Wompi muy pronto."
                            : "Si ya aprobaste el pago en Nequi, PSE o tu banco, esta pantalla se actualizará sola en pocos segundos."}
                  </p>

                  {isActivating && (
                    <button
                      type="button"
                      onClick={() => void statusQuery.refetch()}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#F2D39B] bg-[#FFF9ED] px-4 py-1.5 text-xs font-bold text-[#8A5A12] shadow-sm transition hover:bg-[#FFF3E0]"
                    >
                      <RefreshCw size={13} className={statusQuery.isFetching ? "animate-spin" : ""} />
                      Reintentar activación ahora
                    </button>
                  )}

                  {!isApproved && !isRejected && !isOffline && (
                    <button
                      type="button"
                      onClick={() => void statusQuery.refetch()}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#BFDDFB] bg-white px-4 py-1.5 text-xs font-bold text-[#246FC1] shadow-sm transition hover:bg-[#EDF8FF]"
                    >
                      <RefreshCw size={13} className={statusQuery.isFetching ? "animate-spin" : ""} />
                      Verificar estado ahora
                    </button>
                  )}
                </div>

                {/* Body: Key notices + Detailed Summary */}
                <div className="space-y-5 p-5 sm:p-8">
                  {/* Dynamic Notices for Approved Orders */}
                  {isApproved && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.12 }}
                        className="rounded-2xl border border-[#A7E6D1] bg-[#EBFBF5] p-4"
                      >
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#178C68]">
                          <ReceiptText size={15} />
                          Factura electrónica DIAN
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#145943]">
                          Tu factura electrónica del plan se enviará directamente a{" "}
                          <strong className="break-all">{billing?.email || "tu correo de facturación"}</strong>.
                        </p>
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                        className="rounded-2xl border border-[#BFDDFB] bg-[#EDF8FF] p-4"
                      >
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#246FC1]">
                          <KeyRound size={15} />
                          Credenciales de acceso
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#102F4B]">
                          Enviamos a <strong className="break-all">{account?.email || billing?.email}</strong> tu usuario{" "}
                          <strong className="tabular-nums">({account?.username || billing?.document_number})</strong> y un enlace seguro para crear tu contraseña.
                        </p>
                      </motion.div>
                    </div>
                  )}

                  {/* Detailed Purchase Summary */}
                  <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6F1FA] pb-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        Resumen detallado de la orden
                      </span>
                      <span className="rounded-full bg-white border border-[#D9ECFA] px-2.5 py-0.5 text-[11px] font-bold text-[#246FC1] tabular-nums">
                        Ref: {order.reference}
                      </span>
                    </div>

                    <div className="grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6C8398]">Plan / Suscripción</p>
                        <p className="font-manrope font-extrabold text-[#102F4B]">
                          {order.offer_name}{" "}
                          <span className="text-xs font-semibold text-[#246FC1]">
                            ({order.billing_cycle === "yearly" ? "Anual" : "Mensual"})
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6C8398]">Valor total COP</p>
                        <p className="font-manrope text-lg font-extrabold text-[#246FC1] tabular-nums">
                          {formatCop(order.amount_in_cents)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6C8398]">Medio de pago</p>
                        <p className="font-semibold text-[#102F4B]">
                          {order.selected_method_label || order.wompi_payment_type || "Wompi"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6C8398]">Fecha</p>
                        <p className="font-semibold text-[#102F4B]">
                          {formatDateTime(order.paid_at || order.created_at)}
                        </p>
                      </div>
                      {order.subscription_summary?.next_billing_date && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6C8398]">
                            Próxima fecha de pago
                          </p>
                          <p className="font-bold text-[#178C68]">
                            {formatDateTime(order.subscription_summary.next_billing_date)}
                          </p>
                        </div>
                      )}
                      {order.subscription_summary?.status === "active" && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6C8398]">
                            Estado de suscripción
                          </p>
                          <p className="font-bold text-[#178C68]">
                            Activa y pagada
                            {order.subscription_summary.matias_assigned_documents > 0
                              ? ` · ${order.subscription_summary.matias_assigned_documents} docs`
                              : ""}
                          </p>
                        </div>
                      )}
                      {order.wompi_transaction_id && (
                        <div className="sm:col-span-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6C8398]">
                            ID Transacción Wompi
                          </p>
                          <p className="font-mono text-xs font-bold text-[#39566F] break-all">
                            {order.wompi_transaction_id}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Billing + Account Recap */}
                    <div className="grid gap-3 border-t border-[#E6F1FA] pt-4 sm:grid-cols-2">
                      {billing?.legal_name && (
                        <div className="rounded-xl border border-[#D9ECFA] bg-white p-3.5 text-xs space-y-1">
                          <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#6C8398]">
                            <Building2 size={13} className="text-[#246FC1]" />
                            Datos de facturación DIAN
                          </p>
                          <p className="font-bold text-[#102F4B]">{billing.legal_name}</p>
                          <p className="text-[#526E85] tabular-nums">{docDisplay}</p>
                          <p className="text-[#526E85] break-all flex items-center gap-1">
                            <Mail size={11} className="shrink-0" />
                            {billing.email}
                          </p>
                          <p className="text-[#6C8398]">
                            {billing.address} · {billing.city}, {billing.department}
                          </p>
                          {billing.tax_regime && (
                            <p className="font-semibold text-[#246FC1]">
                              {TAX_REGIME_LABELS[billing.tax_regime] || billing.tax_regime}
                            </p>
                          )}
                        </div>
                      )}

                      {account?.email && (
                        <div className="rounded-xl border border-[#D9ECFA] bg-white p-3.5 text-xs space-y-1">
                          <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#6C8398]">
                            <UserCheck size={13} className="text-[#178C68]" />
                            Cuenta de acceso Nuvvi
                          </p>
                          <p className="font-bold text-[#102F4B]">{account.full_name}</p>
                          <p className="text-[#39566F]">
                            Usuario: <strong className="tabular-nums">{account.username || account.document_number}</strong>
                          </p>
                          <p className="text-[#526E85] break-all">{account.email}</p>
                          <p className="text-[11px] font-semibold text-[#178C68]">
                            {isProvisioned && order?.welcome_email_sent
                              ? "Datos de acceso enviados al correo"
                              : isActivating
                                ? "Activando cuenta y enviando acceso"
                                : "Se enviará al confirmar el pago"}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-between">
                    <Link
                      to="/"
                      className="inline-flex items-center justify-center rounded-xl border border-[#D9ECFA] bg-white px-5 py-3 text-sm font-semibold text-[#39566F] transition hover:bg-[#F8FCFF] hover:text-[#102F4B]"
                    >
                      Volver al inicio
                    </Link>

                    {isRejected ? (
                      <Link
                        to="/pago"
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-6 py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] transition hover:bg-[#1B59A1]"
                      >
                        Reintentar pago
                        <ArrowRight size={16} />
                      </Link>
                    ) : (
                      <Link
                        to="/login"
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-6 py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] transition hover:bg-[#1B59A1]"
                      >
                        Ir a iniciar sesión
                        <ArrowRight size={16} />
                      </Link>
                    )}
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  );
}
