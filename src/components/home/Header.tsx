import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, ChevronRight } from "lucide-react";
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

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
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
        <div className="max-w-[1240px] mx-auto px-5 md:px-8 lg:px-10 flex items-center justify-between" style={{ height: scrolled ? 72 : 76 }}>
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
                  className="relative"
                  onMouseEnter={() => setMegaOpen(true)}
                  onMouseLeave={() => setMegaOpen(false)}
                >
                  <button
                    onClick={() => setMegaOpen(!megaOpen)}
                    className={`px-3.5 py-2 rounded-lg text-[15px] font-medium transition-colors ${
                      megaOpen ? "text-[#246FC1] bg-[#EDF8FF]" : "text-[#39566F] hover:text-[#102F4B] hover:bg-[#F8FCFF]"
                    }`}
                  >
                    {link.label}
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
              onClick={() => navigate("/login")}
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
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2 }}
      className="absolute top-full left-1/2 -translate-x-1/2 pt-2"
      onMouseLeave={onClose}
    >
      <div className="bg-white rounded-2xl border border-[#D9ECFA] shadow-[0_16px_48px_rgba(11,41,68,0.08)] p-6 flex gap-10 min-w-[740px]">
        {megaMenuSections.map((section) => (
          <div key={section.title} className="flex-1">
            <h4 className="text-xs font-semibold text-[#6C8398] uppercase tracking-wider mb-3 px-1">
              {section.title}
            </h4>
            <div className="space-y-1">
              {section.items.map((item) => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => handleSelect(item)}
                  className="w-full text-left flex flex-col px-3 py-2.5 rounded-xl hover:bg-[#F8FCFF] transition-colors group"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#102F4B] group-hover:text-[#246FC1]">{item.name}</span>
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${statusColors[item.status]}`}>
                      {statusLabels[item.status]}
                    </span>
                  </div>
                  <span className="text-xs text-[#6C8398] mt-0.5">{item.desc}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
