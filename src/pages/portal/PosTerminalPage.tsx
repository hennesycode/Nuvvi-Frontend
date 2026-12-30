import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Barcode,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  Grid,
  List,
  Maximize2,
  Minimize2,
  Minus,
  PauseCircle,
  Percent,
  Play,
  Plus,
  Search,
  ShoppingCart,
  Star,
  Store,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { PosCheckoutModal } from "@/components/pos/PosCheckoutModal";
import { PosSaleDetailModal } from "@/components/pos/PosSaleDetailModal";
import { PosSaleResultModal } from "@/components/pos/PosSaleResultModal";
import { Modal } from "@/components/ui/Modal";
import { computeMoney, formatMoneyCOP, type MoneyResult, type MoneyTax } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { classifyFiscalRequestError, resolveFiscalFeedback } from "@/utils/fiscalFeedback";
import {
  posApi,
  type PosCatalogItem,
  type PosCatalogResponse,
  type PosCatalogVariant,
  type PosSale,
} from "@/services/posApi";

type CartLine = {
  key: string;
  product_id: number;
  variant_id: number;
  product_name: string;
  variant_sku: string;
  variant_label: string;
  barcode: string;
  unit_code: string;
  unit_name: string;
  allow_decimal: boolean;
  available_stock: number;
  quantity: string;
  unit_price: string;
  original_unit_price: string;
  price_includes_tax: boolean;
  tax_behavior: string;
  taxes: MoneyTax[];
  discount_type: "" | "percent" | "amount";
  discount_value: string;
  notes: string;
};

export default function PosTerminalPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const navigate = useNavigate();
  const companyId = portal?.active_company?.id || "";
  const queryClient = useQueryClient();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [selectedRegisterId, setSelectedRegisterId] = useState("");
  const [viewMode, setViewMode] = useState<"visual" | "compact">("visual");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));

  const [activeSaleId, setActiveSaleId] = useState<string | null>(null);
  const [activeSaleVersion, setActiveSaleVersion] = useState<number | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState<{ id: string | null; name: string; dni: string }>({
    id: null,
    name: "Consumidor final",
    dni: "222222222222",
  });
  const [generalDiscount, setGeneralDiscount] = useState<{ type: "" | "percent" | "amount"; value: string }>({
    type: "",
    value: "0",
  });
  const [saleNotes, setSaleNotes] = useState("");

  // Modales
  const [openShiftModal, setOpenShiftModal] = useState(false);
  const [openingCash, setOpeningCash] = useState("0");
  const [variantModalProduct, setVariantModalProduct] = useState<PosCatalogItem | null>(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({ company_name: "", dni: "", email: "", mobile: "" });
  const [lineDiscountTarget, setLineDiscountTarget] = useState<CartLine | null>(null);
  const [lineDiscForm, setLineDiscForm] = useState({ type: "percent" as "percent" | "amount", value: "0" });
  const [generalDiscOpen, setGeneralDiscOpen] = useState(false);
  const [generalDiscForm, setGeneralDiscForm] = useState({ type: "percent" as "" | "percent" | "amount", value: "0" });
  const [priceModalTarget, setPriceModalTarget] = useState<CartLine | null>(null);
  const [priceForm, setPriceForm] = useState("");
  const [suspendedOpen, setSuspendedOpen] = useState(false);
  const [discardConfirmId, setDiscardConfirmId] = useState<string | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutIdemKey, setCheckoutIdemKey] = useState<string>("");
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [resultSale, setResultSale] = useState<PosSale | null>(null);
  const [detailSale, setDetailSale] = useState<PosSale | null>(null);
  const [recoveringSale, setRecoveringSale] = useState(false);
  const [busySave, setBusySave] = useState(false);

  useEffect(() => {
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    return () => {
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
    };
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const ctxQuery = useQuery({
    queryKey: ["pos-terminal-context", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.getTerminalContext(companyId),
  });

  const ctx = ctxQuery.data;
  const registers = useMemo(() => ctx?.registers || [], [ctx]);

  useEffect(() => {
    if (!ctx) return;
    if (registers.length === 1 && selectedRegisterId !== registers[0].id) {
      setSelectedRegisterId(registers[0].id);
    } else if (registers.length > 1 && !selectedRegisterId) {
      const withShift = registers.find((r) => r.open_shift);
      if (withShift) setSelectedRegisterId(withShift.id);
    }
  }, [ctx, registers, selectedRegisterId]);

  const activeRegister = registers.find((r) => r.id === selectedRegisterId) || null;
  const hasOpenShift = Boolean(activeRegister?.open_shift);

  useEffect(() => {
    if (activeRegister && ctx?.config.require_open_shift && !activeRegister.open_shift) {
      setOpenShiftModal(true);
    }
  }, [activeRegister, ctx?.config.require_open_shift]);

  const catalogQuery = useQuery<PosCatalogResponse>({
    queryKey: ["pos-catalog", companyId, selectedRegisterId, debouncedQuery, categoryId, favoritesOnly, page],
    enabled: Boolean(companyId && selectedRegisterId),
    placeholderData: (prev) => prev,
    queryFn: ({ signal }) =>
      posApi.searchCatalog(
        companyId,
        {
          register_id: selectedRegisterId,
          q: debouncedQuery,
          category_id: categoryId,
          favorites_only: favoritesOnly,
          page,
          page_size: 24,
        },
        signal
      ),
  });

  const customersQuery = useQuery({
    queryKey: ["pos-customers", companyId, customerSearch],
    enabled: Boolean(companyId && customerModalOpen),
    queryFn: () => posApi.searchCustomers(companyId, customerSearch),
  });

  const suspendedQuery = useQuery({
    queryKey: ["pos-suspended-sales", companyId],
    enabled: Boolean(companyId && suspendedOpen),
    queryFn: () => posApi.listSuspendedSales(companyId),
  });

  const moneyResult = useMemo<MoneyResult>(() => {
    const empty: MoneyResult = {
      lines: [],
      subtotal_gross: 0,
      line_discount_total: 0,
      global_discount_total: 0,
      subtotal_net: 0,
      tax_total: 0,
      total: 0,
      tax_exclusive_amount: 0,
      tax_inclusive_amount: 0,
      payable_amount: 0,
      tax_groups: [],
      global_discount_input: { type: generalDiscount.type || "", value: Number(generalDiscount.value || 0) },
    };
    if (cart.length === 0) return empty;
    try {
      return computeMoney(
        cart.map((l) => ({
          quantity: l.quantity,
          unit_price: l.unit_price,
          price_includes_tax: l.price_includes_tax,
          taxes: l.taxes,
          discount_type: l.discount_type,
          discount_value: l.discount_value,
          tax_behavior: l.tax_behavior,
        })),
        generalDiscount.type ? generalDiscount : undefined
      );
    } catch {
      return empty;
    }
  }, [cart, generalDiscount]);

  const addVariantToCart = (item: PosCatalogItem, variant: PosCatalogVariant) => {
    const avail = Number(variant.available_stock || 0);
    if (activeRegister?.location_id && avail <= 0) {
      inventoryToast.error(`Producto agotado en esta caja (${item.name}).`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.variant_id === variant.id);
      if (idx >= 0) {
        const cur = prev[idx];
        const nextQty = Number(cur.quantity || 0) + 1;
        if (activeRegister?.location_id && nextQty > avail) {
          inventoryToast.error(`Stock máximo disponible: ${avail}.`);
          return prev;
        }
        const clone = [...prev];
        clone[idx] = { ...cur, quantity: String(nextQty) };
        return clone;
      }
      return [
        ...prev,
        {
          key: `${variant.id}-${Date.now()}`,
          product_id: item.id,
          variant_id: variant.id,
          product_name: item.name,
          variant_sku: variant.sku,
          variant_label: variant.label,
          barcode: variant.barcode,
          unit_code: item.unit_code,
          unit_name: item.unit_name,
          allow_decimal: item.allow_decimal,
          available_stock: avail,
          quantity: "1",
          unit_price: variant.price,
          original_unit_price: variant.price,
          price_includes_tax: variant.price_includes_tax,
          tax_behavior: item.tax_behavior,
          taxes: item.taxes.map((t) => ({
            tax_id: t.tax_id,
            code: t.code,
            name: t.name,
            rate: t.rate,
            fixed_amount: t.fixed_amount,
            kind: t.kind,
          })),
          discount_type: "",
          discount_value: "0",
          notes: "",
        },
      ];
    });
  };

  const handleBarcodeEnter = async () => {
    const code = searchInput.trim();
    if (!code || !selectedRegisterId) return;
    try {
      const res = await posApi.searchCatalog(companyId, {
        register_id: selectedRegisterId,
        q: code,
        page: 1,
        page_size: 10,
      });
      if (res.exact_match) {
        const item = res.results.find((r) => r.id === res.exact_match?.product_id) || res.results[0];
        if (item) {
          addVariantToCart(item, res.exact_match.variant);
          setSearchInput("");
          setDebouncedQuery("");
          searchInputRef.current?.focus();
          return;
        }
      }
      if (res.results.length === 1 && res.results[0].variants.length === 1) {
        addVariantToCart(res.results[0], res.results[0].variants[0]);
        setSearchInput("");
        setDebouncedQuery("");
        searchInputRef.current?.focus();
      } else if (res.results.length === 0) {
        inventoryToast.error(`Código o referencia "${code}" no encontrado.`);
      } else {
        inventoryToast.info(`Se encontraron ${res.results.length} coincidencias; selecciona la referencia.`);
      }
    } catch {
      inventoryToast.error("No se pudo consultar el código.");
    }
  };

  const handleSuspendSale = async () => {
    if (!selectedRegisterId || cart.length === 0 || busySave) return;
    setBusySave(true);
    try {
      await posApi.saveOrSuspendSale(
        companyId,
        {
          register_id: selectedRegisterId,
          customer_id: customer.id,
          document_mode: ctx?.config.default_document_mode || "pos_equivalent",
          general_discount_type: generalDiscount.type,
          general_discount_value: generalDiscount.value,
          notes: saleNotes,
          suspend: true,
          version: activeSaleVersion,
          lines: cart.map((l) => ({
            variant_id: l.variant_id,
            quantity: l.quantity,
            unit_price: l.unit_price,
            discount_type: l.discount_type,
            discount_value: l.discount_value,
            notes: l.notes,
          })),
        },
        activeSaleId
      );
      setCart([]);
      setActiveSaleId(null);
      setActiveSaleVersion(null);
      setGeneralDiscount({ type: "", value: "0" });
      setSaleNotes("");
      setCustomer({ id: null, name: "Consumidor final", dni: "222222222222" });
      await queryClient.invalidateQueries({ queryKey: ["pos-terminal-context", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["pos-suspended-sales", companyId] });
      inventoryToast.success("Venta suspendida sin descontar inventario ni cupos.");
      searchInputRef.current?.focus();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "No se pudo suspender la venta.";
      inventoryToast.error(msg);
    } finally {
      setBusySave(false);
    }
  };

  const handleResumeSale = async (sale: PosSale) => {
    try {
      const res = await posApi.resumeSale(companyId, sale.id, selectedRegisterId);
      const s = res.sale;
      setActiveSaleId(s.id);
      setActiveSaleVersion(s.version);
      setCustomer({ id: s.customer_id, name: s.customer_name, dni: s.customer_dni });
      setGeneralDiscount({ type: s.general_discount_type, value: s.general_discount_value });
      setSaleNotes(s.notes || "");
      setCart(
        s.lines.map((l) => ({
          key: l.id,
          product_id: l.product_id || 0,
          variant_id: l.variant_id || 0,
          product_name: l.product_name,
          variant_sku: l.variant_sku,
          variant_label: l.variant_label,
          barcode: l.barcode,
          unit_code: l.unit_code,
          unit_name: l.unit_name,
          allow_decimal: l.allow_decimal_quantity,
          available_stock: 999999,
          quantity: String(Number(l.quantity)),
          unit_price: l.unit_price,
          original_unit_price: l.original_unit_price,
          price_includes_tax: l.price_includes_tax,
          tax_behavior: "taxed",
          taxes: l.taxes_snapshot || [],
          discount_type: l.discount_type,
          discount_value: l.discount_value,
          notes: l.notes,
        }))
      );
      setSuspendedOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["pos-terminal-context", companyId] });
      if (res.stock_warnings.length > 0) {
        inventoryToast.info(res.stock_warnings[0]);
      } else {
        inventoryToast.success("Venta recuperada en el carrito.");
      }
    } catch {
      inventoryToast.error("No se pudo recuperar la venta suspendida.");
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  if (ctxQuery.isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.95fr]">
        <div className="h-[520px] animate-pulse rounded-2xl border border-[#D9ECFA] bg-white" />
        <div className="h-[520px] animate-pulse rounded-2xl border border-[#D9ECFA] bg-white" />
      </div>
    );
  }

  if (registers.length === 0) {
    return (
      <div className="rounded-2xl border border-[#D9ECFA] bg-white p-8 text-center space-y-3">
        <Store size={32} className="mx-auto text-[#1D74C5]" />
        <h2 className="text-lg font-extrabold text-[#102F4B]">Configura tu establecimiento y primera caja POS</h2>
        <p className="text-xs text-[#526E85]">
          Para vender en NUVVI POS primero crea un establecimiento y una caja en Cajas y turnos.
        </p>
        <button
          type="button"
          onClick={() => navigate("/app/pos/cajas")}
          className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
        >
          Ir a Cajas y turnos
        </button>
      </div>
    );
  }

  const catalogItems = catalogQuery.data?.results || [];
  const totalDiscount = moneyResult.line_discount_total + moneyResult.global_discount_total;

  const CartPanel = (
    <div className="flex h-full flex-col rounded-2xl border border-[#D9ECFA] bg-white">
      <div className="border-b border-[#E4F0FA] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#526E85]">Cliente</p>
            <p className="truncate text-sm font-extrabold text-[#102F4B]">
              {customer.name} <span className="font-mono text-[11px] font-normal text-[#526E85]">({customer.dni})</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCustomerModalOpen(true)}
            className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-1.5 text-xs font-bold text-[#1D74C5]"
          >
            <Users size={13} /> Cambiar
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 max-h-[420px]">
        {cart.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#526E85]">
            <ShoppingCart size={28} className="mx-auto mb-2 text-[#9BB8D0]" />
            Escanea un código de barras o toca un producto del catálogo para iniciar la venta.
          </div>
        ) : (
          cart.map((line, idx) => {
            const calc = moneyResult.lines[idx];
            return (
              <div key={line.key} className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-2.5 text-xs space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#102F4B]">{line.product_name}</p>
                    <p className="text-[11px] text-[#526E85]">
                      {line.variant_sku} · {formatMoneyCOP(line.unit_price)}
                    </p>
                  </div>
                  <p className="whitespace-nowrap font-extrabold text-[#102F4B]">{formatMoneyCOP(calc?.total || 0)}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((c) =>
                              c.key === line.key ? { ...c, quantity: String(Math.max(0, Number(c.quantity) - 1)) } : c
                            )
                            .filter((c) => Number(c.quantity) > 0)
                        )
                      }
                      className="rounded-lg border border-[#CFE4F5] bg-white p-1 text-[#102F4B]"
                    >
                      <Minus size={12} />
                    </button>
                    <input
                      type="number"
                      min={line.allow_decimal ? "0.001" : "1"}
                      step={line.allow_decimal ? "0.1" : "1"}
                      value={line.quantity}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (Number(val) < 0) return;
                        setCart((prev) => prev.map((c) => (c.key === line.key ? { ...c, quantity: val } : c)));
                      }}
                      className="w-14 rounded-lg border border-[#CFE4F5] bg-white px-1.5 py-0.5 text-center text-xs font-bold text-[#102F4B]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev.map((c) =>
                            c.key === line.key ? { ...c, quantity: String(Number(c.quantity || 0) + 1) } : c
                          )
                        )
                      }
                      className="rounded-lg border border-[#CFE4F5] bg-white p-1 text-[#102F4B]"
                    >
                      <Plus size={12} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setLineDiscForm({ type: line.discount_type || "percent", value: line.discount_value || "0" });
                        setLineDiscountTarget(line);
                      }}
                      className="rounded-lg border border-[#CFE4F5] bg-white px-2 py-1 text-[11px] font-bold text-[#526E85]"
                      title="Descuento de línea"
                    >
                      <Percent size={11} />
                    </button>
                    {ctx?.cashier.can_edit_price && (
                      <button
                        type="button"
                        onClick={() => {
                          setPriceForm(line.unit_price);
                          setPriceModalTarget(line);
                        }}
                        className="rounded-lg border border-[#CFE4F5] bg-white px-2 py-1 text-[11px] font-bold text-[#526E85]"
                        title="Editar precio (autorizado)"
                      >
                        <Edit3 size={11} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((c) => c.key !== line.key))}
                      className="rounded-lg border border-[#F5C6CD] bg-[#FFF5F6] p-1 text-[#9B2C3F]"
                      title="Quitar línea"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-[#E4F0FA] bg-[#F8FCFF] p-3.5 space-y-2 text-xs rounded-b-2xl">
        <div className="flex justify-between text-[#526E85]">
          <span>Subtotal bruto</span>
          <span className="font-semibold text-[#102F4B]">{formatMoneyCOP(moneyResult.subtotal_gross)}</span>
        </div>
        <div className="flex items-center justify-between text-[#526E85]">
          <button
            type="button"
            onClick={() => {
              setGeneralDiscForm({ type: generalDiscount.type || "percent", value: generalDiscount.value || "0" });
              setGeneralDiscOpen(true);
            }}
            className="font-bold text-[#1D74C5] hover:underline"
          >
            Descuentos {generalDiscount.type ? "(General activo)" : "+"}
          </button>
          <span className="font-semibold text-[#9B2C3F]">- {formatMoneyCOP(totalDiscount)}</span>
        </div>
        <div className="flex justify-between text-[#526E85]">
          <span>Impuestos (IVA / INC)</span>
          <span className="font-semibold text-[#102F4B]">{formatMoneyCOP(moneyResult.tax_total)}</span>
        </div>
        <div className="flex items-center justify-between border-t border-[#D9ECFA] pt-2 text-base font-extrabold text-[#102F4B]">
          <span>TOTAL</span>
          <span>{formatMoneyCOP(moneyResult.total)}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            disabled={cart.length === 0 || busySave || !hasOpenShift}
            onClick={handleSuspendSale}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3 py-2.5 text-xs font-bold text-[#102F4B] disabled:opacity-50"
          >
            <PauseCircle size={14} /> Suspender
          </button>
          <button
            type="button"
            disabled={cart.length === 0 || !hasOpenShift}
            onClick={() => {
              setCheckoutIdemKey(
                typeof crypto !== "undefined" && crypto.randomUUID
                  ? crypto.randomUUID()
                  : `${Date.now()}-${Math.random().toString(16).slice(2)}`
              );
              setCheckoutOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D74C5] px-3 py-2.5 text-xs font-extrabold text-white hover:bg-[#155FA3] disabled:opacity-50"
          >
            <CreditCard size={14} /> Cobrar {formatMoneyCOP(moneyResult.total)}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-3 pb-20 lg:pb-4">
      {/* Cabecera comercial compacta */}
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D9ECFA] bg-white px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-[#102F4B]">
            <Store size={16} className="text-[#1D74C5]" /> NUVVI POS
          </span>
          {registers.length > 1 ? (
            <select
              value={selectedRegisterId}
              onChange={(e) => setSelectedRegisterId(e.target.value)}
              className="rounded-lg border border-[#CFE4F5] bg-[#F8FCFF] px-2.5 py-1 text-xs font-bold text-[#102F4B]"
            >
              {registers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.establishment_name} · {r.name} ({r.terminal_number})
                </option>
              ))}
            </select>
          ) : (
            <span className="font-semibold text-[#526E85]">
              {activeRegister?.establishment_name} · <strong className="text-[#102F4B]">{activeRegister?.name}</strong>
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
              hasOpenShift
                ? "border-[#B7EBDC] bg-[#EBFBF5] text-[#178C68]"
                : "border-[#F5D487] bg-[#FFF8E6] text-[#946200]"
            }`}
          >
            {hasOpenShift ? <CheckCircle2 size={11} /> : <Clock size={11} />}
            {hasOpenShift ? "Turno abierto" : "Sin turno abierto"}
          </span>
          <span className="hidden sm:inline text-[#526E85]">Cajero: {ctx?.cashier.email}</span>
          <span className="rounded-md bg-[#F3F6FA] px-2 py-0.5 text-[10px] font-bold uppercase text-[#526E85]">
            {ctx?.company.environment}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${isOnline ? "text-[#178C68]" : "text-[#9B2C3F]"}`}>
            {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />} {isOnline ? "En línea" : "Sin red"}
          </span>
          <button
            type="button"
            onClick={() => setSuspendedOpen(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-1.5 text-xs font-bold text-[#102F4B]"
          >
            <PauseCircle size={13} /> Suspendidas ({ctx?.suspended_count ?? 0})
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="rounded-xl border border-[#CFE4F5] bg-white p-1.5 text-[#526E85]"
            title="Pantalla completa"
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </header>

      {/* Grid principal: Catálogo izquierda / Carrito derecha */}
      <div className="grid gap-4 lg:grid-cols-[1.45fr_0.95fr]">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#D9ECFA] bg-white p-3">
            <div className="relative flex-1 min-w-[210px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7B96AD]" />
              <input
                ref={searchInputRef}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleBarcodeEnter();
                  }
                }}
                placeholder="Buscar producto, SKU o escanear código de barras..."
                className="w-full rounded-xl border border-[#CFE4F5] py-2 pl-9 pr-9 text-xs text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
              />
              <Barcode size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7B96AD]" />
            </div>
            <div className="flex rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("visual")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  viewMode === "visual" ? "bg-[#102F4B] text-white" : "text-[#526E85]"
                }`}
              >
                <Grid size={13} /> Visual
              </button>
              <button
                type="button"
                onClick={() => setViewMode("compact")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  viewMode === "compact" ? "bg-[#102F4B] text-white" : "text-[#526E85]"
                }`}
              >
                <List size={13} /> Compacto
              </button>
            </div>
          </div>

          {/* Categorías y favoritos */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setFavoritesOnly(false);
                setCategoryId("");
                setPage(1);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                !favoritesOnly && !categoryId ? "bg-[#102F4B] text-white" : "border border-[#D9ECFA] bg-white text-[#526E85]"
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => {
                setFavoritesOnly(true);
                setCategoryId("");
                setPage(1);
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${
                favoritesOnly ? "bg-[#1D74C5] text-white" : "border border-[#D9ECFA] bg-white text-[#526E85]"
              }`}
            >
              <Star size={12} /> Favoritos
            </button>
            {(ctx?.categories || []).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setFavoritesOnly(false);
                  setCategoryId(cat.id);
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                  categoryId === cat.id ? "bg-[#1D74C5] text-white" : "border border-[#D9ECFA] bg-white text-[#526E85]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Catálogo */}
          {catalogQuery.isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-36 animate-pulse rounded-2xl border border-[#D9ECFA] bg-white" />
              ))}
            </div>
          ) : catalogItems.length === 0 ? (
            <div className="rounded-2xl border border-[#D9ECFA] bg-white p-10 text-center text-xs text-[#526E85]">
              No hay productos que coincidan con el filtro actual.
            </div>
          ) : viewMode === "visual" ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {catalogItems.map((item) => {
                const avail = Number(item.total_available_stock || 0);
                const outOfStock = Boolean(activeRegister?.location_id) && avail <= 0;
                return (
                  <div
                    key={item.id}
                    className={`group relative flex flex-col rounded-2xl border bg-white p-3 text-left transition ${
                      outOfStock ? "border-[#F5C6CD] opacity-70" : "border-[#D9ECFA] hover:border-[#1D74C5]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        await posApi.toggleFavorite(companyId, item.id, item.default_variant.id);
                        await queryClient.invalidateQueries({ queryKey: ["pos-catalog", companyId] });
                      }}
                      className={`absolute right-2.5 top-2.5 rounded-full p-1 ${
                        item.is_favorite ? "text-amber-500" : "text-[#B6C7D6] hover:text-amber-500"
                      }`}
                      title="Favorito POS"
                    >
                      <Star size={14} fill={item.is_favorite ? "currentColor" : "none"} />
                    </button>
                    <button
                      type="button"
                      disabled={!hasOpenShift}
                      onClick={() =>
                        item.variants.length > 1
                          ? setVariantModalProduct(item)
                          : addVariantToCart(item, item.default_variant)
                      }
                      className="flex flex-1 flex-col text-left"
                    >
                      <div className="mb-2 flex h-20 w-full items-center justify-center overflow-hidden rounded-xl bg-[#F4F9FE]">
                        {item.thumbnail_url ? (
                          <img src={item.thumbnail_url} alt={item.name} loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <Store size={24} className="text-[#9BB8D0]" />
                        )}
                      </div>
                      <p className="line-clamp-2 text-xs font-bold text-[#102F4B]">{item.name}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#526E85]">{item.default_variant.sku}</p>
                      <div className="mt-auto flex items-center justify-between pt-2">
                        <span className="text-sm font-extrabold text-[#1D74C5]">
                          {formatMoneyCOP(item.default_variant.price)}
                        </span>
                        <span className={`text-[10px] font-bold ${outOfStock ? "text-[#9B2C3F]" : "text-[#178C68]"}`}>
                          {activeRegister?.location_id ? `Disp: ${avail}` : "Disponible"}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#D9ECFA] bg-white divide-y divide-[#EDF4FB]">
              {catalogItems.map((item) => {
                const avail = Number(item.total_available_stock || 0);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!hasOpenShift}
                    onClick={() =>
                      item.variants.length > 1
                        ? setVariantModalProduct(item)
                        : addVariantToCart(item, item.default_variant)
                    }
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs hover:bg-[#F8FCFF]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#102F4B]">{item.name}</p>
                      <p className="font-mono text-[10px] text-[#526E85]">{item.default_variant.sku}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11px] font-semibold text-[#526E85]">
                        {activeRegister?.location_id ? `Stock: ${avail}` : ""}
                      </span>
                      <span className="font-extrabold text-[#1D74C5]">{formatMoneyCOP(item.default_variant.price)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {catalogQuery.data && (catalogQuery.data.page > 1 || catalogQuery.data.has_next) && (
            <div className="flex items-center justify-between text-xs text-[#526E85]">
              <span>Página {catalogQuery.data.page} · {catalogQuery.data.total} productos</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 font-bold text-[#102F4B] disabled:opacity-40"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={!catalogQuery.data.has_next}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 font-bold text-[#102F4B] disabled:opacity-40"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Carrito escritorio/tableta */}
        <aside className="hidden lg:block">{CartPanel}</aside>
      </div>

      {/* Barra inferior móvil */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-[#D9ECFA] bg-white px-4 py-2.5 shadow-lg lg:hidden">
        <div>
          <p className="text-[11px] text-[#526E85]">{cart.length} línea(s)</p>
          <p className="text-sm font-extrabold text-[#102F4B]">{formatMoneyCOP(moneyResult.total)}</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-extrabold text-white"
        >
          <ShoppingCart size={14} /> Ver carrito ({cart.length})
        </button>
      </div>

      <Modal open={mobileCartOpen} onClose={() => setMobileCartOpen(false)} title="Detalle de venta POS" size="lg">
        {CartPanel}
      </Modal>

      {/* Modal Abrir turno obligatorio */}
      <Modal
        open={openShiftModal}
        onClose={() => setOpenShiftModal(false)}
        title={`Abrir turno · ${activeRegister?.name || "Caja POS"}`}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => navigate("/app/pos/cajas")} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">
              Ir a Cajas
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!selectedRegisterId) return;
                await posApi.openShift(companyId, { register_id: selectedRegisterId, opening_cash_amount: openingCash || "0" });
                await queryClient.invalidateQueries({ queryKey: ["pos-terminal-context", companyId] });
                setOpenShiftModal(false);
                inventoryToast.success("Turno abierto. Listo para vender.");
                searchInputRef.current?.focus();
              }}
              className="rounded-xl bg-[#178C68] px-4 py-2 text-xs font-bold text-white"
            >
              Abrir turno y vender
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-[#526E85]">No tienes un turno abierto en esta caja. Registra la base inicial para habilitar la terminal.</p>
          <div>
            <label className="mb-1 block font-bold text-[#102F4B]">Base inicial en efectivo *</label>
            <input type="number" min="0" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
        </div>
      </Modal>

      {/* Modal Variantes */}
      <Modal open={Boolean(variantModalProduct)} onClose={() => setVariantModalProduct(null)} title={variantModalProduct?.name || "Seleccionar variante"} size="sm">
        <div className="space-y-2">
          {(variantModalProduct?.variants || []).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                if (variantModalProduct) addVariantToCart(variantModalProduct, v);
                setVariantModalProduct(null);
              }}
              className="flex w-full items-center justify-between rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 text-xs hover:border-[#1D74C5]"
            >
              <div className="text-left">
                <p className="font-bold text-[#102F4B]">{v.label}</p>
                <p className="font-mono text-[10px] text-[#526E85]">{v.sku} · Stock: {v.available_stock}</p>
              </div>
              <span className="font-extrabold text-[#1D74C5]">{formatMoneyCOP(v.price)}</span>
            </button>
          ))}
        </div>
      </Modal>

      {/* Modal Cliente + creación rápida */}
      <Modal open={customerModalOpen} onClose={() => setCustomerModalOpen(false)} title="Seleccionar cliente POS" size="md">
        <div className="space-y-3 text-xs">
          <div className="flex gap-2">
            <input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Buscar por nombre o identificación..."
              className="flex-1 rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
            <button
              type="button"
              onClick={() => setQuickCustomerOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-2 font-bold text-[#1D74C5]"
            >
              <UserPlus size={13} /> Crear rápido
            </button>
          </div>
          {quickCustomerOpen && (
            <div className="grid gap-2 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 sm:grid-cols-2">
              <input placeholder="Nombre / Razón social *" value={quickCust.company_name} onChange={(e) => setQuickCust((c) => ({ ...c, company_name: e.target.value }))} className="rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1.5 text-xs" />
              <input placeholder="NIT / Cédula *" value={quickCust.dni} onChange={(e) => setQuickCust((c) => ({ ...c, dni: e.target.value }))} className="rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1.5 text-xs" />
              <input placeholder="Correo" value={quickCust.email} onChange={(e) => setQuickCust((c) => ({ ...c, email: e.target.value }))} className="rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1.5 text-xs" />
              <button
                type="button"
                disabled={!quickCust.company_name.trim() || !quickCust.dni.trim()}
                onClick={async () => {
                  const created = await posApi.quickCreateCustomer(companyId, quickCust);
                  setCustomer({ id: created.id, name: created.company_name, dni: created.dni });
                  setQuickCustomerOpen(false);
                  setCustomerModalOpen(false);
                  inventoryToast.success("Cliente creado y asignado.");
                }}
                className="rounded-lg bg-[#1D74C5] px-3 py-1.5 font-bold text-white disabled:opacity-50"
              >
                Guardar y usar
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setCustomer({ id: null, name: "Consumidor final", dni: "222222222222" });
              setCustomerModalOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-xl border border-[#B7EBDC] bg-[#EBFBF5] p-2.5 font-bold text-[#178C68]"
          >
            <span>Consumidor final</span>
            <span className="font-mono text-[11px]">222222222222</span>
          </button>
          <div className="space-y-1.5">
            {(customersQuery.data || []).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCustomer({ id: c.id, name: c.company_name, dni: c.dni });
                  setCustomerModalOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[#E4F0FA] bg-white p-2.5 hover:bg-[#F8FCFF]"
              >
                <span className="font-bold text-[#102F4B]">{c.company_name}</span>
                <span className="font-mono text-[11px] text-[#526E85]">{c.dni}</span>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Modal Descuento línea */}
      <Modal
        open={Boolean(lineDiscountTarget)}
        onClose={() => setLineDiscountTarget(null)}
        title="Descuento por producto"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLineDiscountTarget(null)} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">Cancelar</button>
            <button
              type="button"
              onClick={() => {
                if (!lineDiscountTarget) return;
                const val = Number(lineDiscForm.value || 0);
                if (val < 0) return inventoryToast.error("No se permiten descuentos negativos.");
                const maxPct = Number(ctx?.cashier.max_discount_percent || 100);
                if (lineDiscForm.type === "percent" && val > maxPct) {
                  return inventoryToast.error(`Supera el límite autorizado (${maxPct}%).`);
                }
                setCart((prev) =>
                  prev.map((c) =>
                    c.key === lineDiscountTarget.key
                      ? { ...c, discount_type: lineDiscForm.type, discount_value: lineDiscForm.value }
                      : c
                  )
                );
                setLineDiscountTarget(null);
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
            >
              Aplicar
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <select value={lineDiscForm.type} onChange={(e) => setLineDiscForm((f) => ({ ...f, type: e.target.value as "percent" | "amount" }))} className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-2">
            <option value="percent">Porcentaje (%)</option>
            <option value="amount">Valor fijo ($)</option>
          </select>
          <input type="number" min="0" value={lineDiscForm.value} onChange={(e) => setLineDiscForm((f) => ({ ...f, value: e.target.value }))} className="rounded-xl border border-[#CFE4F5] px-3 py-2" />
        </div>
      </Modal>

      {/* Modal Descuento general */}
      <Modal
        open={generalDiscOpen}
        onClose={() => setGeneralDiscOpen(false)}
        title="Descuento general de la venta"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setGeneralDiscount({ type: "", value: "0" }); setGeneralDiscOpen(false); }} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">Quitar</button>
            <button
              type="button"
              onClick={() => {
                const val = Number(generalDiscForm.value || 0);
                if (val < 0) return inventoryToast.error("El descuento no puede ser negativo.");
                const maxPct = Number(ctx?.cashier.max_discount_percent || 100);
                if (generalDiscForm.type === "percent" && val > maxPct) {
                  return inventoryToast.error(`Supera el límite autorizado (${maxPct}%).`);
                }
                setGeneralDiscount({ type: generalDiscForm.type, value: generalDiscForm.value });
                setGeneralDiscOpen(false);
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
            >
              Aplicar
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <select value={generalDiscForm.type} onChange={(e) => setGeneralDiscForm((f) => ({ ...f, type: e.target.value as "" | "percent" | "amount" }))} className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-2">
            <option value="percent">Porcentaje (%)</option>
            <option value="amount">Valor fijo ($)</option>
          </select>
          <input type="number" min="0" value={generalDiscForm.value} onChange={(e) => setGeneralDiscForm((f) => ({ ...f, value: e.target.value }))} className="rounded-xl border border-[#CFE4F5] px-3 py-2" />
        </div>
      </Modal>

      {/* Modal Edición autorizada de precio */}
      <Modal
        open={Boolean(priceModalTarget)}
        onClose={() => setPriceModalTarget(null)}
        title="Modificar precio unitario"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPriceModalTarget(null)} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">Cancelar</button>
            <button
              type="button"
              onClick={() => {
                if (!priceModalTarget || Number(priceForm) < 0) return;
                setCart((prev) => prev.map((c) => (c.key === priceModalTarget.key ? { ...c, unit_price: priceForm } : c)));
                setPriceModalTarget(null);
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
            >
              Actualizar precio
            </button>
          </div>
        }
      >
        <input type="number" min="0" value={priceForm} onChange={(e) => setPriceForm(e.target.value)} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
      </Modal>

      {/* Modal Ventas suspendidas */}
      <Modal open={suspendedOpen} onClose={() => setSuspendedOpen(false)} title="Ventas suspendidas" size="md">
        <div className="space-y-2 text-xs">
          {(suspendedQuery.data || []).length === 0 ? (
            <p className="py-8 text-center text-[#526E85]">No hay ventas suspendidas en esta empresa.</p>
          ) : (
            suspendedQuery.data!.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <div>
                  <p className="font-bold text-[#102F4B]">{s.customer_name} · {s.lines.length} ítem(s)</p>
                  <p className="text-[11px] text-[#526E85]">Total: {formatMoneyCOP(s.total)} · v{s.version}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleResumeSale(s)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1D74C5] px-3 py-1.5 font-bold text-white"
                  >
                    <Play size={12} /> Recuperar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscardConfirmId(s.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#F5C6CD] bg-[#FFF5F6] px-2.5 py-1.5 font-bold text-[#9B2C3F]"
                  >
                    <X size={12} /> Descartar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Confirmar descarte */}
      <Modal
        open={Boolean(discardConfirmId)}
        onClose={() => setDiscardConfirmId(null)}
        title="Confirmar descarte de borrador"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDiscardConfirmId(null)} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">Cancelar</button>
            <button
              type="button"
              onClick={async () => {
                if (!discardConfirmId) return;
                await posApi.discardSale(companyId, discardConfirmId);
                setDiscardConfirmId(null);
                await queryClient.invalidateQueries({ queryKey: ["pos-suspended-sales", companyId] });
                await queryClient.invalidateQueries({ queryKey: ["pos-terminal-context", companyId] });
                inventoryToast.success("Borrador descartado.");
              }}
              className="rounded-xl bg-[#9B2C3F] px-4 py-2 text-xs font-bold text-white"
            >
              Descartar
            </button>
          </div>
        }
      >
        <p className="text-xs text-[#526E85]">¿Deseas descartar esta venta suspendida? No afectará inventario ni caja.</p>
      </Modal>

      {/* Modales de cobro, resultado y detalle (Fase 06.5 y 06.6) */}
      <PosCheckoutModal
        isOpen={checkoutOpen}
        onClose={() => {
          setCheckoutError(null);
          setCheckoutOpen(false);
        }}
        totalAmount={moneyResult.total}
        defaultDocumentMode={ctx?.config.default_document_mode || "pos_equivalent"}
        paymentMethods={ctx?.payment_methods || []}
        customer={customer}
        isSubmitting={checkoutSubmitting}
        errorMessage={checkoutError}
        onConfirm={async ({ document_mode, payments, credit_amount, credit_due_date }) => {
          if (!selectedRegisterId || checkoutSubmitting) return;
          setCheckoutSubmitting(true);
          setCheckoutError(null);
          try {
            const res = await posApi.confirmCheckout(companyId, {
              idempotency_key: checkoutIdemKey,
              register_id: selectedRegisterId,
              sale_id: activeSaleId,
              version: activeSaleVersion,
              document_mode,
              payments,
              ...(credit_amount ? { credit_amount, credit_due_date } : {}),
              cart: {
                register_id: selectedRegisterId,
                customer_id: customer.id,
                customer_name: customer.name,
                customer_dni: customer.dni,
                document_mode,
                general_discount_type: generalDiscount.type,
                general_discount_value: generalDiscount.value,
                notes: saleNotes,
                lines: cart.map((l) => ({
                  product_id: l.product_id,
                  variant_id: l.variant_id,
                  quantity: l.quantity,
                  unit_price: l.unit_price,
                  price_includes_tax: l.price_includes_tax,
                  discount_type: l.discount_type,
                  discount_value: l.discount_value,
                  notes: l.notes,
                })),
              },
            });
            setCheckoutOpen(false);
            setCart([]);
            setActiveSaleId(null);
            setActiveSaleVersion(null);
            setGeneralDiscount({ type: "", value: "0" });
            setSaleNotes("");
            setCustomer({
              id: null,
              name: ctx?.default_customer.name || "Consumidor final",
              dni: ctx?.default_customer.dni || "222222222222",
            });
            setResultSale(res.sale);
            await queryClient.invalidateQueries({ queryKey: ["pos-terminal-context", companyId] });
            await queryClient.invalidateQueries({ queryKey: ["pos-catalog", companyId] });
            if (res.sale.fiscal_status === "accepted") {
              inventoryToast.success(
                credit_amount
                  ? `Venta ${res.sale.sale_number || ""} validada. Saldo en cartera: ${formatMoneyCOP(credit_amount)}.`
                  : `Venta ${res.sale.sale_number || ""} validada (${res.sale.fiscal_number || ""}).`
              );
            } else {
              inventoryToast.info("Venta registrada. Revisa el seguimiento fiscal.");
            }
          } catch (err: unknown) {
            const msg =
              (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
              "No se pudo confirmar el cobro de la venta.";
            setCheckoutError(msg);
            inventoryToast.error(msg);
          } finally {
            setCheckoutSubmitting(false);
          }
        }}
      />

      <PosSaleResultModal
        isOpen={Boolean(resultSale)}
        companyId={companyId}
        sale={resultSale}
        isRecovering={recoveringSale}
        onNewSale={() => {
          setResultSale(null);
          searchInputRef.current?.focus();
        }}
        onViewDetail={(s) => setDetailSale(s)}
        onRecoverFiscal={async (s) => {
          setRecoveringSale(true);
          try {
            const res = await posApi.recoverSaleFiscal(companyId, s.id);
            setResultSale(res.sale);
            const feedback = resolveFiscalFeedback(res.sale, {
              label: "Documento POS",
              operation: "reconcile",
            });
            inventoryToast[feedback.toastType](feedback.title, feedback.description);
          } catch (err: unknown) {
            const info = classifyFiscalRequestError(err, "No se pudo conciliar o reintentar el documento.");
            inventoryToast[info.isNetworkError ? "warning" : "error"](
              info.isNetworkError ? info.title : info.message,
              info.isNetworkError ? info.message : undefined
            );
          } finally {
            setRecoveringSale(false);
          }
        }}
      />

      <PosSaleDetailModal
        isOpen={Boolean(detailSale)}
        companyId={companyId}
        sale={detailSale}
        onClose={() => setDetailSale(null)}
        isRecovering={recoveringSale}
        onRecoverFiscal={async (s) => {
          setRecoveringSale(true);
          try {
            const res = await posApi.recoverSaleFiscal(companyId, s.id);
            setDetailSale(res.sale);
            setResultSale(res.sale);
            const feedback = resolveFiscalFeedback(res.sale, {
              label: "Documento POS",
              operation: "reconcile",
            });
            inventoryToast[feedback.toastType](feedback.title, feedback.description);
          } catch (err: unknown) {
            const info = classifyFiscalRequestError(err, "No se pudo conciliar o reintentar el documento.");
            inventoryToast[info.isNetworkError ? "warning" : "error"](
              info.isNetworkError ? info.title : info.message,
              info.isNetworkError ? info.message : undefined
            );
          } finally {
            setRecoveringSale(false);
          }
        }}
      />
    </div>
  );
}
