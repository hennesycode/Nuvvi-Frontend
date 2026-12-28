import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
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

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const checks = useMemo(() => {
    const hasLength = newPassword.length >= 8;
    const hasLetterAndNumber = /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
    const differentFromCurrent = Boolean(newPassword) && newPassword !== currentPassword;
    const matchesConfirm = Boolean(confirmPassword) && newPassword === confirmPassword;
    return { hasLength, hasLetterAndNumber, differentFromCurrent, matchesConfirm };
  }, [confirmPassword, currentPassword, newPassword]);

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
    if (!canSubmit) {
      setError("Completa los requisitos de seguridad antes de continuar.");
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
        "Contraseña actualizada. Inicia sesión nuevamente con tu número de documento y tu nueva contraseña.",
      );
      navigate("/login", { replace: true });
    } catch (err) {
      const msg = extractApiError(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const requirementItems = [
    { ok: checks.hasLength, label: "Mínimo 8 caracteres" },
    { ok: checks.hasLetterAndNumber, label: "Incluye letras y números" },
    { ok: checks.differentFromCurrent, label: "Diferente a tu contraseña temporal" },
    { ok: checks.matchesConfirm, label: "Las contraseñas coinciden" },
  ];

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0C1E33] p-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-36 -top-36 h-[440px] w-[440px] rounded-full bg-[#579BE9]/20 blur-[100px]" />
        <div className="absolute -bottom-32 -right-32 h-[380px] w-[380px] rounded-full bg-[#80B9F7]/15 blur-[90px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(87,155,233,0.08)_0%,_transparent_70%)]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative w-full max-w-md"
      >
        <div className="glass rounded-[28px] p-6 shadow-2xl shadow-[#579BE9]/10 sm:p-8">
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#579BE9]/20 text-[#94C8FC] ring-1 ring-[#579BE9]/30">
              <KeyRound size={26} aria-hidden="true" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#94C8FC]">
              {env.APP_NAME} · Primer ingreso
            </p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white">
              Crea tu nueva contraseña
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#BFD4EA]">
              Por seguridad, cambia la contraseña temporal que te enviamos por correo antes de entrar a tu panel. Al guardar, volverás a iniciar sesión.
            </p>
          </div>

          {usernameDisplay && (
            <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-[#D9ECFA]">
              <UserIcon size={15} aria-hidden="true" className="shrink-0 text-[#80B9F7]" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9BB8D6]">
                  Tu usuario de acceso
                </p>
                <p className="truncate font-bold tabular-nums text-white">{usernameDisplay}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200"
              >
                <AlertCircle size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="current-password" className="text-xs font-medium text-[#BFD4EA]">
                Contraseña temporal actual
              </label>
              <div className="relative">
                <Lock size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9BB8D6]" />
                <input
                  id="current-password"
                  type={showCurrent ? "text" : "password"}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Ingresa la clave del correo"
                  className="h-11 w-full rounded-xl border border-white/15 bg-white/5 pl-10 pr-10 text-sm text-white placeholder:text-white/40 outline-none transition focus:border-[#579BE9] focus:ring-2 focus:ring-[#579BE9]/30"
                />
                <button
                  type="button"
                  aria-label={showCurrent ? "Ocultar contraseña temporal" : "Mostrar contraseña temporal"}
                  onClick={() => setShowCurrent((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#9BB8D6] transition hover:text-white"
                >
                  {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-password" className="text-xs font-medium text-[#BFD4EA]">
                Nueva contraseña
              </label>
              <div className="relative">
                <ShieldCheck size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9BB8D6]" />
                <input
                  id="new-password"
                  type={showNew ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  className="h-11 w-full rounded-xl border border-white/15 bg-white/5 pl-10 pr-10 text-sm text-white placeholder:text-white/40 outline-none transition focus:border-[#579BE9] focus:ring-2 focus:ring-[#579BE9]/30"
                />
                <button
                  type="button"
                  aria-label={showNew ? "Ocultar nueva contraseña" : "Mostrar nueva contraseña"}
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#9BB8D6] transition hover:text-white"
                >
                  {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-password" className="text-xs font-medium text-[#BFD4EA]">
                Confirmar nueva contraseña
              </label>
              <div className="relative">
                <ShieldCheck size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9BB8D6]" />
                <input
                  id="confirm-password"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu nueva contraseña"
                  className="h-11 w-full rounded-xl border border-white/15 bg-white/5 pl-10 pr-10 text-sm text-white placeholder:text-white/40 outline-none transition focus:border-[#579BE9] focus:ring-2 focus:ring-[#579BE9]/30"
                />
                <button
                  type="button"
                  aria-label={showConfirm ? "Ocultar confirmación" : "Mostrar confirmación"}
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#9BB8D6] transition hover:text-white"
                >
                  {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <ul className="grid grid-cols-1 gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:grid-cols-2">
              {requirementItems.map((item) => (
                <li
                  key={item.label}
                  className={cn(
                    "flex items-center gap-1.5 text-[11px]",
                    item.ok ? "text-emerald-300" : "text-[#9BB8D6]",
                  )}
                >
                  <CheckCircle2
                    size={13}
                    aria-hidden="true"
                    className={cn("shrink-0", item.ok ? "text-emerald-400" : "text-white/25")}
                  />
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>

            <Button
              type="submit"
              disabled={!canSubmit}
              className="h-11 w-full rounded-xl bg-[#246FC1] font-semibold text-white shadow-lg shadow-[#246FC1]/25 hover:bg-[#1D5FA8] disabled:opacity-50"
            >
              {submitting ? "Guardando contraseña..." : "Guardar y volver a iniciar sesión"}
            </Button>

            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#9BB8D6] transition hover:text-white"
            >
              <LogOut size={14} aria-hidden="true" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
