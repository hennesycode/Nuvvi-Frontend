import { useOutletContext } from "react-router-dom";
import { Building2, FileText, Package, Settings, Users } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { useCurrentUser } from "@/hooks/use-auth";

const icons = {
  facturas: FileText,
  clientes: Users,
  productos: Package,
  configuracion: Settings,
};

export function PortalModulePage({
  moduleKey,
  title,
  subtitle,
}: {
  moduleKey: keyof typeof icons;
  title: string;
  subtitle: string;
}) {
  const Icon = icons[moduleKey];
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const { data: user } = useCurrentUser();
  const company = portal?.active_company;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">{title}</h1>
        <p className="mt-0.5 text-sm text-[#6C8398]">{subtitle}</p>
      </div>

      {moduleKey === "configuracion" && company ? (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)] space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
              <Building2 size={16} className="text-[#246FC1]" />
              Empresa activa
            </h2>
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-[#6C8398]">Razón social</span>
                <p className="font-bold text-[#102F4B]">{company.legal_name}</p>
              </div>
              <div>
                <span className="text-[#6C8398]">NIT</span>
                <p className="font-bold text-[#102F4B]">
                  {company.nit}{company.verification_digit ? `-${company.verification_digit}` : ""}
                </p>
              </div>
              <div>
                <span className="text-[#6C8398]">Correo</span>
                <p className="font-bold text-[#102F4B]">{company.email}</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)] space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
              <Settings size={16} className="text-[#246FC1]" />
              Mi perfil de acceso
            </h2>
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-[#6C8398]">Nombre</span>
                <p className="font-bold text-[#102F4B]">{user?.full_name || "—"}</p>
              </div>
              <div>
                <span className="text-[#6C8398]">Correo</span>
                <p className="font-bold text-[#102F4B]">{user?.email || "—"}</p>
              </div>
              <div>
                <span className="text-[#6C8398]">Rol en la empresa</span>
                <p className="font-bold text-[#246FC1]">{company.role_label}</p>
              </div>
            </div>
          </section>
        </div>
      ) : (
        <section className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-[#C5DBEA] bg-white p-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]">
            <Icon size={22} />
          </div>
          <h2 className="mt-4 text-base font-extrabold text-[#102F4B]">{title}</h2>
          <p className="mt-1 max-w-md text-xs text-[#6C8398]">{subtitle}</p>
        </section>
      )}
    </div>
  );
}
