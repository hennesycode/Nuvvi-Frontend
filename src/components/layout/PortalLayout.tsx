import { useEffect, useRef, useState, type RefObject } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  ChevronDown,
  CreditCard,
  Eye,
  FileCheck2,
  FileMinus2,
  FilePenLine,
  FilePlus2,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Smartphone,
  Store,
  Truck,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import apiClient from "@/api/client";
import { useCurrentUser, useLogout } from "@/hooks/use-auth";
import { clearAdminBackup, exitClientImpersonation } from "@/lib/impersonation";
import { toast } from "@/lib/notify";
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
    plan_type?: string;
    is_nuvvipay_only?: boolean;
    billing_cycle: string;
    current_period_start: string;
    current_period_end: string;
    price_snapshot: string;
    auto_renew: boolean;
    effective_permissions?: Record<string, any>;
    effective_limits: Record<string, any>;
    quota: {
      assigned_documents: number;
      consumed_documents: number;
      committed_documents?: number;
      available_documents: number;
      consumption_percent: number;
      rollover_documents: number;
      sync_status: string;
      last_synced_at?: string | null;
      breakdown?: {
        by_module: Array<{ module: string; count: number }>;
        by_location: Array<{
          company: string;
          location: string;
          count: number;
          total: number;
          details?: {
            fev: number;
            electronic_notes: number;
            pos_sales: number;
            pos_returns: number;
            support_documents: number;
            adjustment_notes: number;
          };
        }>;
        nuvvi_validated_total: number;
        location_total_count?: number;
        in_flight_committed: number;
        external_or_unlinked: number;
      };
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
      { to: "/app/facturacion/notas-credito", icon: FileMinus2, label: "Notas crédito" },
      { to: "/app/facturacion/notas-debito", icon: FilePlus2, label: "Notas débito" },
      { to: "/app/facturacion/borradores", icon: FileText, label: "Borradores" },
      { to: "/app/facturacion/contingencias", icon: ShieldAlert, label: "Contingencias" },
      { to: "/app/radian", icon: FileCheck2, label: "RADIAN" },
    ],
  },
  {
    title: "Punto de venta",
    items: [
      { to: "/app/pos/nueva", icon: Plus, label: "Nueva venta" },
      { to: "/app/pos/ventas", icon: Receipt, label: "Ventas POS" },
      { to: "/app/pos/devoluciones", icon: RotateCcw, label: "Devoluciones" },
      { to: "/app/pos/cajas", icon: Store, label: "Cajas y turnos" },
      { to: "/app/pos/reportes", icon: BarChart3, label: "Reportes POS" },
    ],
  },
  {
    title: "Compras y gastos",
    items: [
      { to: "/app/compras/documento-soporte", icon: FileText, label: "Documento soporte" },
      { to: "/app/compras/notas-ajuste", icon: FilePenLine, label: "Notas de ajuste" },
    ],
  },
  {
    title: "Gestión comercial",
    items: [
      { to: "/app/clientes", icon: Users, label: "Clientes" },
      { to: "/app/cartera", icon: CreditCard, label: "Cartera" },
      { to: "/app/proveedores", icon: Truck, label: "Proveedores" },
    ],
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
    title: "NuvviPay",
    items: [
      { to: "/app/nuvvipay/configuracion", icon: Smartphone, label: "Configuración" },
      { to: "/app/nuvvipay/movimientos", icon: Activity, label: "Movimientos" },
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

function normalizeNavText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function PortalNavList({
  collapsed,
  pathname,
  onNavigate,
  canCreate,
  nuvvipayOnly,
  query,
  onQueryChange,
  searchRef,
  onExpandSearch,
}: {
  collapsed?: boolean;
  pathname: string;
  onNavigate: (to: string) => void;
  canCreate?: boolean;
  nuvvipayOnly?: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  searchRef?: RefObject<HTMLInputElement>;
  onExpandSearch?: () => void;
}) {
  const tokens = normalizeNavText(query).split(/\s+/).filter(Boolean);
  const sections = portalSections
    .filter((section) => !nuvvipayOnly || section.title === "NuvviPay")
    .map((section) => ({
      ...section,
      items: section.items
        .filter((item) => canCreate !== false || item.to !== "/app/facturacion/nueva")
        .filter((item) => {
          if (!tokens.length) return true;
          const haystack = normalizeNavText(`${item.label} ${section.title}`);
          return tokens.every((token) => haystack.includes(token));
        }),
    }))
    .filter((section) => section.items.length > 0);
  const hasQuery = tokens.length > 0;
  const resultCount = sections.reduce((total, section) => total + section.items.length, 0);
  const firstMatch = sections[0]?.items[0];
  return (
    <nav className="flex-1 overflow-y-auto p-3 space-y-4" aria-label="Menú del portal">
      {collapsed ? (
        <button
          type="button"
          onClick={onExpandSearch}
          className="flex w-full items-center justify-center rounded-xl border border-[#D9ECFA] bg-white py-3 text-[#6C8398] transition-colors hover:bg-[#F8FCFF] hover:text-[#102F4B]"
          title="Buscar en el menú"
          aria-label="Buscar en el menú"
        >
          <Search size={18} />
        </button>
      ) : (
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                onQueryChange("");
              }
              if (event.key === "Enter" && hasQuery && firstMatch) {
                event.preventDefault();
                onNavigate(firstMatch.to);
              }
            }}
            placeholder="Buscar en el menú…"
            aria-label="Buscar en el menú"
            aria-controls="portal-nav-results"
            className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-white pl-9 pr-9 text-sm text-[#102F4B] placeholder:text-[#8AA0B3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange("");
                searchRef?.current?.focus();
              }}
              aria-label="Limpiar búsqueda"
              title="Limpiar búsqueda"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6C8398] transition-colors hover:bg-[#F1F8FF] hover:text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]"
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {hasQuery ? `${resultCount} resultado${resultCount === 1 ? "" : "s"} en el menú` : ""}
      </span>
      <div id="portal-nav-results" className="space-y-4">
      {hasQuery && !sections.length ? (
        <div className="rounded-xl bg-[#FBFDFF] px-3 py-6 text-center text-xs text-[#6C8398]">
          <p>Sin resultados para “{query.trim()}”.</p>
          <button
            type="button"
            onClick={() => {
              onQueryChange("");
              searchRef?.current?.focus();
            }}
            className="mt-2 font-bold text-[#246FC1] underline"
          >
            Limpiar búsqueda
          </button>
        </div>
      ) : sections.map((section, idx) => (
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
      </div>
    </nav>
  );
}

export function PortalLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [navQuery, setNavQuery] = useState("");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(() => localStorage.getItem("nuvvi_portal_company") || "");
  const userMenuRef = useRef<HTMLDivElement>(null);
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const pendingSearchFocus = useRef(false);
  const { logout } = useLogout();
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const [exitingImpersonation, setExitingImpersonation] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // Al entrar a cualquier módulo, el buscador se limpia y el menú vuelve completo.
    setNavQuery("");
  }, [location.pathname]);

  useEffect(() => {
    if (!collapsed && pendingSearchFocus.current) {
      pendingSearchFocus.current = false;
      desktopSearchRef.current?.focus();
    }
  }, [collapsed]);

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
  const subscription = contextQuery.data?.subscription ?? null;
  const isNuvviPayOnly = Boolean(
    subscription?.is_nuvvipay_only ||
      subscription?.plan_type === "nuvvipay" ||
      subscription?.effective_permissions?.nuvvipay_only,
  );
  const canCreateInvoices =
    !isNuvviPayOnly && ["Titular", "Owner", "Admin", "Accountant", "Seller"].includes(activeCompany?.role_label || "");

  const isAllowedNuvviPayRoute =
    location.pathname.startsWith("/app/nuvvipay") || location.pathname === "/app/perfil";

  useEffect(() => {
    if (isNuvviPayOnly && !isAllowedNuvviPayRoute) {
      navigate("/app/nuvvipay/movimientos", { replace: true });
    }
  }, [isAllowedNuvviPayRoute, isNuvviPayOnly, navigate]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const closeOnOutside = (e: MouseEvent) => {
      if (!userMenuRef.current?.contains(e.target as Node)) setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutside);
    return () => document.removeEventListener("mousedown", closeOnOutside);
  }, [userMenuOpen]);

  const isImpersonating = Boolean(user?.impersonation?.active);
  const impersonatedCompanyName =
    user?.impersonation?.company_name || activeCompany?.legal_name || user?.full_name || "Cliente";

  const handleExitImpersonation = async () => {
    if (exitingImpersonation) return;
    setExitingImpersonation(true);
    const toastId = toast.loading("Cerrando vista de cliente", "Regresando a tu panel de administrador…");
    try {
      const restored = await exitClientImpersonation(queryClient);
      toast.dismiss(toastId);
      if (restored) {
        toast.success("Volviste a administrador", `Saliste de la vista de ${impersonatedCompanyName}.`);
        navigate("/admin/clientes", { replace: true });
      } else {
        toast.info("Sesión finalizada", "Inicia sesión nuevamente como administrador.");
        navigate("/login", { replace: true });
      }
    } finally {
      setExitingImpersonation(false);
    }
  };

  const handleLogout = () => {
    clearAdminBackup();
    logout();
    navigate("/login");
  };

  return (
    <div className="admin-theme flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      {isImpersonating && (
        <div
          role="status"
          aria-live="polite"
          className="relative z-50 flex h-9 shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-[#0C1E33] via-[#153A63] to-[#1D5FA8] px-3 text-white shadow-[0_2px_10px_rgba(12,30,51,0.25)] sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.85)]" aria-hidden="true" />
            <Eye size={13} aria-hidden="true" className="hidden shrink-0 text-[#94C8FC] sm:block" />
            <span className="truncate font-medium text-[#D9ECFA]">
              Estás en el modo vista del cliente{" "}
              <strong className="font-extrabold text-white">{impersonatedCompanyName}</strong>
            </span>
          </div>
          <button
            type="button"
            disabled={exitingImpersonation}
            onClick={() => void handleExitImpersonation()}
            className="inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/25 bg-white/15 px-2.5 text-[11px] font-bold text-white transition-all hover:bg-white hover:text-[#0C1E33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:opacity-60"
          >
            {exitingImpersonation ? (
              <Loader2 size={12} aria-hidden="true" className="animate-spin" />
            ) : (
              <ArrowLeft size={12} aria-hidden="true" />
            )}
            <span>{exitingImpersonation ? "Volviendo…" : "Volver a administrador"}</span>
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col bg-white border-r border-[#D9ECFA] transition-all duration-300 shrink-0",
          collapsed ? "w-[72px]" : "w-[248px]"
        )}
      >
        <div className="flex items-center h-16 px-4 border-b border-[#D9ECFA] gap-3">
          <button onClick={() => navigate(isNuvviPayOnly ? "/app/nuvvipay/movimientos" : "/app/dashboard")} className="shrink-0">
            <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-8 w-8" />
          </button>
          {!collapsed && <span className="text-[#102F4B] font-bold text-sm font-manrope">NUVVI</span>}
          <button
            onClick={() => {
              setNavQuery("");
              setCollapsed(!collapsed);
            }}
            className={`ml-auto p-1 rounded-lg text-[#6C8398] hover:bg-[#F8FCFF] transition-colors ${collapsed ? "rotate-180 mx-auto" : ""}`}
            aria-label={collapsed ? "Expandir menú" : "Colapsar menú"}
          >
            <ChevronDown size={16} className={`${collapsed ? "-rotate-90" : "rotate-90"}`} />
          </button>
        </div>

        <PortalNavList
          collapsed={collapsed}
          pathname={location.pathname}
          onNavigate={(to) => {
            setNavQuery("");
            navigate(to);
          }}
          canCreate={canCreateInvoices}
          nuvvipayOnly={isNuvviPayOnly}
          query={navQuery}
          onQueryChange={setNavQuery}
          searchRef={desktopSearchRef}
          onExpandSearch={() => {
            pendingSearchFocus.current = true;
            setCollapsed(false);
          }}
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
                <button onClick={() => setMobileOpen(false)} className="p-2 rounded-lg text-[#6C8398] hover:bg-[#F8FCFF]" aria-label="Cerrar menú">
                  <X size={20} />
                </button>
              </div>
              <PortalNavList
                pathname={location.pathname}
                onNavigate={(to) => {
                  setNavQuery("");
                  navigate(to);
                  setMobileOpen(false);
                }}
                canCreate={canCreateInvoices}
                nuvvipayOnly={isNuvviPayOnly}
                query={navQuery}
                onQueryChange={setNavQuery}
                searchRef={mobileSearchRef}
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
              aria-label="Abrir menú"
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
          {isNuvviPayOnly && !isAllowedNuvviPayRoute ? (
            <div className="mx-auto max-w-xl rounded-3xl border border-[#D9ECFA] bg-white p-8 text-center">
              <p className="font-manrope text-sm font-bold text-[#102F4B]">Redirigiendo a NuvviPay…</p>
            </div>
          ) : (
            <Outlet context={{ portal: contextQuery.data, isLoading: contextQuery.isLoading }} />
          )}
        </main>
      </div>
      </div>
    </div>
  );
}
