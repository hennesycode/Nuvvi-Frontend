import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowLeftRight,
  Bell,
  Building2,
  ChevronDown,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  RefreshCw,
  Settings,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import apiClient from "@/api/client";
import { useCurrentUser, useLogout } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

export interface PortalCompany {
  id: string;
  tenant_id: number | null;
  legal_name: string;
  trade_name: string;
  nit: string;
  verification_digit: string;
  email: string;
  environment: string;
  local_status: string;
  onboarding_status: string;
  onboarding_status_label: string;
  role_label: string;
}

export interface PortalContextData {
  companies: PortalCompany[];
  active_company: PortalCompany | null;
  subscription: {
    id: number;
    status: string;
    plan_name: string;
    billing_cycle: string;
    current_period_start: string;
    current_period_end: string;
    price_snapshot: string;
    auto_renew: boolean;
    effective_limits: Record<string, any>;
    quota: {
      assigned_documents: number;
      consumed_documents: number;
      available_documents: number;
      consumption_percent: number;
      rollover_documents: number;
      sync_status: string;
    };
    payments: Array<{
      id: number;
      amount: string;
      status: string;
      payment_kind: string;
      payment_method: string;
      plan_name_snapshot: string;
      paid_at: string | null;
      created_at: string;
    }>;
  } | null;
}

const portalSections = [
  {
    title: "General",
    items: [{ to: "/app/dashboard", icon: LayoutDashboard, label: "Dashboard" }],
  },
  {
    title: "Documentos electrónicos",
    items: [
      { to: "/app/facturacion/nueva", icon: Plus, label: "Crear factura" },
      { to: "/app/facturacion", icon: FileText, label: "Facturas de venta", exact: true },
      { to: "/app/facturacion/borradores", icon: FileText, label: "Borradores" },
    ],
  },
  {
    title: "Gestión comercial",
    items: [{ to: "/app/clientes", icon: Users, label: "Clientes" }],
  },
  {
    title: "Inventario",
    items: [
      { to: "/app/inventario/productos", icon: Package, label: "Productos" },
      { to: "/app/inventario/existencias", icon: Package, label: "Existencias" },
      { to: "/app/inventario/movimientos", icon: RefreshCw, label: "Movimientos" },
      { to: "/app/inventario/traslados", icon: ArrowLeftRight, label: "Traslados" },
      { to: "/app/inventario/kardex", icon: Package, label: "Kardex" },
      { to: "/app/inventario/configuracion", icon: Settings, label: "Configuración" },
    ],
  },
  {
    title: "Mi empresa",
    items: [
      { to: "/app/suscripcion", icon: RefreshCw, label: "Mi suscripción" },
      { to: "/app/configuracion", icon: Settings, label: "Configuración" },
      { to: "/app/actividad", icon: Activity, label: "Actividad" },
    ],
  },
];

function PortalNavList({
  collapsed,
  pathname,
  onNavigate,
  canCreate,
}: {
  collapsed?: boolean;
  pathname: string;
  onNavigate: (to: string) => void;
  canCreate?: boolean;
}) {
  return (
    <nav className="flex-1 overflow-y-auto p-3 space-y-4">
      {canCreate && (
        <button
          type="button"
          onClick={() => onNavigate("/app/facturacion/nueva")}
          className={cn(
            "flex w-full items-center gap-2 rounded-xl bg-[#246FC1] text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#1F5FA8]",
            collapsed ? "justify-center px-0 py-3" : "px-3 py-2.5"
          )}
          title={collapsed ? "Crear factura" : undefined}
        >
          <Plus size={18} className="shrink-0" />
          {!collapsed && <span>Crear factura</span>}
        </button>
      )}
      {portalSections.map((section, idx) => (
        <div key={section.title} className="space-y-1">
          {collapsed ? (
            idx > 0 && <div className="mx-2 my-2 border-t border-[#D9ECFA]" />
          ) : (
            <div className="flex items-center gap-2 px-3 pt-1 pb-1">
              <span className="text-[10px] font-bold uppercase tracking-[0.09em] text-[#6C8398]">
                {section.title}
              </span>
              <span className="h-px flex-1 bg-[#EEF6FC]" />
            </div>
          )}
          {section.items.filter((item) => canCreate !== false || item.to !== "/app/facturacion/nueva").map((item) => {
            const exact = "exact" in item && item.exact;
            const isActive = exact ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <button
                key={item.to}
                onClick={() => onNavigate(item.to)}
                className={cn(
                  "flex items-center gap-3 w-full rounded-xl text-sm font-medium transition-all duration-200",
                  collapsed ? "justify-center px-0 py-3" : "px-3 py-2.5",
                  isActive
                    ? "bg-[#E8F0FE] text-[#246FC1]"
                    : "text-[#39566F] hover:bg-[#F8FCFF] hover:text-[#102F4B]"
                )}
                title={collapsed ? item.label : undefined}
              >
                <item.icon size={20} className="shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function PortalLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(() => localStorage.getItem("nuvvi_portal_company") || "");
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { logout } = useLogout();
  const { data: user } = useCurrentUser();
  const navigate = useNavigate();
  const location = useLocation();

  const contextQuery = useQuery({
    queryKey: ["portal-context", selectedCompanyId],
    queryFn: async () =>
      (
        await apiClient.get<PortalContextData>("/auth/portal-context/", {
          params: selectedCompanyId ? { company_id: selectedCompanyId } : undefined,
        })
      ).data,
  });

  const activeCompany = contextQuery.data?.active_company ?? null;
  const companies = contextQuery.data?.companies ?? [];
  const canCreateInvoices = ["Titular", "Owner", "Admin", "Accountant", "Seller"].includes(activeCompany?.role_label || "");

  useEffect(() => {
    if (!userMenuOpen) return;
    const closeOnOutside = (e: MouseEvent) => {
      if (!userMenuRef.current?.contains(e.target as Node)) setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutside);
    return () => document.removeEventListener("mousedown", closeOnOutside);
  }, [userMenuOpen]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="admin-theme flex h-dvh overflow-hidden bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col bg-white border-r border-[#D9ECFA] transition-all duration-300 shrink-0",
          collapsed ? "w-[72px]" : "w-[248px]"
        )}
      >
        <div className="flex items-center h-16 px-4 border-b border-[#D9ECFA] gap-3">
          <button onClick={() => navigate("/app/dashboard")} className="shrink-0">
            <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-8 w-8" />
          </button>
          {!collapsed && <span className="text-[#102F4B] font-bold text-sm font-manrope">NUVVI</span>}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={`ml-auto p-1 rounded-lg text-[#6C8398] hover:bg-[#F8FCFF] transition-colors ${collapsed ? "rotate-180 mx-auto" : ""}`}
          >
            <ChevronDown size={16} className={`${collapsed ? "-rotate-90" : "rotate-90"}`} />
          </button>
        </div>

        <PortalNavList
          collapsed={collapsed}
          pathname={location.pathname}
          onNavigate={(to) => navigate(to)}
          canCreate={canCreateInvoices}
        />

        <div className="p-3 border-t border-[#D9ECFA]">
          <button
            onClick={handleLogout}
            className={cn(
              "flex items-center gap-3 w-full rounded-xl text-sm font-medium text-[#6C8398] hover:text-[#C94455] hover:bg-[#FDE8E8] transition-all",
              collapsed ? "justify-center px-0 py-3" : "px-3 py-2.5"
            )}
            title={collapsed ? "Cerrar sesión" : undefined}
          >
            <LogOut size={18} />
            {!collapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="fixed top-0 left-0 bottom-0 z-50 w-[260px] bg-white flex flex-col shadow-2xl lg:hidden"
            >
              <div className="flex items-center justify-between h-16 px-4 border-b border-[#D9ECFA]">
                <div className="flex items-center gap-2.5">
                  <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-8 w-8" />
                  <span className="text-[#102F4B] font-bold text-sm font-manrope">NUVVI</span>
                </div>
                <button onClick={() => setMobileOpen(false)} className="p-2 rounded-lg text-[#6C8398] hover:bg-[#F8FCFF]">
                  <X size={20} />
                </button>
              </div>
              <PortalNavList
                pathname={location.pathname}
                onNavigate={(to) => {
                  navigate(to);
                  setMobileOpen(false);
                }}
                canCreate={canCreateInvoices}
              />
              <div className="p-3 border-t border-[#D9ECFA]">
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-[#6C8398] hover:text-[#C94455] hover:bg-[#FDE8E8] transition-all"
                >
                  <LogOut size={18} />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main content */}
      <div className="min-w-0 flex-1 flex flex-col overflow-hidden">
        <header className="flex items-center justify-between h-16 px-5 border-b border-[#D9ECFA] bg-white shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-2 rounded-lg text-[#39566F] hover:bg-[#F8FCFF] lg:hidden"
            >
              <Menu size={20} />
            </button>

            {activeCompany ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                  <Building2 size={17} />
                </div>
                <div className="min-w-0">
                  {companies.length > 1 ? (
                    <select
                      value={activeCompany.id}
                      onChange={(e) => {
                        setSelectedCompanyId(e.target.value);
                        localStorage.setItem("nuvvi_portal_company", e.target.value);
                      }}
                      className="max-w-[260px] truncate rounded-lg border border-transparent bg-transparent text-sm font-extrabold text-[#102F4B] outline-none hover:bg-[#F8FCFF] focus:border-[#D9ECFA]"
                    >
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.legal_name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="truncate text-sm font-extrabold text-[#102F4B]">{activeCompany.legal_name}</p>
                  )}
                  <p className="truncate text-[11px] text-[#6C8398]">
                    NIT {activeCompany.nit}
                    {activeCompany.verification_digit ? `-${activeCompany.verification_digit}` : ""} · {activeCompany.role_label}
                  </p>
                </div>
              </div>
            ) : (
              <span className="text-xs font-semibold text-[#6C8398]">Portal Empresarial</span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              aria-label="Notificaciones"
              className="p-2 rounded-lg text-[#6C8398] hover:bg-[#F8FCFF] transition-colors relative"
            >
              <Bell size={18} />
            </button>
            <div ref={userMenuRef} className="relative border-l border-[#D9ECFA] pl-3">
              <button
                type="button"
                onClick={() => setUserMenuOpen((cur) => !cur)}
                className="flex items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-[#F8FCFF]"
              >
                <div className="w-8 h-8 rounded-lg bg-[#E8F0FE] flex items-center justify-center text-[#246FC1] font-bold text-sm">
                  {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-bold text-[#102F4B]">{user?.full_name || "Usuario"}</p>
                  <p className="text-[10px] text-[#6C8398]">{activeCompany?.role_label || "Portal empresarial"}</p>
                </div>
                <ChevronDown size={14} className="text-[#6C8398]" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-2xl border border-[#D9ECFA] bg-white p-1.5 shadow-[0_12px_30px_rgba(16,47,75,0.12)]">
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate("/app/perfil");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#102F4B] hover:bg-[#F8FCFF]"
                  >
                    <UserCircle size={15} className="text-[#246FC1]" />
                    Mi perfil
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#C94455] hover:bg-[#FDE8E8]"
                  >
                    <LogOut size={15} />
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5 lg:p-6">
          <Outlet context={{ portal: contextQuery.data, isLoading: contextQuery.isLoading }} />
        </main>
      </div>
    </div>
  );
}
