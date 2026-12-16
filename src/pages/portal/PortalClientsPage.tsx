import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useOutletContext } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { CommercialContactFormModal, type CommercialContact } from "@/components/portal/CommercialContactFormModal";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/notify";
import { cn } from "@/lib/utils";
import type { ApiResponse } from "@/types";

export function PortalClientsPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CommercialContact | null>(null);
  const [viewing, setViewing] = useState<CommercialContact | null>(null);

  const queryParams = useMemo(() => {
    const p = new URLSearchParams({ page: String(page) });
    if (companyId) p.set("company_id", companyId);
    if (search.trim()) p.set("search", search.trim());
    if (activeFilter) p.set("is_active", activeFilter);
    return p.toString();
  }, [page, companyId, search, activeFilter]);

  const contactsQuery = useQuery({
    queryKey: ["portal-contacts", queryParams],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<CommercialContact>>(`/portal/contacts/?${queryParams}`)).data,
    placeholderData: keepPreviousData,
  });

  const toggleMutation = useMutation({
    mutationFn: async (contact: CommercialContact) =>
      (
        await apiClient.post<CommercialContact>(
          `/portal/contacts/${contact.id}/toggle-active/`,
          companyId ? { company_id: companyId } : {}
        )
      ).data,
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ["portal-contacts"] });
      toast.success(
        updated.is_active ? "Cliente activado" : "Cliente desactivado",
        `${updated.company_name} ahora está ${updated.is_active ? "activo" : "inactivo"}.`
      );
    },
    onError: (err: any) => {
      toast.error("No se pudo actualizar", err?.response?.data?.detail || "Error al cambiar el estado.");
    },
  });

  const rows = contactsQuery.data?.results ?? [];
  const totalPages = Math.max(1, Math.ceil((contactsQuery.data?.count ?? 0) / 20));

  return (
    <div className="mx-auto max-w-[1360px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">Clientes</h1>
          <p className="mt-0.5 text-sm text-[#6C8398]">
            Administra los clientes de tu empresa y su información de facturación.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="gap-2 rounded-xl bg-[#246FC1] text-white shadow-none hover:bg-[#1D5FA8]"
        >
          <Plus size={16} />
          Nuevo cliente
        </Button>
      </div>

      {/* Filters */}
      <section className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_2px_12px_rgba(79,159,240,0.04)] md:grid-cols-[1fr_200px]">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por nombre, identificación o correo..."
            className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
          />
        </div>
        <select
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value as "" | "true" | "false");
            setPage(1);
          }}
          className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
        >
          <option value="">Todos los estados</option>
          <option value="true">Activos</option>
          <option value="false">Inactivos</option>
        </select>
      </section>

      {/* Table */}
      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        <div className="flex items-center justify-between border-b border-[#EEF6FC] px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
            <Users size={16} className="text-[#246FC1]" />
            <span>Clientes registrados ({contactsQuery.data?.count ?? 0})</span>
          </div>
          <RefreshCw size={15} className={cn("text-[#6C8398]", contactsQuery.isFetching && "animate-spin")} />
        </div>

        <div className="overflow-x-auto">
          {contactsQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#6C8398]">
              <Loader2 size={18} className="animate-spin" />
              Cargando clientes...
            </div>
          ) : (
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-[#F8FCFF] text-xs uppercase tracking-wide text-[#6C8398]">
                <tr>
                  <th className="px-5 py-3">Cliente</th>
                  <th className="px-5 py-3">Identificación</th>
                  <th className="px-5 py-3">Correo electrónico</th>
                  <th className="px-5 py-3">Teléfono</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF6FC]">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F8FCFF]">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[#102F4B]">{row.company_name}</p>
                      <p className="text-xs text-[#6C8398]">{row.type_organization_label}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-[#39566F]">
                      {row.identity_document_name || "Doc."} {row.dni}
                      {row.verification_digit ? `-${row.verification_digit}` : ""}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#39566F]">{row.email}</td>
                    <td className="px-5 py-3.5 text-xs text-[#39566F]">{row.mobile || "—"}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold",
                          row.is_active ? "bg-[#D8F5EB] text-[#178C68]" : "bg-[#EEF2F6] text-[#64748B]"
                        )}
                      >
                        {row.is_active ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Consultar"
                          onClick={() => setViewing(row)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#39566F] hover:bg-[#E8F0FE] hover:text-[#246FC1]"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          title="Editar"
                          onClick={() => {
                            setEditing(row);
                            setFormOpen(true);
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#39566F] hover:bg-[#E8F0FE] hover:text-[#246FC1]"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          disabled={toggleMutation.isPending}
                          title={row.is_active ? "Desactivar" : "Activar"}
                          onClick={() => toggleMutation.mutate(row)}
                          className={cn(
                            "inline-flex h-8 w-8 items-center justify-center rounded-lg",
                            row.is_active
                              ? "text-[#C94455] hover:bg-[#FDE8E8]"
                              : "text-[#178C68] hover:bg-[#D8F5EB]"
                          )}
                        >
                          {row.is_active ? <PowerOff size={15} /> : <Power size={15} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#6C8398]">
                      No hay clientes comerciales registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#EEF6FC] px-5 py-3">
          <span className="text-xs text-[#6C8398]">
            Página {page} de {totalPages}
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="flex h-8 items-center gap-1 rounded-lg border border-[#D9ECFA] px-2.5 text-xs font-semibold text-[#39566F] disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Anterior
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="flex h-8 items-center gap-1 rounded-lg border border-[#D9ECFA] px-2.5 text-xs font-semibold text-[#39566F] disabled:opacity-40"
            >
              Siguiente <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </section>

      {formOpen && (
        <CommercialContactFormModal
          initialContact={editing}
          companyId={companyId}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
        />
      )}

      {viewing &&
        createPortal(
          <div
            className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/45 p-4 backdrop-blur-sm"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setViewing(null);
            }}
          >
            <section role="dialog" aria-modal="true" aria-label={`Detalle de ${viewing.company_name}`} className="w-full max-w-xl rounded-2xl border border-[#D9ECFA] bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between border-b border-[#EEF6FC] pb-3">
                <div>
                  <h2 className="text-lg font-extrabold text-[#102F4B]">{viewing.company_name}</h2>
                  <p className="text-xs text-[#6C8398]">
                    {viewing.identity_document_name || "Documento"} {viewing.dni}
                    {viewing.verification_digit ? `-${viewing.verification_digit}` : ""} · {viewing.type_organization_label}
                  </p>
                </div>
                <button type="button" aria-label="Cerrar" onClick={() => setViewing(null)} className="text-[#6C8398] hover:text-[#102F4B]">
                  <X size={18} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#F8FCFF] p-3">
                  <span className="text-[#6C8398]">Correo electrónico</span>
                  <p className="mt-1 font-bold text-[#102F4B]">{viewing.email}</p>
                </div>
                <div className="rounded-xl bg-[#F8FCFF] p-3">
                  <span className="text-[#6C8398]">Teléfono</span>
                  <p className="mt-1 font-bold text-[#102F4B]">{viewing.mobile || "—"}</p>
                </div>
                <div className="rounded-xl bg-[#F8FCFF] p-3">
                  <span className="text-[#6C8398]">Ubicación</span>
                  <p className="mt-1 font-bold text-[#102F4B]">
                    {viewing.city_name || viewing.city_id} {viewing.department_name ? `(${viewing.department_name})` : ""}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FCFF] p-3">
                  <span className="text-[#6C8398]">Dirección y código postal</span>
                  <p className="mt-1 font-bold text-[#102F4B]">
                    {viewing.address || "—"} · {viewing.postal_code}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FCFF] p-3">
                  <span className="text-[#6C8398]">Régimen fiscal</span>
                  <p className="mt-1 font-bold text-[#102F4B]">{viewing.tax_regime_name || viewing.tax_regime_id}</p>
                </div>
                <div className="rounded-xl bg-[#F8FCFF] p-3">
                  <span className="text-[#6C8398]">Responsabilidad tributaria</span>
                  <p className="mt-1 font-bold text-[#102F4B]">{viewing.tax_level_name || viewing.tax_level_id}</p>
                </div>
              </div>
              <div className="flex justify-end border-t border-[#EEF6FC] pt-3">
                <Button
                  type="button"
                  onClick={() => {
                    const c = viewing;
                    setViewing(null);
                    setEditing(c);
                    setFormOpen(true);
                  }}
                  className="rounded-xl bg-[#246FC1] text-white hover:bg-[#1D5FA8]"
                >
                  Editar cliente
                </Button>
              </div>
            </section>
          </div>,
          document.body
        )}
    </div>
  );
}
