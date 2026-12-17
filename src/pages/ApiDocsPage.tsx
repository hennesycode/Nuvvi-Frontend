import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  KeyRound,
  Menu,
  ReceiptText,
  Search,
  Server,
  ShieldCheck,
  Webhook,
  X,
} from "lucide-react";
import {
  API_BASE_URL,
  DOC_GROUPS,
  DOC_PAGES,
  buildPostmanCollectionJson,
  type DocParam,
  type HttpMethod,
} from "@/data/apiDocsData";

const METHOD_BADGE: Record<HttpMethod, string> = {
  GET: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  POST: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  PATCH: "border-sky-500/30 bg-sky-500/15 text-sky-300",
  DELETE: "border-rose-500/30 bg-rose-500/15 text-rose-300",
};

const QUICK_CARDS = [
  { id: "auth-headers", title: "Autenticación", desc: "Cómo autenticar peticiones con API Key Public y Secret.", icon: KeyRound },
  { id: "catalogs-get", title: "Catálogos DIAN", desc: "Obtén tipos de documento, impuestos, unidades y resoluciones.", icon: BookOpen },
  { id: "invoices-create", title: "Facturas", desc: "Crea, prepara, emite y descarga PDF/XML de facturas.", icon: ReceiptText },
  { id: "notes-create", title: "Notas Crédito y Débito", desc: "Anulaciones, devoluciones y ajustes sobre facturas validadas.", icon: FileText },
  { id: "radian-event", title: "RADIAN", desc: "Emite eventos 030–033 y aceptación tácita 034.", icon: ShieldCheck },
  { id: "webhooks-signature", title: "Webhooks", desc: "Notificaciones push en tiempo real firmadas con HMAC-SHA256.", icon: Webhook },
  { id: "colecciones", title: "Colecciones", desc: "Descarga la colección Postman v2.1 lista para probar.", icon: Code2 },
  { id: "limites", title: "Límite de request", desc: "Tasas recomendadas, idempotencia y buenas prácticas.", icon: Gauge },
  { id: "respuestas", title: "Respuestas del API", desc: "Códigos HTTP estándar y manejo de cupo agotado.", icon: Server },
];

function ParamTable({ title, items }: { title: string; items: DocParam[] }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-bold text-slate-100">{title}</h3>
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0D1424]">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="px-4 py-2.5 font-semibold">Campo</th>
              <th className="px-4 py-2.5 font-semibold">Tipo</th>
              <th className="px-4 py-2.5 font-semibold">Requerido</th>
              <th className="px-4 py-2.5 font-semibold">Descripción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {items.map((p) => (
              <tr key={p.name} className="hover:bg-slate-800/30">
                <td className="px-4 py-2.5 font-mono font-semibold text-sky-300">{p.name}</td>
                <td className="px-4 py-2.5 font-mono text-slate-400">{p.type}</td>
                <td className="px-4 py-2.5">
                  {p.required ? (
                    <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">Sí</span>
                  ) : (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">Opcional</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-slate-300">{p.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ApiDocsPage() {
  const [activeId, setActiveId] = useState<string>("indice");
  const [apiVersion, setApiVersion] = useState<"v1">("v1");
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    general: true,
    autenticacion: true,
    maestros: true,
    facturas: true,
    notas: true,
    radian: true,
    webhooks: true,
  });
  const [codeTab, setCodeTab] = useState<"curl" | "js" | "python">("curl");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeDoc = DOC_PAGES[activeId] || DOC_PAGES.indice;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return Object.values(DOC_PAGES)
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.path || "").toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q) ||
          p.group.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [search]);

  const selectDoc = (id: string) => {
    setActiveId(id);
    setMobileMenuOpen(false);
    setSearch("");
    setSearchFocused(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Silencio si el navegador bloquea el portapapeles
    }
  };

  const downloadPostman = () => {
    const blob = new Blob([buildPostmanCollectionJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nuvvi-api-v1-postman.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const availableTabs = useMemo(() => {
    const tabs: Array<{ id: "curl" | "js" | "python"; label: string; code: string }> = [];
    if (activeDoc.curlExample) tabs.push({ id: "curl", label: "cURL", code: activeDoc.curlExample });
    if (activeDoc.jsExample) tabs.push({ id: "js", label: "JavaScript", code: activeDoc.jsExample });
    if (activeDoc.pythonExample) tabs.push({ id: "python", label: "Python", code: activeDoc.pythonExample });
    return tabs;
  }, [activeDoc]);

  const currentCodeTab = availableTabs.find((t) => t.id === codeTab) || availableTabs[0];

  const sidebarContent = (
    <nav aria-label="Documentación Nuvvi API" className="space-y-4 px-3 py-4">
      {DOC_GROUPS.map((group) => {
        const isExpanded = expandedGroups[group.id] !== false;
        return (
          <div key={group.id}>
            {group.collapsible ? (
              <button
                type="button"
                onClick={() => setExpandedGroups((prev) => ({ ...prev, [group.id]: !isExpanded }))}
                className="flex w-full items-center justify-between px-2 py-1.5 text-left text-xs font-bold text-slate-200 hover:text-white"
              >
                <span>{group.label}</span>
                {isExpanded ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
              </button>
            ) : null}

            {(!group.collapsible || isExpanded) && (
              <ul className="mt-1 space-y-0.5">
                {group.items.map((itemId) => {
                  const item = DOC_PAGES[itemId];
                  if (!item) return null;
                  const isActive = activeId === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => selectDoc(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                          isActive
                            ? "bg-[#246FC1]/20 font-semibold text-sky-300 ring-1 ring-[#246FC1]/40"
                            : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                        }`}
                      >
                        <span className="truncate">{item.title}</span>
                        {item.method && (
                          <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${METHOD_BADGE[item.method]}`}>
                            {item.method}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#0B111E] text-slate-100">
      {/* Header superior */}
      <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-[#0B111E]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu size={18} />
            </button>
            <Link to="/facturacion/api/documentacion" className="flex items-center gap-2.5">
              <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-8 w-8 rounded-lg bg-white p-0.5" />
              <div className="leading-tight">
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold tracking-tight text-white">Nuvvi</span>
                  <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    Developers
                  </span>
                </div>
                <p className="hidden text-[10px] text-slate-400 sm:block">Facturación Electrónica API</p>
              </div>
            </Link>
          </div>

          {/* Buscador integrado */}
          <div className="relative flex-1 max-w-md">
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#11192B] px-3 py-2 focus-within:border-sky-500/60">
              <Search size={15} className="shrink-0 text-slate-400" />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar endpoints, facturas, notas, RADIAN..."
                className="w-full bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <kbd className="hidden rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
                Ctrl K
              </kbd>
            </div>

            {searchFocused && search.trim() && (
              <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-xl border border-slate-800 bg-[#11192B] shadow-2xl">
                {searchResults.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-400">Sin resultados para "{search}".</p>
                ) : (
                  <ul className="divide-y divide-slate-800/80">
                    {searchResults.map((res) => (
                      <li key={res.id}>
                        <button
                          type="button"
                          onMouseDown={() => selectDoc(res.id)}
                          className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-slate-800/70"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-100">{res.title}</p>
                            <p className="truncate font-mono text-[11px] text-slate-400">{res.path || res.group}</p>
                          </div>
                          {res.method && (
                            <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${METHOD_BADGE[res.method]}`}>
                              {res.method}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Versión + enlace al portal */}
          <div className="flex items-center gap-2">
            <select
              aria-label="Versión de la API"
              value={apiVersion}
              onChange={(e) => setApiVersion(e.target.value as "v1")}
              className="rounded-lg border border-slate-800 bg-[#11192B] px-2.5 py-1.5 text-xs font-bold text-slate-200 focus:outline-none"
            >
              <option value="v1">API v1</option>
            </select>
            <Link
              to="/app/configuracion"
              className="hidden items-center gap-1.5 rounded-lg bg-[#246FC1] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1F5FA8] sm:inline-flex"
            >
              Mis API Keys
              <ExternalLink size={12} />
            </Link>
          </div>
        </div>
      </header>

      {/* Drawer móvil */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 h-full w-72 overflow-y-auto border-r border-slate-800 bg-[#0B111E]">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <span className="text-sm font-extrabold text-white">Menú API Nuvvi</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="rounded-lg p-1 text-slate-400 hover:text-white">
                <X size={18} />
              </button>
            </div>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Layout 3 columnas */}
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 lg:grid-cols-[270px_1fr] xl:grid-cols-[270px_1fr_220px]">
        <aside className="hidden border-r border-slate-800/80 lg:block lg:min-h-[calc(100vh-4rem)]">
          <div className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto">{sidebarContent}</div>
        </aside>

        <main className="min-w-0 px-5 py-8 sm:px-10">
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="border-b border-slate-800 pb-5">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-400">{activeDoc.group}</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{activeDoc.title}</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{activeDoc.summary}</p>

              {activeDoc.method && activeDoc.path && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#11192B] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${METHOD_BADGE[activeDoc.method]}`}>
                      {activeDoc.method}
                    </span>
                    <code className="truncate font-mono text-xs text-slate-200">{`${API_BASE_URL}${activeDoc.path}`}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(`${API_BASE_URL}${activeDoc.path}`, "endpoint-url")}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    {copiedId === "endpoint-url" ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    {copiedId === "endpoint-url" ? "Copiado" : "Copiar URL"}
                  </button>
                </div>
              )}
            </div>

            <section id="sinopsis" className="space-y-3">
              <p className="text-sm leading-relaxed text-slate-300">{activeDoc.description}</p>
            </section>

            {/* Tarjetas de inicio cuando estamos en el Índice */}
            {activeDoc.id === "indice" && (
              <section id="accesos" className="grid gap-3.5 sm:grid-cols-2">
                {QUICK_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => selectDoc(card.id)}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#11192B]/80 p-4 text-left transition hover:border-sky-500/40 hover:bg-[#131E33]"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sky-300">
                        <card.icon size={16} />
                        <h2 className="text-sm font-bold text-white group-hover:text-sky-300">{card.title}</h2>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{card.desc}</p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-sky-400">
                      Explorar <ArrowRight size={12} />
                    </span>
                  </button>
                ))}
              </section>
            )}

            {/* Descarga de colección Postman */}
            {activeDoc.id === "colecciones" && (
              <div className="rounded-2xl border border-slate-800 bg-[#11192B] p-5">
                <h2 className="text-sm font-bold text-white">Colección Postman / Bruno (v2.1)</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Incluye todos los endpoints documentados de Nuvvi API v1 con variables de entorno listas para usar.
                </p>
                <button
                  type="button"
                  onClick={downloadPostman}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1F5FA8]"
                >
                  <Download size={14} />
                  Descargar colección JSON
                </button>
              </div>
            )}

            {activeDoc.headers && <ParamTable title="Cabeceras requeridas" items={activeDoc.headers} />}
            {activeDoc.params && <ParamTable title="Parámetros de consulta (Query)" items={activeDoc.params} />}
            {activeDoc.bodyParams && <ParamTable title="Cuerpo de la petición (JSON Body)" items={activeDoc.bodyParams} />}

            {activeDoc.notes && activeDoc.notes.length > 0 && (
              <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 p-4 text-xs text-sky-100">
                <p className="font-bold text-sky-300">Detalles importantes</p>
                <ul className="mt-2 space-y-1.5">
                  {activeDoc.notes.map((n, i) => (
                    <li key={i}>• {n}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Ejemplos de código */}
            {currentCodeTab && (
              <section id="ejemplo-peticion" className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Ejemplo de petición</h3>
                  <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#11192B] p-0.5">
                    {availableTabs.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setCodeTab(t.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                          currentCodeTab.id === t.id ? "bg-[#246FC1] text-white" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0D1424]">
                  <button
                    type="button"
                    onClick={() => copyToClipboard(currentCodeTab.code, "req-code")}
                    className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    {copiedId === "req-code" ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    {copiedId === "req-code" ? "Copiado" : "Copiar"}
                  </button>
                  <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-slate-200">
                    <code>{currentCodeTab.code}</code>
                  </pre>
                </div>
              </section>
            )}

            {/* Ejemplo de respuesta */}
            {activeDoc.responseExample && (
              <section id="ejemplo-respuesta" className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Respuesta esperada</h3>
                  {activeDoc.responseStatus && (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      {activeDoc.responseStatus}
                    </span>
                  )}
                </div>
                <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0D1424]">
                  <button
                    type="button"
                    onClick={() => copyToClipboard(activeDoc.responseExample || "", "res-code")}
                    className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    {copiedId === "res-code" ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    {copiedId === "res-code" ? "Copiado" : "Copiar"}
                  </button>
                  <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-emerald-200/90">
                    <code>{activeDoc.responseExample}</code>
                  </pre>
                </div>
              </section>
            )}
          </div>
        </main>

        {/* Columna derecha: En esta página */}
        <aside className="hidden border-l border-slate-800/80 px-4 py-8 xl:block">
          <div className="sticky top-24 space-y-2">
            <p className="text-xs font-extrabold text-white">En esta página</p>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li>
                <a href="#sinopsis" className="hover:text-sky-300">Sinopsis</a>
              </li>
              {activeDoc.id === "indice" && (
                <li>
                  <a href="#accesos" className="hover:text-sky-300">Accesos rápidos</a>
                </li>
              )}
              {currentCodeTab && (
                <li>
                  <a href="#ejemplo-peticion" className="hover:text-sky-300">Ejemplo de petición</a>
                </li>
              )}
              {activeDoc.responseExample && (
                <li>
                  <a href="#ejemplo-respuesta" className="hover:text-sky-300">Respuesta esperada</a>
                </li>
              )}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
