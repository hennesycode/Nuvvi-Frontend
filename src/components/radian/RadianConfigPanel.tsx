import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, Mail, Plus, RefreshCw, ShieldAlert, Star, Trash2, UserCheck } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { radianApi } from "@/services/radianApi";

interface RadianConfigPanelProps {
  companyId: string;
}

export function RadianConfigPanel({ companyId }: RadianConfigPanelProps) {
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const [savingMode, setSavingMode] = useState(false);
  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [savingPerson, setSavingPerson] = useState(false);
  const [numberingBusy, setNumberingBusy] = useState(false);

  const [personForm, setPersonForm] = useState({
    identity_document_id: 1,
    dni: "",
    first_name: "",
    last_name: "",
    email: "",
    job_title: "",
    department: "",
  });

  const configQuery = useQuery({
    queryKey: ["radian-config", companyId],
    enabled: Boolean(companyId),
    queryFn: () => radianApi.getConfig(companyId, false),
  });

  const refreshAll = async (syncRemote = true) => {
    setSyncing(true);
    try {
      await radianApi.getConfig(companyId, syncRemote);
      await queryClient.invalidateQueries({ queryKey: ["radian-config", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["radian-summary", companyId] });
      if (syncRemote) inventoryToast.success("Configuración RADIAN sincronizada.");
    } catch {
      inventoryToast.error("No fue posible sincronizar la configuración RADIAN.");
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleMode = async (auto: boolean) => {
    setSavingMode(true);
    try {
      await radianApi.setEventsMode(companyId, auto);
      await queryClient.invalidateQueries({ queryKey: ["radian-config", companyId] });
      inventoryToast.success(auto ? "Modo automático activado." : "Modo manual activado (recomendado).");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No se pudo cambiar el modo de eventos.");
    } finally {
      setSavingMode(false);
    }
  };

  const handleRegisterNumbering = async () => {
    setNumberingBusy(true);
    try {
      await radianApi.registerNumbering(companyId, {
        prefix: "EV",
        invoice_name: "EVENTOS DE RECEPCION RADIAN",
      });
      await queryClient.invalidateQueries({ queryKey: ["radian-config", companyId] });
      inventoryToast.success("Numeración de eventos (tipo 12) configurada.");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No se pudo registrar la numeración de eventos.");
    } finally {
      setNumberingBusy(false);
    }
  };

  const handleCreatePerson = async () => {
    if (!personForm.dni.trim() || !personForm.first_name.trim() || !personForm.last_name.trim()) {
      inventoryToast.error("Completa identificación, nombres y apellidos.");
      return;
    }
    setSavingPerson(true);
    try {
      await radianApi.createPerson(companyId, personForm);
      setPersonModalOpen(false);
      setPersonForm({
        identity_document_id: 1,
        dni: "",
        first_name: "",
        last_name: "",
        email: "",
        job_title: "",
        department: "",
      });
      await queryClient.invalidateQueries({ queryKey: ["radian-config", companyId] });
      inventoryToast.success("Persona de recepción registrada.");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No se pudo registrar la persona de recepción.");
    } finally {
      setSavingPerson(false);
    }
  };

  const cfg = configQuery.data?.config;
  const people = configQuery.data?.people || [];
  const bootstrap = configQuery.data?.bootstrap;

  return (
    <div className="space-y-4">
      {bootstrap && !bootstrap.ready_for_events && (
        <div className="rounded-2xl border border-[#BBDDFB] bg-[#EAF4FE] p-4 text-xs text-[#102F4B]">
          <p className="font-extrabold">Requisitos pendientes para operación RADIAN completa</p>
          <ul className="mt-1.5 space-y-1 text-[#39566F]">
            {bootstrap.missing_for_events.map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4">
        <div>
          <h3 className="text-base font-extrabold text-[#102F4B]">Configuración RADIAN y Recepción Electrónica</h3>
          <p className="text-xs text-[#526E85]">
            Administra buzón de facturas, numeración de eventos (tipo 12), personas firmantes y modo de envío.
          </p>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={() => refreshAll(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3.5 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F3F8FD] disabled:opacity-60"
        >
          <RefreshCw size={14} className={syncing ? "animate-spin" : ""} /> Sincronizar estado fiscal
        </button>
      </div>

      {cfg?.last_plan_status === "reception_not_in_plan" && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#F5D487] bg-[#FFF8E6] p-4 text-xs text-[#946200]">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-bold">Módulo de recepción restringido en el plan del proveedor</p>
            <p className="mt-0.5">{cfg.last_plan_message}</p>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-[#526E85]">Buzón de recepción</p>
            {cfg?.mailbox_provisioned ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EBFBF5] px-2.5 py-0.5 text-[11px] font-bold text-[#178C68]">
                <CheckCircle2 size={12} /> Activo
              </span>
            ) : (
              <span className="rounded-full bg-[#FFF8E6] px-2.5 py-0.5 text-[11px] font-bold text-[#946200]">
                Pendiente de persona
              </span>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <Mail size={15} className="shrink-0 text-[#1D74C5]" />
              <span className="truncate text-xs font-semibold text-[#102F4B]">
                {cfg?.mailbox_address || "Registra la primera persona de recepción para obtener tu buzón"}
              </span>
            </div>
            {cfg?.mailbox_address && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(cfg.mailbox_address);
                  inventoryToast.success("Dirección del buzón copiada.");
                }}
                className="shrink-0 rounded-lg border border-[#CFE4F5] bg-white p-1.5 text-[#102F4B] hover:bg-[#F3F8FD]"
                title="Copiar dirección"
              >
                <Copy size={13} />
              </button>
            )}
          </div>
          {cfg?.last_mailbox_quota && typeof cfg.last_mailbox_quota.used === "number" && (
            <p className="text-xs text-[#526E85]">
              Cupo recepción: <strong className="text-[#102F4B]">{cfg.last_mailbox_quota.used}</strong> /{" "}
              {cfg.last_mailbox_quota.unlimited ? "Ilimitado" : cfg.last_mailbox_quota.limit}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-[#526E85]">Numeración de eventos (Tipo 12)</p>
            {cfg?.active_event_numbering_id ? (
              <span className="rounded-full bg-[#EBFBF5] px-2.5 py-0.5 text-[11px] font-bold text-[#178C68]">
                Prefijo {cfg.active_event_prefix || "EV"}
              </span>
            ) : (
              <span className="rounded-full bg-[#FFF8E6] px-2.5 py-0.5 text-[11px] font-bold text-[#946200]">
                Sin numeración
              </span>
            )}
          </div>
          <p className="text-xs text-[#526E85]">
            La DIAN exige una numeración interna activa (tipo 12) para emitir acuses, recibos, aceptaciones y reclamos.
          </p>
          {!cfg?.active_event_numbering_id && (
            <button
              type="button"
              disabled={numberingBusy}
              onClick={handleRegisterNumbering}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#155FA3] disabled:opacity-60"
            >
              <Plus size={14} /> {numberingBusy ? "Creando..." : "Crear numeración EV automática"}
            </button>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#526E85]">Modo de emisión de eventos</p>
            <p className="mt-0.5 text-xs text-[#526E85]">
              En modo manual tú decides cada evento (030, 032, 033, 031). El modo automático envía 030, 032 y{" "}
              <strong>033 (Aceptación expresa)</strong> sin intervención y bloquea reclamos posteriores.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-1">
            <button
              type="button"
              disabled={savingMode}
              onClick={() => handleToggleMode(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                !cfg?.send_events_auto ? "bg-[#102F4B] text-white" : "text-[#526E85]"
              }`}
            >
              Manual (Recomendado)
            </button>
            <button
              type="button"
              disabled={savingMode}
              onClick={() => handleToggleMode(true)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                cfg?.send_events_auto ? "bg-[#946200] text-white" : "text-[#526E85]"
              }`}
            >
              Automático
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold text-[#102F4B]">Personas de recepción autorizadas</p>
            <p className="text-xs text-[#526E85]">Firman electrónicamente los eventos RADIAN ante la DIAN.</p>
          </div>
          <button
            type="button"
            onClick={() => setPersonModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#155FA3]"
          >
            <Plus size={14} /> Agregar persona
          </button>
        </div>

        {people.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CFE4F5] bg-[#F8FCFF] p-5 text-center text-xs text-[#526E85]">
            Aún no hay personas de recepción registradas. Agrega la primera para activar el buzón y firmar eventos.
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {people.map((person) => (
              <div
                key={person.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <UserCheck size={14} className="shrink-0 text-[#1D74C5]" />
                    <p className="truncate text-xs font-bold text-[#102F4B]">{person.full_name}</p>
                    {person.is_default && (
                      <span className="rounded-full bg-[#E8F4FD] px-2 py-0.5 text-[10px] font-bold text-[#1D74C5]">
                        Principal
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[#526E85]">
                    Doc: {person.dni} · {person.job_title || "Sin cargo"}
                  </p>
                  {person.email && <p className="truncate text-[11px] text-[#526E85]">{person.email}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {!person.is_default && (
                    <button
                      type="button"
                      onClick={async () => {
                        await radianApi.setDefaultPerson(companyId, person.matias_uuid);
                        await queryClient.invalidateQueries({ queryKey: ["radian-config", companyId] });
                        inventoryToast.success("Persona principal actualizada.");
                      }}
                      className="rounded-lg border border-[#CFE4F5] bg-white p-1.5 text-[#1D74C5] hover:bg-[#F3F8FD]"
                      title="Marcar como principal"
                    >
                      <Star size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await radianApi.deletePerson(companyId, person.matias_uuid);
                        await queryClient.invalidateQueries({ queryKey: ["radian-config", companyId] });
                        inventoryToast.success("Persona eliminada.");
                      } catch (err: unknown) {
                        const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
                        inventoryToast.error(msg || "No se pudo eliminar la persona.");
                      }
                    }}
                    className="rounded-lg border border-[#F5C6CD] bg-white p-1.5 text-[#9B2C3F] hover:bg-[#FFF5F6]"
                    title="Eliminar persona"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={personModalOpen}
        onClose={() => setPersonModalOpen(false)}
        title="Nueva persona de recepción"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPersonModalOpen(false)}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={savingPerson}
              onClick={handleCreatePerson}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3] disabled:opacity-60"
            >
              {savingPerson ? "Guardando..." : "Guardar persona"}
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Identificación *</label>
            <input
              value={personForm.dni}
              onChange={(e) => setPersonForm((p) => ({ ...p, dni: e.target.value }))}
              placeholder="Ej. 1012345678"
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Correo</label>
            <input
              type="email"
              value={personForm.email}
              onChange={(e) => setPersonForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="recepcion@empresa.com"
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Nombres *</label>
            <input
              value={personForm.first_name}
              onChange={(e) => setPersonForm((p) => ({ ...p, first_name: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Apellidos *</label>
            <input
              value={personForm.last_name}
              onChange={(e) => setPersonForm((p) => ({ ...p, last_name: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Cargo</label>
            <input
              value={personForm.job_title}
              onChange={(e) => setPersonForm((p) => ({ ...p, job_title: e.target.value }))}
              placeholder="Analista contable"
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Área</label>
            <input
              value={personForm.department}
              onChange={(e) => setPersonForm((p) => ({ ...p, department: e.target.value }))}
              placeholder="Contabilidad"
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
