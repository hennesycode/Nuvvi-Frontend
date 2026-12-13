import { useNavigate, useOutletContext } from "react-router-dom";
import { ArrowRight, CheckCircle2, FileText, RefreshCw, ShieldCheck } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";

function formatDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat("es-CO", { dateStyle: "medium" }).format(d);
}

export function PortalDashboardPage() {
  const navigate = useNavigate();
  const { portal, isLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const company = portal?.active_company;
  const sub = portal?.subscription;

  return (
    <div className="mx-auto max-w-[1360px] space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">
          {company ? `Bienvenido, ${company.legal_name}` : "Dashboard empresarial"}
        </h1>
        <p className="mt-0.5 text-sm text-[#6C8398]">
          Resumen operativo de facturación electrónica y estado de tu suscripción
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
          <p className="text-xs font-bold uppercase tracking-wide text-[#6C8398]">Plan actual</p>
          <p className="mt-2 text-lg font-extrabold text-[#102F4B]">
            {isLoading ? "Cargando..." : sub?.plan_name || "Sin plan activo"}
          </p>
          <p className="mt-1 text-xs text-[#6C8398]">
            {sub ? `Vence el ${formatDate(sub.current_period_end)}` : "Contacta a soporte comercial"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
          <p className="text-xs font-bold uppercase tracking-wide text-[#6C8398]">Documentos disponibles</p>
          <p className="mt-2 text-lg font-extrabold text-[#178C68]">
            {sub ? sub.quota.available_documents : 0}
          </p>
          <p className="mt-1 text-xs text-[#6C8398]">
            {sub ? `${sub.quota.consumed_documents} de ${sub.quota.assigned_documents} consumidos` : "Sin cuota asignada"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
          <p className="text-xs font-bold uppercase tracking-wide text-[#6C8398]">Estado DIAN</p>
          <p className="mt-2 flex items-center gap-1.5 text-sm font-extrabold text-[#102F4B]">
            <CheckCircle2 size={16} className="text-[#246FC1]" />
            {company?.onboarding_status_label || "En configuración"}
          </p>
          <p className="mt-1 text-xs text-[#6C8398]">
            Ambiente: {company?.environment === "production" ? "Producción" : "Sandbox"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
          <p className="text-xs font-bold uppercase tracking-wide text-[#6C8398]">Rol de acceso</p>
          <p className="mt-2 flex items-center gap-1.5 text-sm font-extrabold text-[#102F4B]">
            <ShieldCheck size={16} className="text-[#246FC1]" />
            {company?.role_label || "Usuario"}
          </p>
          <p className="mt-1 text-xs text-[#6C8398]">Portal empresarial NUVVI</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => navigate("/app/facturas")}
          className="flex items-center justify-between rounded-2xl border border-[#D9ECFA] bg-white p-5 text-left shadow-[0_2px_12px_rgba(79,159,240,0.04)] transition-all hover:border-[#246FC1]/40 hover:bg-[#F8FCFF]"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
              <FileText size={20} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#102F4B]">Facturas electrónicas</p>
              <p className="text-xs text-[#6C8398]">Emisión y consulta de documentos DIAN</p>
            </div>
          </div>
          <ArrowRight size={18} className="text-[#246FC1]" />
        </button>

        <button
          type="button"
          onClick={() => navigate("/app/suscripcion")}
          className="flex items-center justify-between rounded-2xl border border-[#D9ECFA] bg-white p-5 text-left shadow-[0_2px_12px_rgba(79,159,240,0.04)] transition-all hover:border-[#246FC1]/40 hover:bg-[#F8FCFF]"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#D8F5EB] text-[#178C68]">
              <RefreshCw size={20} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#102F4B]">Mi suscripción</p>
              <p className="text-xs text-[#6C8398]">Vigencia, cuota de documentos e historial de pagos</p>
            </div>
          </div>
          <ArrowRight size={18} className="text-[#178C68]" />
        </button>
      </div>
    </div>
  );
}
