import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Download, Eye, FileArchive, FilePenLine, FileText, Mail, Plus, RefreshCw, Search, Send, ShieldAlert, Trash2 } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { supportDocsApi } from "@/services/supportDocsApi";

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  draft: { label: "Borrador", cls: "bg-[#F3F6FA] text-[#526E85] border-[#D9E2EC]" },
  processing: { label: "Procesando", cls: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]" },
  verifying: { label: "Verificando", cls: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]" },
  validated: { label: "Validado", cls: "bg-[#EBFBF5] text-[#178C68] border-[#B7EBDC]" },
  rejected: { label: "Rechazado", cls: "bg-[#FFF5F6] text-[#9B2C3F] border-[#F5C6CD]" },
};

export default function SupportDocumentsPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const navigate = useNavigate();
  const companyId = portal?.active_company?.id || "";
  const isSandbox = portal?.active_company?.environment === "sandbox";
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"documents" | "weekly">("documents");
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [quickSupplierOpen, setQuickSupplierOpen] = useState(false);
  const [quickSupplier, setQuickSupplier] = useState({ dni: "", company_name: "", email: "", phone: "" });
  const [detailId, setDetailId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    supplier_id: "",
    generation_mode: "individual" as "individual" | "weekly_accumulated",
    operation_date: new Date().toISOString().slice(0, 10),
    payment_method: "cash",
    description: "",
    quantity: "1",
    unit_price: "0",
    tax_percent: "0",
    rete_renta_percent: "0",
    notes: "",
  });

  const docsQuery = useQuery({
    queryKey: ["support-documents", companyId, statusFilter, query],
    enabled: Boolean(companyId && tab === "documents"),
    queryFn: () => supportDocsApi.listDocuments(companyId, { status: statusFilter || undefined, query: query || undefined }),
  });

  const suppliersQuery = useQuery({
    queryKey: ["suppliers-select", companyId],
    enabled: Boolean(companyId),
    queryFn: () => supportDocsApi.listSuppliers(companyId, { obligation: "not_obligated" }),
  });

  const opsQuery = useQuery({
    queryKey: ["support-operations", companyId],
    enabled: Boolean(companyId && tab === "weekly"),
    queryFn: () => supportDocsApi.listOperations(companyId),
  });

  const detailQuery = useQuery({
    queryKey: ["support-document-detail", companyId, detailId],
    enabled: Boolean(companyId && detailId),
    queryFn: () => supportDocsApi.getDetail(companyId, detailId!),
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["support-documents", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["support-operations", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["support-document-detail", companyId] }),
    ]);
  };

  const handleCreate = async (emitNow: boolean) => {
    if (!form.supplier_id || !form.description.trim()) {
      inventoryToast.error("Selecciona un proveedor no obligado y describe el concepto.");
      return;
    }
    setSaving(true);
    try {
      const retentions =
        Number(form.rete_renta_percent) > 0 ? [{ tax_id: "6", percent: form.rete_renta_percent }] : [];
      const draft = await supportDocsApi.createDraft(companyId, {
        supplier_id: form.supplier_id,
        generation_mode: form.generation_mode,
        operation_date: form.operation_date,
        payment_method: form.payment_method,
        notes: form.notes,
        lines: [
          {
            description: form.description,
            quantity: form.quantity,
            unit_price: form.unit_price,
            tax_percent: form.tax_percent,
            retentions,
          },
        ],
      });
      if (emitNow) {
        await supportDocsApi.emitDocument(companyId, draft.id, isSandbox);
        inventoryToast.success("Documento Soporte emitido.");
      } else {
        inventoryToast.success("Borrador guardado.");
      }
      setCreateOpen(false);
      await refresh();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No fue posible procesar el Documento Soporte.");
    } finally {
      setSaving(false);
    }
  };

  const kpis = docsQuery.data?.kpis;
  const rows = docsQuery.data?.results || [];
  const suppliers = suppliersQuery.data?.results || [];
  const detailDoc = detailQuery.data?.document;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FE] text-[#1D74C5]">
            <FileText size={22} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#102F4B]">Documento soporte</h1>
            <p className="text-xs text-[#526E85]">Gestiona las adquisiciones a proveedores no obligados a facturar.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3]"
        >
          <Plus size={14} /> Nuevo documento
        </button>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Documentos generados</p>
          <p className="mt-1 text-2xl font-extrabold text-[#102F4B]">{kpis?.total_count ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Valor total</p>
          <p className="mt-1 whitespace-nowrap text-2xl font-extrabold text-[#178C68]">
            $ {Number(kpis?.total_value || 0).toLocaleString("es-CO")}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Pendientes</p>
          <p className="mt-1 text-2xl font-extrabold text-[#946200]">{kpis?.pending_count ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Ajustados</p>
          <p className="mt-1 text-2xl font-extrabold text-[#1D74C5]">{kpis?.adjusted_count ?? 0}</p>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D9ECFA] bg-white p-2">
        <div className="flex gap-1">
          {[
            { id: "documents", label: "Documentos" },
            { id: "weekly", label: "Acumulado semanal" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as "documents" | "weekly")}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === item.id ? "bg-[#102F4B] text-white" : "text-[#526E85]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {tab === "documents" && (
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7B96AD]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar número, CUDS o proveedor..."
                className="w-56 rounded-xl border border-[#CFE4F5] py-1.5 pl-8 pr-3 text-xs text-[#102F4B]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 text-xs text-[#102F4B]"
            >
              <option value="">Todos los estados</option>
              <option value="validated">Validados</option>
              <option value="draft">Borradores</option>
              <option value="rejected">Rechazados</option>
            </select>
          </div>
        )}
      </div>

      {tab === "documents" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white">
          {docsQuery.isLoading ? (
            <p className="py-12 text-center text-xs text-[#526E85]">Cargando documentos soporte...</p>
          ) : rows.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#526E85]">Aún no hay Documentos Soporte registrados.</p>
          ) : (
            <>
              <div className="hidden overflow-x-auto xl:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E4F0FA] bg-[#F8FCFF] text-[11px] font-bold uppercase text-[#526E85]">
                    <tr>
                      <th className="px-4 py-3">Número</th>
                      <th className="px-4 py-3">Proveedor</th>
                      <th className="px-4 py-3">Fecha op.</th>
                      <th className="px-4 py-3 text-right">Total fiscal</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF6FC]">
                    {rows.map((d) => {
                      const b = STATUS_BADGE[d.status] || STATUS_BADGE.draft;
                      return (
                        <tr key={d.id} className="hover:bg-[#F8FCFF]">
                          <td className="px-4 py-3 font-bold text-[#102F4B]">{d.fiscal_number || "Borrador"}</td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#102F4B]">{d.supplier_name}</p>
                            <p className="text-[11px] text-[#526E85]">ID {d.supplier_dni}</p>
                          </td>
                          <td className="px-4 py-3 text-[#526E85]">{d.operation_date}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-[#102F4B]">
                            $ {Number(d.total_fiscal).toLocaleString("es-CO")}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${b.cls}`}>
                              {b.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setDetailId(d.id)}
                              className="rounded-lg border border-[#CFE4F5] bg-white p-1.5 text-[#102F4B]"
                            >
                              <Eye size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 p-3 xl:hidden">
                {rows.map((d) => {
                  const b = STATUS_BADGE[d.status] || STATUS_BADGE.draft;
                  return (
                    <div key={d.id} className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[#102F4B]">{d.fiscal_number || "Borrador"}</p>
                          <p className="text-[11px] text-[#526E85]">{d.supplier_name}</p>
                        </div>
                        <span className="whitespace-nowrap text-sm font-extrabold text-[#102F4B]">
                          $ {Number(d.total_fiscal).toLocaleString("es-CO")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${b.cls}`}>
                          {b.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDetailId(d.id)}
                          className="rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                        >
                          Ver
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {tab === "weekly" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
          <p className="text-xs text-[#526E85]">
            Operaciones individuales registradas para acumularse en un Documento Soporte semanal antes del último día hábil colombiano.
          </p>
          {(opsQuery.data || []).length === 0 ? (
            <p className="py-8 text-center text-xs text-[#526E85]">No hay operaciones semanales registradas.</p>
          ) : (
            <div className="space-y-2">
              {opsQuery.data!.map((op) => (
                <div key={op.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#102F4B]">{op.description}</p>
                    <p className="text-[11px] text-[#526E85]">
                      {op.supplier_name} · Semana {op.fiscal_week} · Límite {op.deadline_date}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="whitespace-nowrap font-bold text-[#102F4B]">
                      $ {Number(op.total_amount).toLocaleString("es-CO")}
                    </span>
                    {op.status === "pending" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await supportDocsApi.groupOperations(companyId, {
                            supplier_id: op.supplier_id,
                            fiscal_week: op.fiscal_week,
                          });
                          inventoryToast.success("Documento Soporte semanal generado como borrador.");
                          setTab("documents");
                          await refresh();
                        }}
                        className="rounded-lg bg-[#1D74C5] px-3 py-1 text-[11px] font-bold text-white"
                      >
                        Generar acumulado
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nuevo Documento Soporte"
        size="lg"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleCreate(false)}
              className="rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Guardar borrador
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
            >
              <Send size={13} /> Emitir
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[#102F4B]">Proveedor no obligado a facturar *</label>
              <button
                type="button"
                onClick={() => setQuickSupplierOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-[#F8FCFF] px-2.5 py-1 text-[11px] font-bold text-[#1D74C5] hover:bg-[#EAF4FD]"
              >
                <Plus size={12} /> Crear proveedor
              </button>
            </div>
            <select
              value={form.supplier_id}
              onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="">Selecciona un proveedor...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.company_name} ({s.dni})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Fecha de operación *</label>
            <input
              type="date"
              value={form.operation_date}
              onChange={(e) => setForm((f) => ({ ...f, operation_date: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Modalidad</label>
            <select
              value={form.generation_mode}
              onChange={(e) =>
                setForm((f) => ({ ...f, generation_mode: e.target.value as "individual" | "weekly_accumulated" }))
              }
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="individual">Individual por operación</option>
              <option value="weekly_accumulated">Acumulado semanal</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Concepto / Servicio / Producto *</label>
            <input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Cantidad</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={form.quantity}
              onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Costo unitario *</label>
            <input
              type="number"
              min="0"
              step="1"
              value={form.unit_price}
              onChange={(e) => setForm((f) => ({ ...f, unit_price: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">IVA %</label>
            <input
              type="number"
              min="0"
              max="19"
              value={form.tax_percent}
              onChange={(e) => setForm((f) => ({ ...f, tax_percent: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">ReteRenta % (informativa)</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={form.rete_renta_percent}
              onChange={(e) => setForm((f) => ({ ...f, rete_renta_percent: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        title={detailDoc ? `Documento Soporte ${detailDoc.fiscal_number || "Borrador"}` : "Detalle Documento Soporte"}
        size="lg"
        footer={
          detailDoc ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                {detailDoc.status === "draft" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await supportDocsApi.deleteDraft(companyId, detailDoc.id);
                      setDetailId(null);
                      await refresh();
                      inventoryToast.success("Borrador eliminado.");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-3 py-2 text-xs font-bold text-[#9B2C3F]"
                  >
                    <Trash2 size={13} /> Eliminar
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await supportDocsApi.cloneDocument(companyId, detailDoc.id);
                    await refresh();
                    inventoryToast.success("Borrador clonado.");
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs font-bold text-[#102F4B]"
                >
                  <Copy size={13} /> Clonar
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {(detailDoc.status === "verifying" || detailDoc.status === "processing") && (
                  <button
                    type="button"
                    onClick={async () => {
                      await supportDocsApi.reconcileDocument(companyId, detailDoc.id);
                      await refresh();
                      await detailQuery.refetch();
                      inventoryToast.success("Estado conciliado con MATIAS.");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#F5D487] bg-[#FFF8E6] px-3 py-2 text-xs font-bold text-[#946200]"
                  >
                    <RefreshCw size={13} /> Conciliar
                  </button>
                )}
                {(detailDoc.status === "rejected" || detailDoc.status === "verifying") && (
                  <button
                    type="button"
                    onClick={async () => {
                      await supportDocsApi.escalateDocument(companyId, detailDoc.id, detailDoc.last_error || "Revisión solicitada desde portal");
                      inventoryToast.success("Solicitud de revisión registrada.");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-3 py-2 text-xs font-bold text-[#9B2C3F]"
                  >
                    <ShieldAlert size={13} /> Solicitar revisión
                  </button>
                )}
                {detailDoc.status === "validated" && (
                  <>
                    <button
                      type="button"
                      onClick={() => supportDocsApi.downloadZip(companyId, detailDoc.id, detailDoc.fiscal_number)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-2 text-xs font-bold text-[#102F4B]"
                    >
                      <FileArchive size={13} /> Descargar ZIP
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const target = window.prompt("Correo de destino para enviar el Documento Soporte:");
                        if (!target?.trim()) return;
                        await supportDocsApi.sendEmail(companyId, detailDoc.id, target.trim());
                        inventoryToast.success("Documento Soporte enviado por correo.");
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-2 text-xs font-bold text-[#102F4B]"
                    >
                      <Mail size={13} /> Enviar correo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailId(null);
                        navigate(`/app/compras/notas-ajuste?source_id=${detailDoc.id}`);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1D74C5] px-3 py-2 text-xs font-bold text-white"
                    >
                      <FilePenLine size={13} /> Crear nota de ajuste
                    </button>
                  </>
                )}
                {detailDoc.status === "draft" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await supportDocsApi.emitDocument(companyId, detailDoc.id, isSandbox);
                      await refresh();
                      inventoryToast.success("Documento Soporte emitido.");
                    }}
                    className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
                  >
                    Emitir
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetailId(null)}
                  className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]"
                >
                  Cerrar
                </button>
              </div>
            </div>
          ) : null
        }
      >
        {detailQuery.isLoading || !detailDoc ? (
          <p className="py-8 text-center text-xs text-[#526E85]">Cargando detalle...</p>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[11px] font-bold uppercase text-[#526E85]">Proveedor</p>
                <p className="mt-1 font-bold text-[#102F4B]">{detailDoc.supplier_name}</p>
                <p className="text-[11px] text-[#526E85]">ID {detailDoc.supplier_dni}</p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[11px] font-bold uppercase text-[#526E85]">Total fiscal</p>
                <p className="mt-1 whitespace-nowrap font-extrabold text-[#102F4B]">
                  $ {Number(detailDoc.total_fiscal).toLocaleString("es-CO")}
                </p>
                <p className="text-[11px] text-[#526E85]">
                  Retenciones: $ {Number(detailDoc.retention_total).toLocaleString("es-CO")}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[11px] font-bold uppercase text-[#526E85]">CUDS</p>
                <p className="mt-1 break-all font-mono text-[10px] text-[#102F4B]">
                  {detailDoc.cuds || "Sin asignar"}
                </p>
              </div>
            </div>

            {detailDoc.files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {detailDoc.files.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => supportDocsApi.downloadFile(companyId, f.id, f.file_name)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-1.5 font-bold text-[#102F4B]"
                  >
                    <Download size={12} /> {f.file_name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={quickSupplierOpen}
        onClose={() => setQuickSupplierOpen(false)}
        title="Crear proveedor rápido"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setQuickSupplierOpen(false)}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!quickSupplier.dni.trim() || !quickSupplier.company_name.trim()}
              onClick={async () => {
                const created = await supportDocsApi.createSupplier(companyId, {
                  ...quickSupplier,
                  invoicing_obligation: "not_obligated",
                  tax_residence: "resident",
                });
                await queryClient.invalidateQueries({ queryKey: ["suppliers-select", companyId] });
                await queryClient.invalidateQueries({ queryKey: ["suppliers", companyId] });
                setForm((f) => ({ ...f, supplier_id: created.id }));
                setQuickSupplier({ dni: "", company_name: "", email: "", phone: "" });
                setQuickSupplierOpen(false);
                inventoryToast.success("Proveedor creado y seleccionado.");
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              Guardar proveedor
            </button>
          </div>
        }
      >
        <div className="grid gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Identificación / NIT *</label>
            <input
              value={quickSupplier.dni}
              onChange={(e) => setQuickSupplier((s) => ({ ...s, dni: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Nombre o razón social *</label>
            <input
              value={quickSupplier.company_name}
              onChange={(e) => setQuickSupplier((s) => ({ ...s, company_name: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#102F4B]">Correo</label>
              <input
                type="email"
                value={quickSupplier.email}
                onChange={(e) => setQuickSupplier((s) => ({ ...s, email: e.target.value }))}
                className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#102F4B]">Teléfono</label>
              <input
                value={quickSupplier.phone}
                onChange={(e) => setQuickSupplier((s) => ({ ...s, phone: e.target.value }))}
                className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
              />
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
