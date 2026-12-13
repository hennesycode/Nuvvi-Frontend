import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, Package, Plus, ReceiptText, Search, Trash2, UserRound, UserRoundPlus } from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import type { InventoryPage } from "../inventoryMeta";
import { loadInventoryPages } from "../inventoryPagination";
import { activeStockLocations } from "../stockOptions";
import { useLocationStock, stockKey } from "../useLocationStock";
import { ClientModal } from "./ClientModal";
import type { ContactRow, InvoiceLineDraft } from "./billingTypes";
import type { ProductDetailRecord, ProductListRow, ProductLocationOption, ProductVariantRecord, ProductWarehouseOption } from "../products/productTypes";
import { ProductWizard } from "../products/ProductWizard";

const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";
const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

function formatMoney(value: number) {
  return money.format(Number.isFinite(value) ? value : 0);
}

export function InvoiceCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { portal, isLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const company = portal?.active_company;
  const companyId = company?.id || "";
  const companyName = company?.legal_name || "";
  const companyNit = company?.nit || "";
  const environment = company?.environment || "sandbox";
  const canManage = ["Titular", "Owner", "Admin", "Accountant", "Seller"].includes(company?.role_label || "");

  const [client, setClient] = useState<ContactRow | null>(null);
  const [consumerFinal, setConsumerFinal] = useState(false);
  const [clientQuery, setClientQuery] = useState("");
  const [clientSearch, setClientSearch] = useState("");
  const [clientResultsOpen, setClientResultsOpen] = useState(false);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<ContactRow | null>(null);
  const [warehouse, setWarehouse] = useState("");
  const [location, setLocation] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [addProduct, setAddProduct] = useState("");
  const [addVariant, setAddVariant] = useState("");
  const [addQuantity, setAddQuantity] = useState("1");
  const [lines, setLines] = useState<InvoiceLineDraft[]>([]);
  const [productWizardOpen, setProductWizardOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [message, setMessage] = useState("");

  const dirty = Boolean(client || consumerFinal || lines.length || clientQuery || productSearch || warehouse || location);

  useEffect(() => {
    if (!isLoading && !companyId) navigate("/app/facturacion", { replace: true });
  }, [isLoading, companyId, navigate]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    const timer = window.setTimeout(() => setClientSearch(clientQuery.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [clientQuery]);

  const options = useQuery({
    queryKey: ["invoice-options", companyId],
    enabled: Boolean(companyId),
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      const getAll = <T,>(resource: string) =>
        loadInventoryPages<T>(async (page) =>
          (
            await apiClient.get<InventoryPage<T>>(`/inventory/${resource}/`, {
              params: { company_id: companyId, page, page_size: 100 },
            })
          ).data
        );
      const [warehouses, locations] = await Promise.all([getAll<ProductWarehouseOption>("warehouses"), getAll<ProductLocationOption>("locations")]);
      return { warehouses, locations };
    },
  });

  const contacts = useQuery({
    queryKey: ["billing-contacts", companyId, clientSearch],
    enabled: Boolean(companyId) && clientSearch.length >= 2,
    retry: false,
    queryFn: async () =>
      (
        await apiClient.get<InventoryPage<ContactRow>>("/portal/contacts/", {
          params: { company_id: companyId, search: clientSearch, contact_type: "customer", is_active: true, page_size: 10 },
        })
      ).data,
  });

  const products = useQuery({
    queryKey: ["invoice-products", companyId, productSearch],
    enabled: Boolean(companyId) && productSearch.trim().length >= 2,
    retry: false,
    queryFn: async () =>
      (
        await apiClient.get<InventoryPage<ProductListRow>>("/inventory/products/", {
          params: { company_id: companyId, search: productSearch.trim(), page_size: 10, is_active: true },
        })
      ).data,
  });

  const detail = useQuery({
    queryKey: ["invoice-product-detail", companyId, addProduct],
    enabled: Boolean(companyId && addProduct),
    retry: false,
    queryFn: async () =>
      (await apiClient.get<ProductDetailRecord>(`/inventory/products/${addProduct}/`, { params: { company_id: companyId } })).data,
  });
  const variants = (detail.data?.variants || []).filter((variant) => variant.is_active !== false);
  const singleVariantId = variants.length === 1 ? variants[0].id : null;
  const variantOptions = variants.map((variant) => ({
    value: String(variant.id),
    label: [variant.sku, ...(variant.labels || [])].filter(Boolean).join(" · ") || `Variante ${variant.id}`,
  }));
  useEffect(() => {
    setAddVariant(singleVariantId ? String(singleVariantId) : "");
  }, [detail.data?.id, singleVariantId]);

  const availability = useLocationStock(companyId, [location], Boolean(location));
  const availableFor = (variant: string | number) => availability.data?.get(stockKey(variant, location)) ?? 0;

  const locations = activeStockLocations(options.data?.locations || [], options.data?.warehouses || []);
  const warehouseOptions = (options.data?.warehouses || []).filter((item) => item.is_active).map((item) => ({
    value: String(item.id),
    label: item.name,
    sublabel: item.code,
  }));
  const locationOptions = locations.filter((item) => !warehouse || String(item.warehouse) === warehouse).map((item) => ({
    value: String(item.id),
    label: item.path || item.name,
    sublabel: item.warehouse_name || "",
  }));

  const selectedVariant: ProductVariantRecord | undefined = variants.find((variant) => String(variant.id) === addVariant);
  const addAvailable = addVariant ? availableFor(addVariant) : 0;
  const isControlled = Boolean(location);
  const subtotal = lines.reduce((total, line) => total + Number(line.price || 0) * Number(line.quantity || 0) * (1 - Number(line.discount_percent || 0) / 100), 0);

  const leave = () => navigate("/app/facturacion");
  const requestClose = () => {
    if (dirty) setDiscardOpen(true);
    else leave();
  };

  const addLine = () => {
    setMessage("");
    if (!client && !consumerFinal) {
      setMessage("Selecciona un cliente o usa Consumidor final.");
      return;
    }
    if (!location) {
      setMessage("Selecciona el almacén y la ubicación de donde sale la mercancía.");
      return;
    }
    if (!detail.data || !selectedVariant || !addQuantity) {
      setMessage("Selecciona producto, variante y cantidad.");
      return;
    }
    const quantity = Number(addQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setMessage("La cantidad debe ser positiva.");
      return;
    }
    if (isControlled && quantity > addAvailable) {
      setMessage(`Solo hay ${addAvailable.toLocaleString("es-CO", { maximumFractionDigits: 3 })} unidades disponibles en esta ubicación.`);
      return;
    }
    const existing = lines.find((line) => line.variant === selectedVariant.id);
    if (existing) {
      const nextQuantity = Number(existing.quantity) + quantity;
      if (isControlled && nextQuantity > addAvailable) {
        setMessage("La cantidad acumulada supera las existencias disponibles.");
        return;
      }
      setLines((current) => current.map((line) => line.variant === selectedVariant.id ? { ...line, quantity: String(nextQuantity) } : line));
    } else {
      const taxes = detail.data.taxes || [];
      const taxLabel = taxes.length
        ? taxes.map((tax) => `${tax.name || "Impuesto"} ${Number(tax.rate || 0).toLocaleString("es-CO")}%`).join(" + ")
        : detail.data.tax_behavior === "exempt" ? "Exento" : detail.data.tax_behavior === "excluded" ? "Excluido" : "Sin impuesto";
      setLines((current) => [
        ...current,
        {
          key: Date.now(),
          variant: selectedVariant.id,
          product_name: detail.data?.name || "",
          variant_sku: selectedVariant.sku || "",
          quantity: String(quantity),
          price: String(selectedVariant.final_price ?? selectedVariant.base_price ?? 0),
          discount_percent: "0",
          tax_label: taxLabel,
          available: addAvailable,
        },
      ]);
    }
    setProductSearch("");
    setAddProduct("");
    setAddVariant("");
    setAddQuantity("1");
  };

  if (!isLoading && company && !canManage) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[#D9ECFA] bg-white p-6 text-center">
        <h1 className="text-lg font-extrabold text-[#102F4B]">Sin permiso para preparar facturas</h1>
        <p className="mt-2 text-sm text-[#526E85]">Tu rol actual ({company.role_label}) no puede crear facturas en esta empresa. Solicita acceso a un administrador.</p>
        <button type="button" className={`${primary} mt-4`} onClick={() => navigate("/app/facturacion")}>Volver a facturación</button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <button type="button" onClick={requestClose} className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#D9ECFA] bg-white text-[#246FC1] hover:bg-[#F4F9FD]" aria-label="Volver a facturación">
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">Nueva factura electrónica</h1>
            <p className="mt-1 text-sm text-[#526E85]">Prepara la venta con clientes, productos e impuestos reales. No se emite ni se descuenta stock en esta fase.</p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#39566F]">
              <span>{companyName}</span>
              <span aria-hidden="true">·</span>
              <span>{companyNit || "Sin NIT"}</span>
              <span aria-hidden="true">·</span>
              <span className={cn("rounded-full px-2.5 py-0.5 text-[10px] uppercase", environment === "production" ? "bg-[#D8F5EB] text-[#178C68]" : "bg-[#FFF4E0] text-[#8A5A12]")}>{environment}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-[#D9ECFA] bg-white px-4 py-3">
          <ReceiptText size={18} className="text-[#246FC1]" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">Documento</p>
            <p className="text-xs font-bold text-[#102F4B]">Factura electrónica de venta</p>
          </div>
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#102F4B]">Cliente</h2>
                <p className="text-xs text-[#526E85]">Busca un cliente existente o créalo sin salir de la factura.</p>
              </div>
              <span className={cn("rounded-full px-2.5 py-1 text-[10px] font-bold", consumerFinal ? "bg-[#FFF4E0] text-[#8A5A12]" : "bg-[#F4F9FD] text-[#526E85]")}>
                {consumerFinal ? "Consumidor final" : "Adquiriente"}
              </span>
            </div>
            {client ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F8FCFF] p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#102F4B]">{client.company_name}</p>
                  <p className="text-xs text-[#526E85]">{client.dni} · {client.email || "Sin correo"}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className={secondary} onClick={() => { setEditingContact(client); setClientModalOpen(true); }}>Editar</button>
                  <button type="button" className={secondary} onClick={() => setClient(null)}>Quitar</button>
                </div>
              </div>
            ) : consumerFinal ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FFF8E8] p-3 text-sm text-[#8A5A12]">
                <span>Venta a consumidor final (sin datos del adquiriente).</span>
                <button type="button" className={secondary} onClick={() => setConsumerFinal(false)}>Cambiar</button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
                  <input
                    className={`${field} pl-9`}
                    value={clientQuery}
                    onChange={(event) => { setClientQuery(event.target.value); setClientResultsOpen(true); }}
                    onFocus={() => setClientResultsOpen(true)}
                    placeholder="Buscar por nombre, NIT o cédula"
                    aria-label="Buscar cliente"
                  />
                </div>
                {clientResultsOpen && clientQuery.trim().length >= 2 && (
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-[#D9ECFA] bg-white">
                    {contacts.isLoading ? <p className="p-3 text-xs text-[#6C8398]">Buscando…</p> : contacts.isError ? <p className="p-3 text-xs text-[#9B2C3F]">No se pudo buscar clientes.</p> : !contacts.data?.results.length ? <p className="p-3 text-xs text-[#6C8398]">Sin coincidencias. Puedes crearlo.</p> : contacts.data.results.map((item) => (
                      <button key={item.id} type="button" className="block w-full border-b border-[#F1F8FF] p-3 text-left last:border-0 hover:bg-[#F8FCFF]" onClick={() => { setClient(item); setClientQuery(""); setClientResultsOpen(false); }}>
                        <span className="block text-sm font-bold text-[#102F4B]">{item.company_name}</span>
                        <span className="block text-xs text-[#526E85]">{item.dni} · {item.email || "Sin correo"}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondary} onClick={() => { setEditingContact(null); setClientModalOpen(true); }}><UserRoundPlus size={14} className="mr-1 inline" /> Crear cliente</button>
                  <button type="button" className={secondary} onClick={() => { setConsumerFinal(true); setClientQuery(""); }}><UserRound size={14} className="mr-1 inline" /> Consumidor final</button>
                </div>
              </div>
            )}
          </section>

          <section className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="sm:col-span-2 xl:col-span-1">
              <h2 className="text-sm font-extrabold text-[#102F4B]">Información general</h2>
              <p className="mt-1 text-xs text-[#526E85]">Resolución y numeración se configuran en la Fase 04.3.</p>
            </div>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Resolución
              <select className={field} disabled><option>Sin resolución configurada</option></select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Fecha
              <input className={field} value={new Date().toLocaleDateString("es-CO")} readOnly />
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Almacén
              <select className={field} value={warehouse} onChange={(event) => { setWarehouse(event.target.value); setLocation(""); }}>
                <option value="">Selecciona</option>
                {warehouseOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Ubicación
              <select className={field} value={location} onChange={(event) => setLocation(event.target.value)} disabled={!warehouse}>
                <option value="">Selecciona</option>
                {locationOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
          </section>

          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#102F4B]">Productos</h2>
                <p className="text-xs text-[#526E85]">Precio y disponibilidad real. Impuestos y descuentos se liquidan en la Fase 04.2.</p>
              </div>
              <button type="button" className={secondary} onClick={() => setProductWizardOpen(true)}><Plus size={14} className="mr-1 inline" /> Crear producto</button>
            </div>
            <div className="space-y-2">
              <div className="relative">
                <Package size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
                <input
                  className={`${field} pl-9`}
                  value={productSearch}
                  onChange={(event) => setProductSearch(event.target.value)}
                  placeholder="Buscar producto, SKU o escanear código"
                  aria-label="Buscar producto"
                />
              </div>
              {productSearch.trim().length >= 2 && (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-[#D9ECFA] bg-white">
                  {products.isLoading ? <p className="p-3 text-xs text-[#6C8398]">Buscando…</p> : !products.data?.results.length ? <p className="p-3 text-xs text-[#6C8398]">Sin productos.</p> : products.data.results.map((product) => (
                    <button key={product.id} type="button" className="flex w-full items-center justify-between gap-3 border-b border-[#F1F8FF] p-3 text-left last:border-0 hover:bg-[#F8FCFF]" onClick={() => { setAddProduct(String(product.id)); setProductSearch(""); }}>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-[#102F4B]">{product.name}</span>
                        <span className="block text-xs text-[#526E85]">{product.sku || "Sin SKU"} · {Number(product.total_stock || 0).toLocaleString("es-CO")} disponibles</span>
                      </span>
                      <span className="shrink-0 text-xs font-bold text-[#246FC1]">{formatMoney(Number(product.final_price ?? product.base_price ?? 0))}</span>
                    </button>
                  ))}
                </div>
              )}
              {detail.data && (
                <div className="grid gap-3 rounded-xl bg-[#F8FCFF] p-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="xl:col-span-2">
                    <p className="text-xs font-bold text-[#102F4B]">{detail.data.name}</p>
                    <p className="text-[11px] text-[#526E85]">{detail.data.taxes?.length ? detail.data.taxes.map((tax) => `${tax.name} ${tax.rate}%`).join(" + ") : detail.data.tax_behavior === "exempt" ? "Exento" : detail.data.tax_behavior === "excluded" ? "Excluido" : "Sin impuesto"}</p>
                  </div>
                  <div>
                    <span className="mb-1 block text-xs font-semibold text-[#39566F]">Variante</span>
                    {variants.length === 1 ? <p className="h-10 rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-sm">{variantOptions[0]?.label}</p> : <SearchableSelect ariaLabel="Variante de la factura" options={variantOptions} value={addVariant} onChange={setAddVariant} placeholder="Selecciona" />}
                  </div>
                  <label className="space-y-1 text-xs font-semibold text-[#39566F]">Cantidad
                    <input className={field} type="number" min="0.001" step="0.001" value={addQuantity} onChange={(event) => setAddQuantity(event.target.value)} />
                  </label>
                  <div className="flex items-end xl:col-span-4">
                    <button type="button" className={primary} onClick={addLine} disabled={!addVariant || !addQuantity || !location}>
                      <Plus size={14} className="mr-1 inline" /> Agregar a la factura
                    </button>
                    {addVariant && location && <span className="ml-3 text-xs text-[#526E85]">Disponible en origen: <b>{addAvailable.toLocaleString("es-CO", { maximumFractionDigits: 3 })}</b></span>}
                  </div>
                </div>
              )}
            </div>

            {!lines.length ? (
              <p className="mt-3 rounded-xl border border-dashed border-[#D9ECFA] p-5 text-center text-xs text-[#6C8398]">Aún no hay productos. Selecciona uno y agrega la cantidad.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-[#F8FCFF] text-[#6C8398]"><tr><th className="p-2">Producto</th><th className="p-2">Cantidad</th><th className="p-2 text-right">Precio</th><th className="p-2 text-right">Desc. %</th><th className="p-2">Impuesto</th><th className="p-2 text-right">Subtotal</th><th className="p-2" /></tr></thead>
                  <tbody className="divide-y divide-[#F1F8FF]">
                    {lines.map((line, index) => (
                      <tr key={line.key}>
                        <td className="p-2"><p className="font-bold text-[#102F4B]">{line.product_name}</p><p className="font-mono text-[10px] text-[#6C8398]">{line.variant_sku}</p></td>
                        <td className="p-2"><input aria-label={`Cantidad ${index + 1}`} className={`${field} h-9 w-24`} type="number" min="0.001" step="0.001" value={line.quantity} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, quantity: event.target.value } : item))} /></td>
                        <td className="p-2 text-right tabular-nums">{formatMoney(Number(line.price))}</td>
                        <td className="p-2"><input aria-label={`Descuento ${index + 1}`} className={`${field} h-9 w-20`} type="number" min="0" max="100" value={line.discount_percent} onChange={(event) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, discount_percent: event.target.value } : item))} /></td>
                        <td className="p-2 text-[11px] text-[#526E85]">{line.tax_label}</td>
                        <td className="p-2 text-right font-bold tabular-nums text-[#102F4B]">{formatMoney(Number(line.price) * Number(line.quantity || 0) * (1 - Number(line.discount_percent || 0) / 100))}</td>
                        <td className="p-2 text-right"><button type="button" aria-label={`Quitar ${line.product_name}`} className="rounded-lg p-2 text-[#9B2C3F] hover:bg-[#FDEBED]" onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}><Trash2 size={14} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 sm:grid-cols-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#102F4B]">Formas y medios de pago</h2>
              <p className="mt-1 text-xs text-[#526E85]">Se habilitan en la Fase 04.3 junto con la numeración fiscal.</p>
            </div>
            <div className="rounded-xl bg-[#F8FCFF] p-3 text-xs text-[#526E85]">
              <p className="flex items-center gap-2 font-bold text-[#39566F]"><AlertCircle size={14} /> Sin configuración de pago todavía</p>
              <p className="mt-1">No se registrará dinero recibido ni vencimientos en esta fase.</p>
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-[#D9ECFA] bg-[#FBFDFF] p-4">
            <h2 className="text-sm font-extrabold text-[#102F4B]">Emisor</h2>
            <dl className="mt-3 space-y-2 text-xs text-[#39566F]">
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">Razón social</dt><dd>{companyName}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">NIT</dt><dd>{companyNit || "—"}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">Ambiente</dt><dd className="capitalize">{environment}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">Documento</dt><dd>Factura electrónica de venta</dd></div>
            </dl>
          </section>
          <section className="sticky top-4 rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="flex items-center gap-2"><ReceiptText size={16} className="text-[#246FC1]" /><h2 className="text-sm font-extrabold text-[#102F4B]">Resumen preliminar</h2></div>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between text-[#526E85]"><dt>Referencias</dt><dd className="font-bold text-[#102F4B]">{lines.length}</dd></div>
              <div className="flex justify-between text-[#526E85]"><dt>Subtotal sin impuestos</dt><dd className="font-bold tabular-nums text-[#102F4B]">{formatMoney(subtotal)}</dd></div>
              <div className="flex justify-between border-t border-[#EEF6FC] pt-2 text-xs text-[#8A5A12]"><dt>Impuestos y descuentos globales</dt><dd className="font-bold">Fase 04.2</dd></div>
            </dl>
            <p className="mt-3 rounded-xl bg-[#FFF4E0] p-2 text-[11px] text-[#8A5A12]">Los valores no son un total fiscal definitivo. El backend recalculará impuestos, descuentos y redondeos antes de emitir.</p>
          </section>
        </aside>
      </div>

      {message && <p role="alert" className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-sm text-[#9B2C3F]">{message}</p>}

      <div className="sticky bottom-0 z-30 border-t border-[#D9ECFA] bg-white/95 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" className={secondary} onClick={requestClose}>Cancelar</button>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={secondary} disabled title="Disponible en la Fase 04.2">Guardar borrador</button>
            <button type="button" className={secondary} disabled title="Disponible en la Fase 04.3">Vista previa</button>
            <button type="button" className={primary} disabled title="La emisión se habilita en una fase posterior">Facturar</button>
          </div>
        </div>
      </div>

      <Modal open={discardOpen} onClose={() => setDiscardOpen(false)} title="Descartar factura" size="sm">
        <p className="text-sm text-[#39566F]">Hay datos sin guardar en esta factura. ¿Deseas descartarlos?</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondary} onClick={() => setDiscardOpen(false)}>Seguir editando</button>
          <button type="button" className={primary} onClick={() => { setDiscardOpen(false); leave(); }}>Descartar</button>
        </div>
      </Modal>

      {clientModalOpen && (
        <ClientModal
          open
          companyId={companyId}
          contact={editingContact}
          onClose={() => { setClientModalOpen(false); setEditingContact(null); }}
          onSelect={(selected) => { setClient(selected); setConsumerFinal(false); }}
        />
      )}
      {productWizardOpen && (
        <ProductWizard
          companyId={companyId}
          onClose={async () => {
            setProductWizardOpen(false);
            await queryClient.invalidateQueries({ queryKey: ["invoice-products", companyId] });
          }}
        />
      )}
    </div>
  );
}
