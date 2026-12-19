import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion, MotionConfig } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import axios from "axios";
import { API_URL, env } from "@/config/env";
import { AmbientCloudSky3D } from "@/components/home/CloudFlight3D";
import { cn } from "@/lib/utils";

interface InvitationInfo {
  full_name: string;
  email: string;
  username?: string;
  identification_type?: string;
  identification_number?: string;
  is_company_account?: boolean;
}

export function CreatePasswordPage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [touched, setTouched] = useState({ password: false, confirmPassword: false });
  const [submitError, setSubmitError] = useState("");
  const [completed, setCompleted] = useState(false);

  const hasMinLen = password.length >= 8;
  const hasMatch = Boolean(confirmPassword) && password === confirmPassword;
  const isValid = hasMinLen && hasMatch;

  const invitationQuery = useQuery({
    queryKey: ["password-setup", token],
    queryFn: async () => {
      const { data } = await axios.get<InvitationInfo>(`${API_URL}/auth/set-password/${token}/`);
      return data;
    },
    retry: false,
    enabled: Boolean(token),
  });

  const setupMutation = useMutation({
    mutationFn: async () =>
      axios.post(`${API_URL}/auth/set-password/${token}/`, {
        password,
        password_confirm: confirmPassword,
      }),
    onSuccess: () => {
      setSubmitError("");
      setCompleted(true);
    },
    onError: (error: unknown) => {
      const msg = axios.isAxiosError(error)
        ? (error.response?.data as { detail?: string; password?: string[] } | undefined)?.detail ||
          (error.response?.data as { password?: string[] } | undefined)?.password?.[0] ||
          "No se pudo crear la contraseña."
        : "No se pudo crear la contraseña.";
      setSubmitError(msg);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched({ password: true, confirmPassword: true });
    setSubmitError("");
    if (!isValid) return;
    setupMutation.mutate();
  };

  const info = invitationQuery.data;
  const displayUsername = info?.username || info?.identification_number || info?.email || "";

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-screen items-center justify-center overflow-x-hidden px-4 py-12 font-sans antialiased text-[#102F4B]">
        <AmbientCloudSky3D />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-20 w-full max-w-md"
        >
          <div className="rounded-[26px] border border-[#D9ECFA] bg-white/95 p-6 shadow-[0_24px_64px_rgba(16,47,75,0.12)] backdrop-blur-xl sm:p-8">
            <div className="text-center">
              <Link to="/" className="inline-flex flex-col items-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D9ECFA] bg-white shadow-md">
                  <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-10 w-10" />
                </div>
                <span className="mt-3 font-manrope text-xl font-extrabold tracking-tight text-[#102F4B]">
                  {env.APP_NAME.toUpperCase()}
                </span>
              </Link>
              <p className="mt-1 text-xs font-semibold text-[#6C8398]">
                {info?.is_company_account === false
                  ? "Activación de cuenta administrativa"
                  : "Activación de tu cuenta Nuvvi"}
              </p>
            </div>

            {invitationQuery.isLoading && (
              <div className="mt-7 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-5 text-center text-sm text-[#526E85]">
                Validando enlace seguro...
              </div>
            )}

            {invitationQuery.isError && !completed && (
              <div className="mt-7 space-y-4 rounded-2xl border border-[#F8B4B4] bg-[#FEF2F2] p-5 text-center">
                <AlertCircle className="mx-auto text-[#C94455]" size={30} />
                <h2 className="font-manrope text-lg font-extrabold text-[#102F4B]">
                  Enlace no disponible
                </h2>
                <p className="text-xs leading-relaxed text-[#526E85]">
                  Este enlace no existe, expiró o ya fue utilizado. Si ya creaste tu contraseña, ingresa normalmente.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-5 py-3 text-sm font-bold text-white hover:bg-[#1B59A1]"
                >
                  Ir a iniciar sesión
                  <ArrowRight size={16} />
                </button>
              </div>
            )}

            {completed && (
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 24 }}
                className="mt-7 space-y-5 text-center"
              >
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68]">
                  <CheckCircle2 size={34} />
                </div>
                <div>
                  <h1 className="font-manrope text-2xl font-extrabold text-[#102F4B]">
                    ¡Contraseña creada correctamente!
                  </h1>
                  <p className="mt-1.5 text-sm text-[#526E85]">
                    Tu cuenta ya está activa y lista para empezar a usar Nuvvi.
                  </p>
                </div>
                {displayUsername && (
                  <div className="rounded-2xl border border-[#D9ECFA] bg-[#F6FAFE] p-4 text-left text-xs space-y-1">
                    <p className="font-bold uppercase tracking-wider text-[#6C8398]">Tu acceso</p>
                    <p className="text-sm text-[#102F4B]">
                      Usuario: <strong className="tabular-nums">{displayUsername}</strong>
                    </p>
                    {info?.email && <p className="text-[#526E85]">{info.email}</p>}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() =>
                    navigate("/login", {
                      replace: true,
                      state: { prefillEmail: displayUsername || info?.email },
                    })
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-6 py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] transition hover:bg-[#1B59A1]"
                >
                  Ir a iniciar sesión
                  <ArrowRight size={16} />
                </button>
              </motion.div>
            )}

            {info && !completed && (
              <motion.form
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 }}
                onSubmit={submit}
                noValidate
                className="mt-6 space-y-4"
              >
                {/* Verified User Summary */}
                <div className="rounded-2xl border border-[#BFDDFB] bg-[#EDF8FF]/80 p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#246FC1]">
                    <ShieldCheck size={15} />
                    Enlace seguro verificado
                  </div>
                  <p className="font-manrope text-base font-extrabold text-[#102F4B]">
                    {info.full_name}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#39566F]">
                    <span className="inline-flex items-center gap-1">
                      <UserCheck size={13} className="text-[#178C68]" />
                      Usuario: <strong className="tabular-nums">{displayUsername}</strong>
                    </span>
                    {info.identification_type && info.identification_number && (
                      <span className="text-[#6C8398] tabular-nums">
                        {info.identification_type} {info.identification_number}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#526E85] break-all">{info.email}</p>
                </div>

                {/* New Password */}
                <label className="block space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#39566F]">
                    Nueva contraseña *
                  </span>
                  <div className="relative">
                    <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6C8398]" />
                    <input
                      type={showPwd ? "text" : "password"}
                      autoComplete="new-password"
                      value={password}
                      onBlur={() => setTouched((c) => ({ ...c, password: true }))}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className={cn(
                        "h-11 w-full rounded-xl border bg-[#F8FCFF] pl-10 pr-10 text-sm font-medium text-[#102F4B] outline-none transition focus:bg-white",
                        touched.password && !hasMinLen
                          ? "border-[#DC2626] ring-2 ring-[#DC2626]/10"
                          : hasMinLen
                            ? "border-[#178C68] ring-2 ring-[#178C68]/10"
                            : "border-[#D9ECFA] focus:border-[#4F9FF0]",
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                      aria-label={showPwd ? "Ocultar contraseña" : "Ver contraseña"}
                    >
                      {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>

                {/* Confirm Password */}
                <label className="block space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#39566F]">
                    Confirmar contraseña *
                  </span>
                  <div className="relative">
                    <KeyRound size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6C8398]" />
                    <input
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onBlur={() => setTouched((c) => ({ ...c, confirmPassword: true }))}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite tu contraseña"
                      className={cn(
                        "h-11 w-full rounded-xl border bg-[#F8FCFF] pl-10 pr-10 text-sm font-medium text-[#102F4B] outline-none transition focus:bg-white",
                        touched.confirmPassword && !hasMatch
                          ? "border-[#DC2626] ring-2 ring-[#DC2626]/10"
                          : hasMatch
                            ? "border-[#178C68] ring-2 ring-[#178C68]/10"
                            : "border-[#D9ECFA] focus:border-[#4F9FF0]",
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                      aria-label={showConfirm ? "Ocultar contraseña" : "Ver contraseña"}
                    >
                      {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>

                {/* Live password checklist */}
                <div className="space-y-1 rounded-xl bg-[#F8FCFF] border border-[#E6F1FA] px-3.5 py-2.5 text-xs">
                  <p className={`flex items-center gap-1.5 font-medium ${hasMinLen ? "text-[#178C68]" : "text-[#6C8398]"}`}>
                    <Check size={13} strokeWidth={2.5} />
                    Mínimo 8 caracteres
                  </p>
                  <p className={`flex items-center gap-1.5 font-medium ${hasMatch ? "text-[#178C68]" : "text-[#6C8398]"}`}>
                    <Check size={13} strokeWidth={2.5} />
                    Ambas contraseñas coinciden
                  </p>
                </div>

                {submitError && (
                  <p className="flex items-center gap-1.5 rounded-xl border border-[#F8B4B4] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
                    <AlertCircle size={14} className="shrink-0" />
                    {submitError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={!isValid || setupMutation.isPending}
                  className={cn(
                    "inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold transition-all",
                    isValid && !setupMutation.isPending
                      ? "bg-[#246FC1] text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] hover:bg-[#1B59A1]"
                      : "cursor-not-allowed bg-[#D9ECFA] text-[#6C8398]",
                  )}
                >
                  {setupMutation.isPending ? "Guardando contraseña..." : "Crear contraseña"}
                  <ArrowRight size={16} />
                </button>
              </motion.form>
            )}
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
