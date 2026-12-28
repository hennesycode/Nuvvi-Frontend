import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { supportDocsApi } from "@/services/supportDocsApi";

export function SupportDocConfigSection({ companyId }: { companyId: string }) {
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);

  const cfgQuery = useQuery({
    queryKey: ["ds-config", companyId],
    enabled: Boolean(companyId),
    queryFn: () => supportDocsApi.getConfig(companyId, false),
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      await supportDocsApi.getConfig(companyId, true);
      await queryClient.invalidateQueries({ queryKey: ["ds-config", companyId] });
      inventoryToast.success("Configuración Documento Soporte sincronizada.");
    } catch {
      inventoryToast.error("No fue posible sincronizar Documento Soporte con el servicio fiscal.");
    } finally {
      setSyncing(false);
    }
  };

  const cfg = cfgQuery.data?.config;
  const readiness = cfgQuery.data?.readiness;

  return (
    <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#246FC1]">Documento soporte (Software tipo 3)</p>
          <p className="text-xs text-[#526E85]">
            Software independiente de facturación, resolución tipo 11 y numeración interna tipo 15 para notas de ajuste.
          </p>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={handleSync}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 text-xs font-bold text-[#102F4B]"
        >
          <RefreshCw size={13} className={syncing ? "animate-spin" : ""} /> Sincronizar DS
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 text-xs">
        <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
          <p className="font-bold text-[#102F4B]">Software de Facturación Electrónica (type_id=3)</p>
          <p className="mt-1 text-[#526E85]">
            {readiness?.software_configured ? `Configurado (${cfg?.software_id || cfg?.software_identification})` : "Pendiente"}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
          <p className="font-bold text-[#102F4B]">Resolución DS (tipo 11)</p>
          <p className="mt-1 text-[#526E85]">
            {cfg?.ds_active ? `${cfg.ds_prefix} · ${cfg.ds_resolution_number}` : "Sin resolución activa"}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
          <p className="font-bold text-[#102F4B]">Notas de ajuste (tipo 15)</p>
          <p className="mt-1 text-[#526E85]">
            {cfg?.na_active ? `Prefijo ${cfg.na_prefix}` : "Pendiente de numeración"}
          </p>
        </div>
      </div>

      {readiness && (
        <div className="flex items-center gap-2 text-xs">
          {readiness.ready_for_production ? (
            <span className="inline-flex items-center gap-1 font-bold text-[#178C68]">
              <CheckCircle2 size={14} /> Documento Soporte listo
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[#946200]">
              <ShieldAlert size={14} /> {readiness.missing[0] || "Configuración pendiente"}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
