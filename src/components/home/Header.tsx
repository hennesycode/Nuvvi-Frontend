import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, ChevronRight, ChevronDown } from "lucide-react";
import { MobileMenu } from "./MobileMenu";

const navLinks = [
  { label: "Soluciones", hasMega: true },
  { label: "Planes", href: "#planes" },
  { label: "Cómo funciona", href: "#como-funciona" },
  { label: "Para quién", href: "#perfiles" },
  { label: "Soporte", href: "#soporte" },
];

type MegaMenuItem = {
  name: string;
  desc: string;
  status: "available" | "soon" | "beta";
  href?: string;
  to?: string;
};

const megaMenuSections: Array<{ title: string; items: MegaMenuItem[] }> = [
  {
    title: "Documentos electrónicos",
    items: [
      { name: "Facturación electrónica", desc: "Crea, envía y consulta facturas, notas crédito y débito", status: "available", href: "#soluciones" },
      { name: "POS electrónico", desc: "Documentos equivalentes en caja y devoluciones", status: "available", href: "#soluciones" },
      { name: "Documento soporte", desc: "Para proveedores no obligados a facturar", status: "available", href: "#soluciones" },
      { name: "Eventos RADIAN", desc: "Recepción, acuses (030–034) y aceptación", status: "available", href: "#soluciones" },
      { name: "Nómina electrónica", desc: "Soporte de pago de nómina", status: "soon", href: "#soluciones" },
    ],
  },
  {
    title: "Gestión",
    items: [
      { name: "Ventas, compras e inventario", desc: "Centraliza movimientos, Kardex y terceros", status: "available", href: "#soluciones" },
      { name: "Conciliación de IVA", desc: "Detecta diferencias fiscales por período", status: "beta", href: "#como-funciona" },
      { name: "Dashboard multicliente", desc: "Administra varias empresas desde un solo lugar", status: "available", href: "#soluciones" },
    ],
  },
  {
    title: "Ayuda y API",
    items: [
      { name: "Nuvvi Developers API", desc: "Documentación API v1, SDKs y Webhooks", status: "available", to: "/facturacion/api/documentacion" },
      { name: "Asistente con IA", desc: "Orientación contextual en tiempo real", status: "beta", href: "#como-funciona" },
      { name: "Soporte técnico", desc: "Acompañamiento y guías de habilitación", status: "available", href: "#soporte" },
    ],
  },
];

const statusLabels: Record<string, string> = {
  available: "Disponible",
  soon: "Próximamente",
  beta: "Beta",
};

const statusColors: Record<string, string> = {
  available: "bg-[#D8F5EB] text-[#178C68]",
  soon: "bg-[#F5F0E6] text-[#B97812]",
  beta: "bg-[#E8F0FE] text-[#246FC1]",
};

export function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const megaContainerRef = useRef<HTMLDivElement | null>(null);

  const openMega = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setMegaOpen(true);
  };

  const scheduleCloseMega = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setMegaOpen(false);
      closeTimerRef.current = null;
    }, 140);
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMegaOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        megaContainerRef.current &&
        !megaContainerRef.current.contains(e.target as Node)
      ) {
        setMegaOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setMegaOpen(false);
  }, [location]);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith("#")) {
      e.preventDefault();
      const el = document.querySelector(href);
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? "bg-white/92 backdrop-blur-[16px] border-b border-[#D9ECFA] shadow-[0_1px_8px_rgba(79,159,240,0.06)]"
            : "bg-white/70 backdrop-blur-[6px] border-b border-transparent"
        }`}
      >
        <div className="relative max-w-[1240px] mx-auto px-5 md:px-8 lg:px-10 flex items-center justify-between" style={{ height: scrolled ? 72 : 76 }}>
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F9FF0] rounded-lg px-1"
            aria-label="Nuvvi inicio"
          >
            <img src="/logo-favicon-nuvvi.png" alt="" className="h-[38px] w-[38px]" />
            <span className="text-[#102F4B] font-bold text-lg tracking-tight font-manrope">NUVVI</span>
          </button>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Navegación principal">
            {navLinks.map((link) =>
              link.hasMega ? (
                <div
                  key={link.label}
                  ref={megaContainerRef}
                  onMouseEnter={openMega}
                  onMouseLeave={scheduleCloseMega}
                >
                  <button
                    type="button"
                    aria-expanded={megaOpen}
                    aria-haspopup="true"
                    onClick={() => (megaOpen ? setMegaOpen(false) : openMega())}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[15px] font-medium transition-colors ${
                      megaOpen ? "text-[#246FC1] bg-[#EDF8FF]" : "text-[#39566F] hover:text-[#102F4B] hover:bg-[#F8FCFF]"
                    }`}
                  >
                    <span>{link.label}</span>
                    <ChevronDown
                      size={15}
                      className={`transition-transform duration-200 ${megaOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  <AnimatePresence>
                    {megaOpen && <MegaMenu onClose={() => setMegaOpen(false)} />}
                  </AnimatePresence>
                </div>
              ) : (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={(e) => handleNavClick(e, link.href!)}
                  className="px-3.5 py-2 rounded-lg text-[15px] font-medium text-[#39566F] hover:text-[#102F4B] hover:bg-[#F8FCFF] transition-colors"
                >
                  {link.label}
                </a>
              )
            )}
          </nav>

          <div className="hidden lg:flex items-center gap-3">
            <button
              onClick={() => navigate("/login")}
              className="px-5 py-2.5 rounded-xl text-[15px] font-semibold text-[#39566F] hover:text-[#102F4B] hover:bg-[#F8FCFF] transition-all border border-transparent hover:border-[#D9ECFA]"
              aria-label="Iniciar sesión en Nuvvi"
            >
              Iniciar sesión
            </button>
            <button
              onClick={() => navigate("/comenzar")}
              className="px-5 py-2.5 rounded-xl text-[15px] font-semibold text-white bg-[#4F9FF0] hover:bg-[#348BE3] transition-all shadow-[0_2px_8px_rgba(79,159,240,0.25)] hover:shadow-[0_4px_12px_rgba(79,159,240,0.35)] flex items-center gap-1.5"
            >
              Comenzar
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="flex lg:hidden items-center gap-2">
            <button
              onClick={() => navigate("/login")}
              className="px-3.5 py-2 rounded-lg text-sm font-medium text-[#39566F] hover:text-[#102F4B] transition-colors"
            >
              Iniciar sesión
            </button>
            <button
              onClick={() => setMobileOpen(true)}
              className="p-2 rounded-lg text-[#39566F] hover:bg-[#F8FCFF] transition-colors"
              aria-label="Abrir menú"
            >
              <Menu size={22} />
            </button>
          </div>
        </div>
      </header>

      <MobileMenu open={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div style={{ height: 76 }} aria-hidden="true" />
    </>
  );
}

function MegaMenu({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();

  const handleSelect = (item: MegaMenuItem) => {
    onClose();
    if (item.to) {
      navigate(item.to);
      return;
    }
    if (item.href) {
      const el = document.querySelector(item.href);
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 top-full z-50 flex justify-center pt-3">
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        className="pointer-events-auto"
      >
        <div className="w-[860px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_20px_50px_rgba(16,47,75,0.12)] overflow-hidden">
          <div className="grid grid-cols-3 gap-6 p-6">
            {megaMenuSections.map((section) => (
              <div key={section.title} className="min-w-0">
                <h4 className="mb-3 border-b border-[#EDF8FF] pb-2 px-2 text-[11px] font-bold uppercase tracking-wider text-[#6C8398] whitespace-nowrap">
                  {section.title}
                </h4>
                <div className="space-y-1">
                  {section.items.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => handleSelect(item)}
                      className="group w-full rounded-xl border border-transparent px-2.5 py-2 text-left transition-all hover:border-[#D9ECFA] hover:bg-[#F6FAFE]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-[#102F4B] group-hover:text-[#246FC1]">
                          {item.name}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusColors[item.status]}`}
                        >
                          {statusLabels[item.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-snug text-[#6C8398]">{item.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-[#E6F1FA] bg-[#F8FCFF] px-6 py-3">
            <p className="text-xs text-[#6C8398]">
              Todo el ecosistema fiscal y operativo de Nuvvi en un solo lugar.
            </p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => handleSelect({ name: "Soluciones", desc: "", status: "available", href: "#soluciones" })}
                className="text-xs font-semibold text-[#246FC1] hover:text-[#102F4B] transition-colors"
              >
                Ver todas las soluciones →
              </button>
              <button
                type="button"
                onClick={() => handleSelect({ name: "Planes", desc: "", status: "available", href: "#planes" })}
                className="text-xs font-semibold text-[#102F4B] hover:text-[#246FC1] transition-colors"
              >
                Ver planes →
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
