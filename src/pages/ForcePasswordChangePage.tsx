import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import apiClient from "@/api/client";
import { Button } from "@/components/ui/button";
import { env } from "@/config/env";
import { useCurrentUser, useLogout } from "@/hooks/use-auth";
import { toast } from "@/lib/notify";
import { cn } from "@/lib/utils";

function extractApiError(err: unknown): string {
  const error = err as {
    response?: {
      data?: Record<string, unknown>;
    };
    message?: string;
  };
  const data = error?.response?.data;
  if (data && typeof data === "object") {
    if (typeof data.detail === "string" && data.detail.trim()) return data.detail;
    for (const value of Object.values(data)) {
      if (typeof value === "string" && value.trim()) return value;
      if (Array.isArray(value) && typeof value[0] === "string" && value[0].trim()) return value[0];
    }
  }
  return "No pudimos actualizar tu contraseña. Verifica los datos e intenta nuevamente.";
}

export function ForcePasswordChangePage() {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const { logout } = useLogout();
  const titleId = useId();
  const descriptionId = useId();
  const currentInputRef = useRef<HTMLInputElement>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    currentInputRef.current?.focus({ preventScroll: true });

    const blockEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    document.addEventListener("keydown", blockEscape, true);
    return () => {
      document.removeEventListener("keydown", blockEscape, true);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const checks = useMemo(() => {
    const hasLength = newPassword.length >= 8;
    const hasLetterAndNumber = /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
    const hasSymbolOrUpper = /[A-Z]/.test(newPassword) || /[^A-Za-z0-9]/.test(newPassword);
    const differentFromCurrent =
      Boolean(newPassword) && (!currentPassword || newPassword !== currentPassword);
    const matchesConfirm = Boolean(confirmPassword) && newPassword === confirmPassword;

    const score =
      (hasLength ? 1 : 0) +
      (hasLetterAndNumber ? 1 : 0) +
      (hasSymbolOrUpper ? 1 : 0) +
      (newPassword.length >= 12 ? 1 : 0);

    return {
      hasLength,
      hasLetterAndNumber,
      differentFromCurrent: Boolean(newPassword) && Boolean(currentPassword) && differentFromCurrent,
      sameAsCurrent: Boolean(newPassword) && Boolean(currentPassword) && newPassword === currentPassword,
      matchesConfirm,
      mismatchConfirm: Boolean(confirmPassword) && newPassword !== confirmPassword,
      score,
    };
  }, [confirmPassword, currentPassword, newPassword]);

  const strengthMeta = useMemo(() => {
    if (!newPassword) return { label: "", color: "bg-[#E2EDF7]", width: "0%" };
    if (checks.score <= 1) return { label: "Débil", color: "bg-red-500", width: "25%" };
    if (checks.score === 2) return { label: "Aceptable", color: "bg-amber-500", width: "55%" };
    if (checks.score === 3) return { label: "Buena", color: "bg-[#246FC1]", width: "80%" };
    return { label: "Muy segura", color: "bg-emerald-500", width: "100%" };
  }, [checks.score, newPassword]);

  const canSubmit =
    Boolean(currentPassword.trim()) &&
    checks.hasLength &&
    checks.hasLetterAndNumber &&
    checks.differentFromCurrent &&
    checks.matchesConfirm &&
    !submitting;

  const usernameDisplay = user?.username || user?.identification_number || user?.email || "";

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!currentPassword.trim()) {
      setError("Ingresa la contraseña temporal que te enviamos por correo.");
      return;
    }
    if (checks.sameAsCurrent) {
      setError("La nueva contraseña debe ser diferente a tu contraseña temporal.");
      return;
    }
    if (!canSubmit) {
      setError("Completa todos los requisitos de seguridad antes de actualizar tu contraseña.");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post("/auth/change-password/", {
        current_password: currentPassword,
        password: newPassword,
        password_confirm: confirmPassword,
      });
      logout();
      toast.success(
        "Contraseña actualizada",
        "Inicia sesión nuevamente con tu número de documento y tu nueva contraseña.",
      );
      navigate("/login", { replace: true });
    } catch (err) {
      const msg = extractApiError(err);
      setError(msg);
      toast.error("No se pudo actualizar", msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    logout();
    toast.info(
      "Sesión cerrada",
      "Tu contraseña temporal sigue activa. Debes cambiarla para acceder a tu cuenta.",
    );
    navigate("/login", { replace: true });
  };

  const requirementItems = [
    { ok: checks.hasLength, label: "Mínimo 8 caracteres" },
    { ok: checks.hasLetterAndNumber, label: "Incluye letras y números" },
    { ok: checks.differentFromCurrent, label: "Diferente a la temporal" },
    { ok: checks.matchesConfirm, label: "Las contraseñas coinciden" },
  ];

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#F1F6FB]">
      {/* Blurred backdrop silhouette symbolizing the locked client portal behind the modal */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 select-none opacity-60 blur-[6px]"
      >
        <div className="flex h-16 items-center justify-between border-b border-[#D9ECFA] bg-white px-6">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#246FC1]/20" />
            <div className="h-4 w-28 rounded-md bg-[#102F4B]/15" />
          </div>
          <div className="h-8 w-36 rounded-full bg-[#D9ECFA]" />
        </div>
        <div className="mx-auto grid max-w-6xl gap-6 p-6 md:grid-cols-3">
          <div className="h-28 rounded-2xl border border-[#D9ECFA] bg-white" />
          <div className="h-28 rounded-2xl border border-[#D9ECFA] bg-white" />
          <div className="h-28 rounded-2xl border border-[#D9ECFA] bg-white" />
          <div className="h-64 rounded-2xl border border-[#D9ECFA] bg-white md:col-span-2" />
          <div className="h-64 rounded-2xl border border-[#D9ECFA] bg-white" />
        </div>
      </div>

      {/* Non-dismissible modal overlay */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2944]/55 p-3 backdrop-blur-[4px] sm:p-5"
        role="presentation"
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="relative flex max-h-[94vh] w-full max-w-[490px] flex-col overflow-hidden rounded-3xl border border-[#D9ECFA] bg-white shadow-[0_32px_90px_rgba(11,41,68,0.38)]"
        >
          {/* Slim brand accent bar */}
          <div className="h-1.5 w-full shrink-0 bg-[#246FC1]" />

          <div className="overflow-y-auto px-5 pb-6 pt-5 sm:px-7 sm:pb-7 sm:pt-6">
            {/* Modal Header */}
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#C8E0F7] bg-[#EEF6FD] text-[#246FC1]">
                <KeyRound size={22} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#EEF6FD] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#1D5FA8]">
                    {env.APP_NAME} · Primer ingreso
                  </span>
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                    Única vez
                  </span>
                </div>
                <h1
                  id={titleId}
                  className="mt-2 text-lg font-extrabold leading-snug tracking-tight text-[#0C2540] sm:text-xl"
                >
                  Actualiza tu contraseña para continuar
                </h1>
                <p
                  id={descriptionId}
                  className="mt-1 text-xs leading-relaxed text-[#526B82] sm:text-[13px]"
                >
                  Cambia la contraseña temporal que recibiste por correo. Solo te pedimos este paso la primera vez que ingresas a tu cuenta de cliente.
                </p>
              </div>
            </div>

            {/* Client account identifier chip */}
            {usernameDisplay && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#DCEBF8] bg-[#F6FAFE] px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-[#246FC1] ring-1 ring-[#DCEBF8]">
                    <UserIcon size={15} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#647E96]">
                      Usuario de acceso
                    </p>
                    <p className="truncate text-sm font-bold tabular-nums text-[#0C2540]">
                      {usernameDisplay}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3C5873] ring-1 ring-[#DCEBF8]">
                  Cuenta de cliente
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-700"
                >
                  <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* Current temporary password */}
              <div className="space-y-1.5">
                <label
                  htmlFor="current-password"
                  className="block text-xs font-semibold text-[#1E3B57]"
                >
                  Contraseña temporal actual
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B86A0]"
                  />
                  <input
                    ref={currentInputRef}
                    id="current-password"
                    type={showCurrent ? "text" : "password"}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Ingresa la contraseña temporal del correo"
                    className="h-11 w-full rounded-xl border border-[#CBDDEE] bg-white pl-10 pr-11 text-sm text-[#0C2540] placeholder:text-[#8BA3BA] outline-none transition focus:border-[#246FC1] focus:ring-2 focus:ring-[#246FC1]/15"
                  />
                  <button
                    type="button"
                    aria-label={showCurrent ? "Ocultar contraseña temporal" : "Mostrar contraseña temporal"}
                    onClick={() => setShowCurrent((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6B86A0] transition hover:bg-[#EEF6FD] hover:text-[#1D5FA8]"
                  >
                    {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* New password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="new-password"
                    className="block text-xs font-semibold text-[#1E3B57]"
                  >
                    Nueva contraseña
                  </label>
                  {strengthMeta.label && (
                    <span className="text-[11px] font-semibold text-[#526B82]">
                      Seguridad: <span className="text-[#0C2540]">{strengthMeta.label}</span>
                    </span>
                  )}
                </div>
                <div className="relative">
                  <ShieldCheck
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B86A0]"
                  />
                  <input
                    id="new-password"
                    type={showNew ? "text" : "password"}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Mínimo 8 caracteres, letras y números"
                    className={cn(
                      "h-11 w-full rounded-xl border bg-white pl-10 pr-11 text-sm text-[#0C2540] placeholder:text-[#8BA3BA] outline-none transition focus:ring-2",
                      checks.sameAsCurrent
                        ? "border-red-300 focus:border-red-400 focus:ring-red-100"
                        : "border-[#CBDDEE] focus:border-[#246FC1] focus:ring-[#246FC1]/15",
                    )}
                  />
                  <button
                    type="button"
                    aria-label={showNew ? "Ocultar nueva contraseña" : "Mostrar nueva contraseña"}
                    onClick={() => setShowNew((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6B86A0] transition hover:bg-[#EEF6FD] hover:text-[#1D5FA8]"
                  >
                    {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {newPassword && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6F0F9]">
                    <div
                      className={cn("h-full rounded-full transition-all duration-300", strengthMeta.color)}
                      style={{ width: strengthMeta.width }}
                    />
                  </div>
                )}
                {checks.sameAsCurrent && (
                  <p className="text-[11px] font-medium text-red-600">
                    Debe ser diferente a tu contraseña temporal actual.
                  </p>
                )}
              </div>

              {/* Confirm new password */}
              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-password"
                  className="block text-xs font-semibold text-[#1E3B57]"
                >
                  Confirmar nueva contraseña
                </label>
                <div className="relative">
                  <ShieldCheck
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B86A0]"
                  />
                  <input
                    id="confirm-password"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Repite tu nueva contraseña"
                    className={cn(
                      "h-11 w-full rounded-xl border bg-white pl-10 pr-11 text-sm text-[#0C2540] placeholder:text-[#8BA3BA] outline-none transition focus:ring-2",
                      checks.mismatchConfirm
                        ? "border-red-300 focus:border-red-400 focus:ring-red-100"
                        : checks.matchesConfirm
                          ? "border-emerald-300 focus:border-emerald-400 focus:ring-emerald-100"
                          : "border-[#CBDDEE] focus:border-[#246FC1] focus:ring-[#246FC1]/15",
                    )}
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? "Ocultar confirmación" : "Mostrar confirmación"}
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6B86A0] transition hover:bg-[#EEF6FD] hover:text-[#1D5FA8]"
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {checks.mismatchConfirm && (
                  <p className="text-[11px] font-medium text-red-600">
                    Las contraseñas todavía no coinciden.
                  </p>
                )}
              </div>

              {/* Requirements checklist */}
              <ul className="grid grid-cols-1 gap-2 rounded-2xl border border-[#E2EEF9] bg-[#F8FBFE] p-3.5 sm:grid-cols-2">
                {requirementItems.map((item) => (
                  <li
                    key={item.label}
                    className={cn(
                      "flex items-center gap-2 text-xs transition-colors",
                      item.ok ? "font-semibold text-emerald-700" : "text-[#647E96]",
                    )}
                  >
                    {item.ok ? (
                      <CheckCircle2 size={15} aria-hidden="true" className="shrink-0 text-emerald-500" />
                    ) : (
                      <Circle size={15} aria-hidden="true" className="shrink-0 text-[#B8CCE0]" />
                    )}
                    <span>{item.label}</span>
                  </li>
                ))}
              </ul>

              <p className="rounded-xl bg-[#F1F7FD] px-3 py-2 text-[11px] leading-relaxed text-[#3B5975]">
                Al guardar, cerraremos esta sesión y te llevaremos al inicio de sesión para entrar con tu nueva contraseña. Si cierras sesión sin cambiarla, tu clave temporal seguirá activa.
              </p>

              {/* Actions */}
              <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleLogout}
                  disabled={submitting}
                  className="h-11 w-full rounded-xl border-[#CBDDEE] bg-white font-semibold text-[#3B5975] hover:bg-[#F3F8FD] hover:text-[#0C2540] sm:w-auto sm:px-5"
                >
                  <LogOut size={15} aria-hidden="true" className="mr-2" />
                  Cerrar sesión
                </Button>
                <Button
                  type="submit"
                  disabled={!canSubmit}
                  className="h-11 w-full rounded-xl bg-[#246FC1] font-semibold text-white shadow-md shadow-[#246FC1]/20 hover:bg-[#1D5FA8] disabled:opacity-50 sm:flex-1"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={16} aria-hidden="true" className="mr-2 animate-spin" />
                      Actualizando...
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={16} aria-hidden="true" className="mr-2" />
                      Actualizar contraseña
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
