import { useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Activity, ChevronLeft, ChevronRight, Loader2, RefreshCw, Search } from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { cn } from "@/lib/utils";
import type { ApiResponse } from "@/types";

interface PortalAuditLog {
  id: number;
  action: string;
  entity: string;
  status: "success" | "error" | "warning";
  status_label: string;
  message: string;
  created_at: string;
  created_at_colombia: string;
  actor_name: string;
  actor_email: string;
}

const statusStyles: Record<string, string> = {
  success: "bg-[#D8F5EB] text-[#178C68]",
  warning: "bg-[#FFF3E0] text-[#B97812]",
  error: "bg-[#FDE8E8] text-[#C94455]",
};

export function PortalActivityPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const queryParams = useMemo(() => {
    const p = new URLSearchParams({ page: String(page) });
    if (companyId) p.set("company_id", companyId);
    if (search.trim()) p.set("search", search.trim());
    if (status) p.set("status", status);
    return p.toString();
  }, [page, companyId, search, status]);

  const activityQuery = useQuery({
    queryKey: ["portal-activity", queryParams],
    queryFn: async () => (await apiClient.get<ApiResponse<PortalAuditLog>>(`/portal/activity/?${queryParams}`)).data,
    placeholderData: keepPreviousData,
  });

  const rows = activityQuery.data?.results ?? [];
  const totalPages = Math.max(1, Math.ceil((activityQuery.data?.count ?? 0) / 20));

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">Actividad de mi empresa</h1>
        <p className="mt-0.5 text-sm text-[#6C8398]">
          Registro de operaciones y eventos realizados por los usuarios de tu empresa
        </p>
      </div>

      <section className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_2px_12px_rgba(79,159,240,0.04)] md:grid-cols-[1fr_200px]">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por acción, usuario o mensaje..."
            className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
        >
          <option value="">Todos los estados</option>
          <option value="success">Exitoso</option>
          <option value="warning">Advertencia</option>
          <option value="error">Error</option>
        </select>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        <div className="flex items-center justify-between border-b border-[#EEF6FC] px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
            <Activity size={16} className="text-[#246FC1]" />
            <span>Eventos registrados ({activityQuery.data?.count ?? 0})</span>
          </div>
          <RefreshCw size={15} className={cn("text-[#6C8398]", activityQuery.isFetching && "animate-spin")} />
        </div>

        <div className="overflow-x-auto">
          {activityQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#6C8398]">
              <Loader2 size={18} className="animate-spin" />
              Cargando actividad...
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FCFF] text-xs uppercase tracking-wide text-[#6C8398]">
                <tr>
                  <th className="px-3 py-3">Fecha</th>
                  <th className="px-3 py-3">Usuario</th>
                  <th className="px-3 py-3">Evento</th>
                  <th className="px-3 py-3">Detalle</th>
                  <th className="px-3 py-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF6FC]">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F8FCFF]">
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs text-[#6C8398]">
                      {row.created_at_colombia}
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="text-xs font-bold text-[#102F4B]">{row.actor_name || "Sistema"}</p>
                      <p className="text-[11px] text-[#6C8398] break-all">{row.actor_email || "—"}</p>
                    </td>
                    <td className="px-3 py-3.5 text-xs font-bold text-[#244A6B] break-words">{row.action}</td>
                    <td className="max-w-xs px-3 py-3.5 text-xs text-[#39566F] break-words">{row.message || row.entity}</td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold",
                          statusStyles[row.status] || "bg-[#EEF2F6] text-[#64748B]"
                        )}
                      >
                        {row.status_label === "info" ? "Informativo" : row.status_label}
                      </span>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-sm text-[#6C8398]">
                      No hay eventos registrados para esta empresa.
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
    </div>
  );
}
