import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit2, Globe, Plus, Power, Search, Truck } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { supportDocsApi, type SupplierProfile } from "@/services/supportDocsApi";

const OBLIGATION_BADGE: Record<string, { label: string; cls: string }> = {
  not_obligated: { label: "No obligado", cls: "bg-[#EBFBF5] text-[#178C68] border-[#B7EBDC]" },
  obligated: { label: "Obligado a facturar", cls: "bg-[#FFF5F6] text-[#9B2C3F] border-[#F5C6CD]" },
  pending: { label: "Pendiente verificar", cls: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]" },
};

export default function SuppliersPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";
  const queryClient = useQueryClient();

  const [query, setQuery] = useState("");
  const [obligationFilter, setObligationFilter] = useState("");
  const [residenceFilter, setResidenceFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierProfile | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    dni: "",
    company_name: "",
    identity_document_id: "3",
    type_organization_id: 2,
    email: "",
    mobile: "",
    tax_residence: "resident" as "resident" | "non_resident" | "pending",
    invoicing_obligation: "not_obligated" as "obligated" | "not_obligated" | "pending",
    country_id: "45",
    country_name: "Colombia",
    city_name: "Bogotá",
    address: "",
    postal_code: "110111",
    classification_confirmed: true,
    notes: "",
  });

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", companyId, query, obligationFilter, residenceFilter],
    enabled: Boolean(companyId),
    queryFn: () =>
      supportDocsApi.listSuppliers(companyId, {
        query: query || undefined,
        obligation: obligationFilter || undefined,
        residence: residenceFilter || undefined,
      }),
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      dni: "",
      company_name: "",
      identity_document_id: "3",
      type_organization_id: 2,
      email: "",
      mobile: "",
      tax_residence: "resident",
      invoicing_obligation: "not_obligated",
      country_id: "45",
      country_name: "Colombia",
      city_name: "Bogotá",
      address: "",
      postal_code: "110111",
      classification_confirmed: true,
      notes: "",
    });
    setModalOpen(true);
  };

  const openEdit = (s: SupplierProfile) => {
    setEditing(s);
    setForm({
      dni: s.dni,
      company_name: s.company_name,
      identity_document_id: s.identity_document_id || "3",
      type_organization_id: s.type_organization_id || 2,
      email: s.email,
      mobile: s.mobile || "",
      tax_residence: s.tax_residence,
      invoicing_obligation: s.invoicing_obligation,
      country_id: s.country_id || "45",
      country_name: s.country_name || "",
      city_name: s.city_name || "",
      address: s.address || "",
      postal_code: s.postal_code || "000000",
      classification_confirmed: s.classification_confirmed,
      notes: s.notes || "",
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.dni.trim() || !form.company_name.trim()) {
      inventoryToast.error("Identificación y nombre/razón social son obligatorios.");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await supportDocsApi.updateSupplier(companyId, editing.id, form);
        inventoryToast.success("Proveedor actualizado.");
      } else {
        await supportDocsApi.createSupplier(companyId, form);
        inventoryToast.success("Proveedor creado.");
      }
      setModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["suppliers", companyId] });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No se pudo guardar el proveedor.");
    } finally {
      setSaving(false);
    }
  };

  const kpis = suppliersQuery.data?.kpis;
  const rows = suppliersQuery.data?.results || [];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FE] text-[#1D74C5]">
            <Truck size={22} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#102F4B]">Proveedores</h1>
            <p className="text-xs text-[#526E85]">Gestiona tus proveedores, su residencia fiscal y condición frente a facturación.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3]"
        >
          <Plus size={14} /> Nuevo proveedor
        </button>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Total</p>
          <p className="mt-1 text-2xl font-extrabold text-[#102F4B]">{kpis?.total ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Activos</p>
          <p className="mt-1 text-2xl font-extrabold text-[#1D74C5]">{kpis?.active ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">No obligados</p>
          <p className="mt-1 text-2xl font-extrabold text-[#178C68]">{kpis?.not_obligated ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Exterior</p>
          <p className="mt-1 text-2xl font-extrabold text-[#946200]">{kpis?.non_resident ?? 0}</p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#D9ECFA] bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7B96AD]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar proveedor por nombre, NIT o código..."
            className="w-full rounded-xl border border-[#CFE4F5] py-1.5 pl-8 pr-3 text-xs text-[#102F4B]"
          />
        </div>
        <select
          value={obligationFilter}
          onChange={(e) => setObligationFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 text-xs text-[#102F4B]"
        >
          <option value="">Todas las condiciones</option>
          <option value="not_obligated">No obligados a facturar</option>
          <option value="obligated">Obligados a facturar</option>
          <option value="pending">Pendiente de verificación</option>
        </select>
        <select
          value={residenceFilter}
          onChange={(e) => setResidenceFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 text-xs text-[#102F4B]"
        >
          <option value="">Toda residencia</option>
          <option value="resident">Residente</option>
          <option value="non_resident">No residente (Exterior)</option>
        </select>
      </div>

      <section className="rounded-2xl border border-[#D9ECFA] bg-white">
        {suppliersQuery.isLoading ? (
          <p className="py-12 text-center text-xs text-[#526E85]">Cargando proveedores...</p>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-xs text-[#526E85]">No hay proveedores registrados con estos filtros.</p>
        ) : (
          <>
            <div className="hidden overflow-x-auto xl:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E4F0FA] bg-[#F8FCFF] text-[11px] font-bold uppercase text-[#526E85]">
                  <tr>
                    <th className="px-4 py-3">Proveedor</th>
                    <th className="px-4 py-3">Identificación</th>
                    <th className="px-4 py-3">Residencia</th>
                    <th className="px-4 py-3">Tipo fiscal</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF6FC]">
                  {rows.map((s) => {
                    const badge = OBLIGATION_BADGE[s.invoicing_obligation] || OBLIGATION_BADGE.pending;
                    return (
                      <tr key={s.id} className="hover:bg-[#F8FCFF]">
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#102F4B]">{s.company_name}</p>
                          <p className="text-[11px] text-[#526E85]">{s.email}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#102F4B]">{s.dni}</td>
                        <td className="px-4 py-3 text-[#526E85]">
                          {s.tax_residence === "non_resident" ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#946200]">
                              <Globe size={12} /> Exterior ({s.city_name})
                            </span>
                          ) : (
                            "Residente CO"
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(s)}
                              className="rounded-lg border border-[#CFE4F5] bg-white p-1.5 text-[#102F4B]"
                              title="Editar"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await supportDocsApi.toggleSupplierActive(companyId, s.id);
                                await queryClient.invalidateQueries({ queryKey: ["suppliers", companyId] });
                              }}
                              className="rounded-lg border border-[#CFE4F5] bg-white p-1.5 text-[#526E85]"
                              title={s.is_active ? "Desactivar" : "Activar"}
                            >
                              <Power size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 p-3 xl:hidden">
              {rows.map((s) => {
                const badge = OBLIGATION_BADGE[s.invoicing_obligation] || OBLIGATION_BADGE.pending;
                return (
                  <div key={s.id} className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[#102F4B]">{s.company_name}</p>
                        <p className="text-[11px] text-[#526E85]">ID: {s.dni}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                      >
                        Editar
                      </button>
                    </div>
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Editar proveedor" : "Nuevo proveedor"}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3] disabled:opacity-60"
            >
              {saving ? "Guardando..." : "Guardar proveedor"}
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Identificación / NIT *</label>
            <div className="flex gap-1.5">
              <input
                value={form.dni}
                onChange={(e) => setForm((f) => ({ ...f, dni: e.target.value }))}
                className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
              />
              <button
                type="button"
                disabled={!form.dni.trim()}
                onClick={async () => {
                  try {
                    const res = (await supportDocsApi.lookupSupplierNit(companyId, form.dni.trim())) as {
                      found?: boolean;
                      supplier?: {
                        company_name?: string;
                        email?: string;
                        mobile?: string;
                        phone?: string;
                        address?: string;
                        invoicing_obligation?: "obligated" | "not_obligated" | "pending";
                      };
                      contact?: {
                        company_name?: string;
                        email?: string;
                        mobile?: string;
                        phone?: string;
                        address?: string;
                      };
                    };
                    const match = res.supplier || res.contact;
                    if (res.found && match) {
                      setForm((f) => ({
                        ...f,
                        company_name: match.company_name || f.company_name,
                        email: match.email || f.email,
                        mobile: match.mobile || match.phone || f.mobile,
                        address: match.address || f.address,
                        invoicing_obligation: res.supplier?.invoicing_obligation || f.invoicing_obligation,
                      }));
                      inventoryToast.success("Datos internos encontrados y precargados.");
                    } else {
                      inventoryToast.info("No existe registro previo; completa los datos del proveedor.");
                    }
                  } catch {
                    inventoryToast.error("No se pudo consultar el NIT.");
                  }
                }}
                className="shrink-0 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-2 text-xs font-bold text-[#1D74C5] hover:bg-[#EAF4FD] disabled:opacity-50"
              >
                Buscar NIT
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Nombre o razón social *</label>
            <input
              value={form.company_name}
              onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Obligación de facturar *</label>
            <select
              value={form.invoicing_obligation}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  invoicing_obligation: e.target.value as "obligated" | "not_obligated" | "pending",
                }))
              }
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="not_obligated">No obligado a facturar (Apto DS)</option>
              <option value="obligated">Obligado a facturar (Bloqueado DS)</option>
              <option value="pending">Pendiente de verificación</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Residencia fiscal *</label>
            <select
              value={form.tax_residence}
              onChange={(e) => {
                const val = e.target.value as "resident" | "non_resident" | "pending";
                setForm((f) => ({
                  ...f,
                  tax_residence: val,
                  country_id: val === "non_resident" ? "239" : "45",
                  country_name: val === "non_resident" ? "Estados Unidos" : "Colombia",
                }));
              }}
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="resident">Residente en Colombia</option>
              <option value="non_resident">No residente (Exterior)</option>
              <option value="pending">Pendiente de determinar</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Correo electrónico</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Ciudad</label>
            <input
              value={form.city_name}
              onChange={(e) => setForm((f) => ({ ...f, city_name: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">
              Dirección {form.tax_residence === "non_resident" ? "(obligatoria para no residentes)" : ""}
            </label>
            <input
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
