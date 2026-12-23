import { useEffect, useRef, useState } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Activity,
  PlugZap,
  Users,
  UserPlus,
  UserCog,
  CreditCard,
  RefreshCw,
  Plus,
  FileText,
  FileMinus2,
  FilePlus2,
  FileCheck2,
  Building2,
  Menu,
  X,
  LogOut,
  Bell,
  ChevronDown,
  UserCircle,
  Settings,
} from "lucide-react";
import { useLogout, useCurrentUser } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

type SidebarItem = {
  to: string;
  icon: typeof LayoutDashboard;
  label: string;
  superadminOnly?: boolean;
  exact?: boolean;
};

type SidebarSection = {
  title: string;
  items: SidebarItem[];
};

const sidebarSections: SidebarSection[] = [
  {
    title: "General",
    items: [
      { to: "/admin/dashboard", icon: LayoutDashboard, label: "Dashboard" },
    ],
  },
  {
    title: "Gestión comercial",
    items: [
      { to: "/admin/prospectos", icon: UserPlus, label: "Prospectos" },
      { to: "/admin/clientes", icon: Users, label: "Clientes" },
      { to: "/admin/planes", icon: CreditCard, label: "Planes", superadminOnly: true },
      { to: "/admin/suscripciones", icon: RefreshCw, label: "Suscripciones y Cobros" },
    ],
  },
  {
    title: "Facturación",
    items: [
      { to: "/admin/facturacion/nueva", icon: Plus, label: "Crear factura", superadminOnly: true },
      { to: "/admin/facturacion", icon: FileText, label: "Facturas", superadminOnly: true, exact: true },
      { to: "/admin/facturacion/notas-credito", icon: FileMinus2, label: "Notas crédito", superadminOnly: true },
      { to: "/admin/facturacion/notas-debito", icon: FilePlus2, label: "Notas débito", superadminOnly: true },
      { to: "/admin/facturacion/radian", icon: FileCheck2, label: "RADIAN", superadminOnly: true },
      { to: "/admin/facturacion/emisor", icon: Building2, label: "Emisor y Resoluciones", superadminOnly: true },
    ],
  },
  {
    title: "Control y sistema",
    items: [
      { to: "/admin/usuarios", icon: UserCog, label: "Usuarios", superadminOnly: true },
      { to: "/admin/conexion-proveedor", icon: PlugZap, label: "Conexión proveedor", superadminOnly: true },
      { to: "/admin/configuracion", icon: Settings, label: "Configuración", superadminOnly: true },
      { to: "/admin/actividad", icon: Activity, label: "Actividad" },
    ],
  },
];

function SidebarNavList({
  sections,
  collapsed,
  pathname,
  onNavigate,
}: {
  sections: SidebarSection[];
  collapsed?: boolean;
  pathname: string;
  onNavigate: (to: string) => void;
}) {
  return (
    <nav className="flex-1 overflow-y-auto p-3 space-y-4">
      {sections.map((section, idx) => (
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
          {section.items.map((item) => {
            const isActive = item.exact
              ? pathname === item.to
              : pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <button
                key={item.to}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => onNavigate(item.to)}
                className={cn(
                  "flex items-center gap-3 w-full rounded-xl text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1 [@media(pointer:coarse)]:min-h-11",
                  collapsed ? "justify-center px-0 py-3" : "px-3 py-2.5",
                  isActive
                    ? "bg-[#E8F0FE] text-[#246FC1] font-semibold"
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

export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { logout } = useLogout();
  const { data: user } = useCurrentUser();
  const navigate = useNavigate();
  const location = useLocation();
  const isSuperadmin = user?.is_superuser || user?.admin_role === "superadmin";
  const sections = sidebarSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.superadminOnly || isSuperadmin),
    }))
    .filter((section) => section.items.length > 0);

  useEffect(() => {
    if (!userMenuOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!userMenuRef.current?.contains(event.target as Node)) setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [userMenuOpen]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="admin-theme flex h-dvh overflow-hidden bg-background text-foreground">
      {/* Sidebar desktop */}
      <aside
        className={cn(
          "hidden lg:flex flex-col bg-white border-r border-[#D9ECFA] transition-all duration-300 shrink-0",
          collapsed ? "w-[72px]" : "w-[248px]"
        )}
      >
        <div className="flex items-center h-16 px-4 border-b border-[#D9ECFA] gap-3">
          <button onClick={() => navigate("/")} className="shrink-0">
            <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-8 w-8" />
          </button>
          {!collapsed && (
            <span className="text-[#102F4B] font-bold text-sm font-manrope">NUVVI</span>
          )}
          <button
            type="button"
            aria-label={collapsed ? "Expandir menú lateral" : "Contraer menú lateral"}
            onClick={() => setCollapsed(!collapsed)}
            className={`ml-auto p-1.5 rounded-lg text-[#6C8398] hover:bg-[#F8FCFF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] ${collapsed ? "rotate-180 mx-auto" : ""}`}
          >
            <ChevronDown size={16} className={`${collapsed ? "-rotate-90" : "rotate-90"}`} />
          </button>
        </div>

        <SidebarNavList
          sections={sections}
          collapsed={collapsed}
          pathname={location.pathname}
          onNavigate={(to) => navigate(to)}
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

      {/* Mobile sidebar overlay */}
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
                <button
                  type="button"
                  aria-label="Cerrar menú"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#6C8398] hover:bg-[#F8FCFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]"
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <SidebarNavList
                sections={sections}
                pathname={location.pathname}
                onNavigate={(to) => {
                  navigate(to);
                  setMobileOpen(false);
                }}
              />
              <div className="p-3 border-t border-[#D9ECFA]">
                <button onClick={handleLogout} className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-[#6C8398] hover:text-[#C94455] hover:bg-[#FDE8E8] transition-all">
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
        <header className="flex items-center justify-between h-16 px-4 sm:px-6 border-b border-[#D9ECFA] bg-white shrink-0">
          <button
            type="button"
            aria-label="Abrir menú de navegación"
            onClick={() => setMobileOpen(true)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#39566F] hover:bg-[#F8FCFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] lg:hidden"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <div />
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              aria-label="Notificaciones"
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl text-[#6C8398] hover:bg-[#F8FCFF] transition-colors relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
            >
              <Bell size={18} aria-hidden="true" />
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#C94455]" />
            </button>
            <div ref={userMenuRef} className="relative border-l border-[#D9ECFA] pl-3">
              <button
                type="button"
                onClick={() => setUserMenuOpen((current) => !current)}
                className="flex items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-[#F8FCFF]"
              >
                <div className="w-8 h-8 rounded-lg bg-[#E8F0FE] flex items-center justify-center text-[#246FC1] font-bold text-sm">
                  {user?.full_name?.charAt(0)?.toUpperCase() || "A"}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-semibold text-[#102F4B] leading-none">{user?.full_name || "Admin"}</p>
                  <p className="text-[10px] text-[#6C8398] leading-none mt-0.5">Administrador</p>
                </div>
                <ChevronDown size={14} className={`hidden sm:block text-[#6C8398] transition-transform ${userMenuOpen ? "rotate-180" : ""}`} />
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 top-[calc(100%+8px)] z-50 w-56 overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white p-2 shadow-[0_18px_45px_rgba(16,47,75,0.16)]"
                  >
                    <button
                      type="button"
                      onClick={() => { setUserMenuOpen(false); navigate("/admin/perfil"); }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#39566F] transition-colors hover:bg-[#F8FCFF] hover:text-[#102F4B]"
                    >
                      <UserCircle size={17} /> Mi perfil
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#C94455] transition-colors hover:bg-[#FDE8E8]"
                    >
                      <LogOut size={17} /> Cerrar sesión
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
