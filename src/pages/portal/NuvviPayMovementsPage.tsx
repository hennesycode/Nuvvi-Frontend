import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  CreditCard,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { useNuvviPaySocket } from "@/hooks/useNuvviPaySocket";
import { useNuvviPayVoice } from "@/hooks/useNuvviPayVoice";
import { NuvviPayVoiceModal } from "@/components/nuvvipay/NuvviPayVoiceModal";
import { SoundwaveBars } from "@/components/nuvvipay/NuvviPayVoicePanel";
import {
  formatNuvviPayCop,
  formatNuvviPayDate,
  nuvvipayApi,
  relativeTime,
  type NuvviPayContext,
  type NuvviPayMovement,
  type NuvviPaySocketEvent,
} from "@/services/nuvvipayApi";
import {
  NuvviPayLockedCard,
  NuvviPayPageHeader,
  NuvviPaySourceBadge,
  NuvviPaySourceLogo,
} from "@/components/nuvvipay/NuvviPayShared";
import { cn } from "@/lib/utils";

function kindIcon(kind: string) {
  if (kind === "sms") return MessageSquare;
  if (kind === "manual") return CreditCard;
  return Activity;
}

export function NuvviPayMovementsPage() {
  const { portal, isLoading: portalLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const companyId = portal?.active_company?.id;
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [kind, setKind] = useState("");
  const [liveMovements, setLiveMovements] = useState<NuvviPayMovement[]>([]);
  const [selectedMovement, setSelectedMovement] = useState<NuvviPayMovement | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const searchTimer = useRef<number | null>(null);

  useEffect(() => {
    if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => {
      if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
    };
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [source, kind]);

  useEffect(() => {
    setLiveMovements([]);
  }, [companyId, page, search, source, kind]);

  const contextQuery = useQuery({
    queryKey: ["nuvvipay-context", companyId],
    queryFn: () => nuvvipayApi.getContext(companyId as string),
    enabled: Boolean(companyId),
    refetchInterval: 30000,
    retry: 1,
  });
  const context = contextQuery.data;
  const subscriptionActive = Boolean(context?.subscription_active);

  const voice = useNuvviPayVoice({
    companyId,
    availableVoices: context?.voices,
    companyVoiceId: context?.config?.voice_id,
  });
  const voiceConfigMutation = useMutation({
    mutationFn: (voiceId: string) => nuvvipayApi.updateConfig(companyId as string, { voice_id: voiceId }),
    onSuccess: (updatedConfig) => {
      queryClient.setQueryData<NuvviPayContext>(["nuvvipay-context", companyId], (old) =>
        old ? { ...old, config: updatedConfig } : old,
      );
      inventoryToast.success("Voz predeterminada guardada para tu empresa.");
    },
    onError: () => inventoryToast.error("No se pudo guardar la voz seleccionada."),
  });
  const voiceEnabledRef = useRef(true);
  voiceEnabledRef.current = Boolean(voice.preferences.enabled && (context?.config?.local_alerts_enabled ?? true));
  const enqueueMovementRef = useRef(voice.enqueueMovement);
  enqueueMovementRef.current = voice.enqueueMovement;

  const movementsQuery = useQuery({
    queryKey: ["nuvvipay-movements", companyId, page, search, source, kind],
    queryFn: () =>
      nuvvipayApi.getMovements(companyId as string, {
        page,
        page_size: 50,
        source: source || undefined,
        kind: kind || undefined,
        search: search || undefined,
      }),
    enabled: Boolean(companyId) && subscriptionActive,
    placeholderData: keepPreviousData,
    refetchInterval: 60000,
    retry: 1,
  });

  const handleSocketEvent = useCallback(
    (event: NuvviPaySocketEvent) => {
      if (event.event === "movement.created") {
        const movement = event.movement;
        inventoryToast.success(
          `Nuevo pago ${movement.source_label}: ${formatNuvviPayCop(movement.amount_cop)}${movement.sender_name ? ` · ${movement.sender_name}` : ""}`,
        );
        if (voiceEnabledRef.current) {
          enqueueMovementRef.current(movement);
        }
        const noFilters = !search && !source && !kind && page === 1;
        if (noFilters) {
          setLiveMovements((current) =>
            current.some((item) => item.id === movement.id) ? current : [movement, ...current].slice(0, 50),
          );
        } else {
          void queryClient.invalidateQueries({ queryKey: ["nuvvipay-movements", companyId] });
        }
        // Refresca estadísticas (Hoy/Nequi/Daviplata/Bancolombia) sin recargar toda la tabla.
        queryClient.setQueryData<NuvviPayContext>(["nuvvipay-context", companyId], (old) => {
          if (!old) return old;
          const isToday = new Date(movement.received_at).toDateString() === new Date().toDateString();
          if (!isToday) return old;
          return {
            ...old,
            stats: {
              ...old.stats,
              today_count: old.stats.today_count + 1,
              today_total: old.stats.today_total + movement.amount_cop,
              nequi_today_count: old.stats.nequi_today_count + (movement.source === "nequi" ? 1 : 0),
              nequi_today_total: old.stats.nequi_today_total + (movement.source === "nequi" ? movement.amount_cop : 0),
              daviplata_today_count: old.stats.daviplata_today_count + (movement.source === "daviplata" ? 1 : 0),
              daviplata_today_total: old.stats.daviplata_today_total + (movement.source === "daviplata" ? movement.amount_cop : 0),
              bancolombia_today_count: old.stats.bancolombia_today_count + (movement.source === "bancolombia" ? 1 : 0),
              bancolombia_today_total: old.stats.bancolombia_today_total + (movement.source === "bancolombia" ? movement.amount_cop : 0),
              total_count: old.stats.total_count + 1,
              total_amount: old.stats.total_amount + movement.amount_cop,
            },
          };
        });
        void queryClient.invalidateQueries({ queryKey: ["nuvvipay-context", companyId] });
      } else if (event.event === "device.updated") {
        void queryClient.invalidateQueries({ queryKey: ["nuvvipay-context", companyId] });
      } else if (event.event === "config.updated") {
        queryClient.setQueryData<NuvviPayContext>(["nuvvipay-context", companyId], (old) =>
          old ? { ...old, config: event.config } : old,
        );
      }
    },
    [companyId, kind, page, queryClient, search, source],
  );

  const socketState = useNuvviPaySocket({
    companyId,
    enabled: Boolean(companyId) && subscriptionActive,
    onEvent: handleSocketEvent,
  });

  const movements = useMemo(() => {
    const serverResults = movementsQuery.data?.results ?? [];
    const ids = new Set(serverResults.map((item) => item.id));
    const merged = [...liveMovements.filter((item) => !ids.has(item.id)), ...serverResults];
    return merged.sort((a, b) => new Date(b.received_at).getTime() - new Date(a.received_at).getTime());
  }, [liveMovements, movementsQuery.data?.results]);

  const extraLive = useMemo(() => {
    const serverResults = movementsQuery.data?.results ?? [];
    const ids = new Set(serverResults.map((item) => item.id));
    return liveMovements.filter((item) => !ids.has(item.id)).length;
  }, [liveMovements, movementsQuery.data?.results]);

  const hasFilters = Boolean(search || source || kind);

  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setSource("");
    setKind("");
    setPage(1);
  };

  const copyRawText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      inventoryToast.success("Texto copiado al portapapeles.");
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch {
      inventoryToast.error("No se pudo copiar el texto.");
    }
  };

  if (portalLoading) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-4">
        <div className="h-24 animate-pulse rounded-3xl bg-white/80" />
        <div className="h-64 animate-pulse rounded-3xl bg-white/80" />
      </div>
    );
  }

  if (!companyId) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#D9ECFA] bg-white p-8 text-center">
        <p className="font-manrope text-lg font-extrabold text-[#102F4B]">Selecciona una empresa</p>
        <p className="mt-1 text-sm text-[#6C8398]">Los movimientos NuvviPay se muestran por empresa activa.</p>
      </div>
    );
  }

  if (contextQuery.isLoading && !context) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-5">
        <div className="h-16 w-72 animate-pulse rounded-2xl bg-[#E6F1FA]" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="h-24 animate-pulse rounded-2xl bg-white/85" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-3xl bg-white/85" />
      </div>
    );
  }

  if (contextQuery.isError && !context) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#F8B4B4] bg-[#FEF2F2] p-8 text-center">
        <p className="font-manrope text-lg font-extrabold text-[#B91C1C]">No pudimos cargar los movimientos</p>
        <p className="mt-1 text-sm text-[#8C3B45]">Revisa tu conexión e intenta nuevamente.</p>
        <button
          type="button"
          onClick={() => void Promise.all([contextQuery.refetch(), movementsQuery.refetch()])}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#B91C1C] ring-1 ring-[#F8B4B4] hover:bg-[#FFF7F7]"
        >
          <RefreshCw size={14} /> Reintentar
        </button>
      </div>
    );
  }

  if (context && !context.subscription_active) {
    return <NuvviPayLockedCard subscription={context.subscription} />;
  }

  const stats = context?.stats;
  const totalPages = movementsQuery.data?.total_pages ?? 1;
  const totalCount = (movementsQuery.data?.count ?? 0) + extraLive;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 animate-in fade-in duration-300">
      <NuvviPayPageHeader
        title="Movimientos NuvviPay"
        subtitle="Pagos de Nequi, Daviplata y Bancolombia reportados por Nuvvi Móvil, Atajos iPhone y la API en tiempo real."
        socketState={socketState}
        actions={[
          <button
            key="voice"
            type="button"
            onClick={() => {
              voice.unlockAudio();
              setVoiceModalOpen(true);
            }}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]",
              voice.autoplayBlocked
                ? "border-[#F5D487] bg-[#FFF8E6] text-[#946200] hover:bg-[#FFF2CC]"
                : voice.preferences.enabled && (context?.config?.local_alerts_enabled ?? true)
                  ? "border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68] hover:bg-[#DCF6EC]"
                  : "border-[#D9ECFA] bg-white text-[#6C8398] hover:bg-[#F8FCFF]",
            )}
          >
            {voice.preferences.enabled && (context?.config?.local_alerts_enabled ?? true) ? (
              <Volume2 size={14} />
            ) : (
              <VolumeX size={14} />
            )}
            {voice.autoplayBlocked
              ? "Activar voz"
              : voice.preferences.enabled && (context?.config?.local_alerts_enabled ?? true)
                ? "Voz activa"
                : "Voz silenciada"}
          </button>,
          <button
            key="refresh"
            type="button"
            onClick={() => {
              void movementsQuery.refetch();
              void contextQuery.refetch();
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#39566F] transition hover:bg-[#F8FCFF] hover:text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
          >
            <RefreshCw size={14} className={movementsQuery.isFetching ? "animate-spin" : ""} />
            Actualizar
          </button>,
          <Link
            key="config"
            to="/app/nuvvipay/configuracion"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#102F4B] transition hover:bg-[#F8FCFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
          >
            <Settings size={14} /> Configuración
          </Link>,
        ]}
      />

      {/* Estadísticas */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_6px_20px_rgba(16,47,75,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#6C8398]">Hoy</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl border border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68]">
              <Activity size={15} />
            </span>
          </div>
          <p className="mt-2 font-manrope text-xl font-extrabold tabular-nums text-[#102F4B]">
            {formatNuvviPayCop(stats?.today_total)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#6C8398]">{stats?.today_count ?? 0} pagos recibidos</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_6px_20px_rgba(16,47,75,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#6C8398]">Nequi</span>
            <NuvviPaySourceBadge source="nequi" size="sm" />
          </div>
          <p className="mt-2 font-manrope text-xl font-extrabold tabular-nums text-[#102F4B]">
            {formatNuvviPayCop(stats?.nequi_today_total)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#6C8398]">{stats?.nequi_today_count ?? 0} hoy</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_6px_20px_rgba(16,47,75,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#6C8398]">Daviplata</span>
            <NuvviPaySourceBadge source="daviplata" size="sm" />
          </div>
          <p className="mt-2 font-manrope text-xl font-extrabold tabular-nums text-[#102F4B]">
            {formatNuvviPayCop(stats?.daviplata_today_total)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#6C8398]">{stats?.daviplata_today_count ?? 0} hoy</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_6px_20px_rgba(16,47,75,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#6C8398]">Bancolombia</span>
            <NuvviPaySourceBadge source="bancolombia" size="sm" />
          </div>
          <p className="mt-2 font-manrope text-xl font-extrabold tabular-nums text-[#102F4B]">
            {formatNuvviPayCop(stats?.bancolombia_today_total)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#6C8398]">{stats?.bancolombia_today_count ?? 0} hoy</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_6px_20px_rgba(16,47,75,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#6C8398]">Dispositivos</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl border border-[#D9ECFA] bg-[#EDF8FF] text-[#246FC1]">
              <Smartphone size={15} />
            </span>
          </div>
          <p className="mt-2 font-manrope text-xl font-extrabold tabular-nums text-[#102F4B]">
            {stats?.online_devices ?? 0}/{stats?.active_devices ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#6C8398]">en línea ahora</p>
        </div>
      </div>

      {/* Filtros */}
      <section className="rounded-3xl border border-[#D9ECFA] bg-white p-4 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6C8398]" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Buscar por remitente, monto, texto o dispositivo…"
              aria-label="Buscar movimientos"
              className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-10 pr-9 text-sm text-[#102F4B] outline-none transition placeholder:text-[#8AA0B3] focus:border-[#4F9FF0] focus:bg-white focus:ring-2 focus:ring-[#4F9FF0]/15"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setSearchInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6C8398] hover:bg-[#EEF6FC] hover:text-[#102F4B]"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={source}
              onChange={(event) => setSource(event.target.value)}
              aria-label="Filtrar por medio"
              className="h-11 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-bold text-[#39566F] outline-none focus:border-[#4F9FF0]"
            >
              <option value="">Todos los medios</option>
              <option value="nequi">Nequi</option>
              <option value="daviplata">Daviplata</option>
              <option value="bancolombia">Bancolombia</option>
            </select>
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value)}
              aria-label="Filtrar por tipo"
              className="h-11 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-bold text-[#39566F] outline-none focus:border-[#4F9FF0]"
            >
              <option value="">Todos los tipos</option>
              <option value="notification">Notificación</option>
              <option value="sms">SMS</option>
              <option value="manual">Manual</option>
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-xs font-bold text-[#6C8398] transition hover:bg-[#F8FCFF] hover:text-[#102F4B]"
              >
                <X size={13} /> Limpiar
              </button>
            )}
          </div>
        </div>
        <p className="mt-3 text-[11.5px] font-semibold text-[#6C8398]">
          {movementsQuery.isFetching && !movementsQuery.isLoading
            ? "Actualizando movimientos…"
            : `${totalCount} ${totalCount === 1 ? "movimiento" : "movimientos"} en total${hasFilters ? " con los filtros actuales" : ""}`}
        </p>
      </section>

      {/* Lista */}
      <section className="overflow-hidden rounded-3xl border border-[#D9ECFA] bg-white shadow-[0_10px_32px_rgba(16,47,75,0.05)]">
        {movementsQuery.isLoading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} className="flex animate-pulse items-center gap-4 rounded-2xl border border-[#EEF6FC] p-4">
                <div className="h-10 w-10 rounded-xl bg-[#EEF6FC]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-32 rounded bg-[#EEF6FC]" />
                  <div className="h-2.5 w-48 rounded bg-[#F4F9FF]" />
                </div>
                <div className="h-4 w-20 rounded bg-[#EEF6FC]" />
              </div>
            ))}
          </div>
        ) : movementsQuery.isError ? (
          <div className="p-8 text-center">
            <p className="font-manrope text-base font-extrabold text-[#B91C1C]">No se pudieron cargar los movimientos</p>
            <button
              type="button"
              onClick={() => void movementsQuery.refetch()}
              className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF]"
            >
              <RefreshCw size={14} /> Reintentar
            </button>
          </div>
        ) : movements.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-2xl border border-[#D9ECFA] bg-[#EDF8FF] text-[#246FC1]">
              <Activity size={28} />
            </span>
            <p className="mt-4 font-manrope text-base font-extrabold text-[#102F4B]">
              {hasFilters ? "No hay movimientos con estos filtros" : "Aún no hay movimientos NuvviPay"}
            </p>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-[#6C8398]">
              {hasFilters
                ? "Prueba con otro término de búsqueda o limpia los filtros para ver todos los pagos recibidos."
                : "Cuando la app móvil, los Atajos de iPhone o una plataforma conectada por API detecten un pago de Nequi, Daviplata o Bancolombia, aparecerá aquí en tiempo real."}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1B59A1]"
              >
                Limpiar filtros
              </button>
            ) : (
              <Link
                to="/app/nuvvipay/configuracion"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1B59A1]"
              >
                Configurar NuvviPay <ArrowRight size={14} />
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* Tabla escritorio */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[880px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#EEF6FC] bg-[#FBFDFF] text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#6C8398]">
                    <th className="px-5 py-3.5">Recibido</th>
                    <th className="px-4 py-3.5">Medio</th>
                    <th className="px-4 py-3.5">Remitente</th>
                    <th className="px-4 py-3.5 text-right">Monto</th>
                    <th className="px-4 py-3.5">Tipo</th>
                    <th className="px-4 py-3.5">Dispositivo</th>
                    <th className="px-4 py-3.5">Confianza</th>
                    <th className="px-4 py-3.5" />
                  </tr>
                </thead>
                <tbody>
                  {movements.map((movement) => {
                    const KindIcon = kindIcon(movement.kind);
                    const isLive = liveMovements.some((item) => item.id === movement.id);
                    return (
                      <tr
                        key={movement.id}
                        onClick={() => setSelectedMovement(movement)}
                        className={cn(
                          "cursor-pointer border-b border-[#F1F8FE] text-xs transition-colors last:border-b-0 hover:bg-[#F8FCFF]",
                          isLive && "bg-[#F4FBF8]",
                        )}
                      >
                        <td className="px-5 py-4 align-middle">
                          <p className="font-bold text-[#102F4B]">{formatNuvviPayDate(movement.received_at)}</p>
                          <p className="mt-0.5 text-[10.5px] text-[#8AA0B3]">{relativeTime(movement.received_at)}</p>
                        </td>
                        <td className="px-4 py-4 align-middle">
                          <NuvviPaySourceBadge source={movement.source} label={movement.source_label} size="md" />
                        </td>
                        <td className="max-w-[200px] px-4 py-4 align-middle">
                          <p className="truncate font-semibold text-[#102F4B]">{movement.sender_name || "Sin remitente"}</p>
                          <p className="mt-0.5 truncate text-[10.5px] font-medium text-[#8AA0B3]">{movement.rule || "Regla automática"}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right align-middle font-manrope text-[13px] font-extrabold tabular-nums text-[#102F4B]">
                          {formatNuvviPayCop(movement.amount_cop)}
                        </td>
                        <td className="px-4 py-4 align-middle">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#39566F]">
                            <KindIcon size={12} className="text-[#246FC1]" />
                            {movement.kind_label}
                          </span>
                        </td>
                        <td className="max-w-[170px] px-4 py-4 align-middle">
                          <p className="truncate text-[11.5px] font-semibold text-[#39566F]">{movement.device_name || "Manual"}</p>
                        </td>
                        <td className="px-4 py-4 align-middle">
                          <span className={cn(
                            "inline-flex rounded-full px-2.5 py-1 text-[10.5px] font-extrabold",
                            movement.confidence >= 0.75
                              ? "bg-[#EBFBF5] text-[#178C68]"
                              : "bg-[#FFF8E6] text-[#946200]",
                          )}>
                            {Math.round(movement.confidence * 100)}%
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right align-middle">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              title={
                                voice.activeId === movement.id
                                  ? "Detener audio"
                                  : "Escuchar audio en tiempo real (caché efímero 30 min)"
                              }
                              aria-label={
                                voice.activeId === movement.id
                                  ? `Detener audio de ${movement.source_label}`
                                  : `Escuchar anuncio de ${movement.source_label} por ${formatNuvviPayCop(movement.amount_cop)}`
                              }
                              onClick={(event) => {
                                event.stopPropagation();
                                if (voice.activeId === movement.id) {
                                  voice.stop();
                                } else {
                                  voice.playMovementNow(movement);
                                }
                              }}
                              className={cn(
                                "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-xl border px-2 text-[10.5px] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]",
                                voice.activeId === movement.id
                                  ? "border-[#246FC1] bg-[#246FC1] text-white shadow-[0_6px_16px_rgba(36,111,193,0.28)]"
                                  : "border-[#D9ECFA] bg-white text-[#246FC1] hover:border-[#246FC1] hover:bg-[#EDF8FF]",
                              )}
                            >
                              {voice.loadingId === movement.id ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : voice.activeId === movement.id ? (
                                <>
                                  <SoundwaveBars />
                                  <span className="hidden xl:inline">Sonando</span>
                                </>
                              ) : (
                                <Play size={12} fill="currentColor" className="translate-x-[0.5px]" />
                              )}
                            </button>
                            <ChevronRight size={16} className="text-[#8AA0B3]" />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Tarjetas móvil */}
            <div className="divide-y divide-[#EEF6FC] md:hidden">
              {movements.map((movement) => {
                const KindIcon = kindIcon(movement.kind);
                return (
                  <button
                    key={movement.id}
                    type="button"
                    onClick={() => setSelectedMovement(movement)}
                    className="flex w-full items-start gap-3 p-4 text-left transition hover:bg-[#F8FCFF]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-manrope text-sm font-extrabold text-[#102F4B]">
                            {movement.sender_name || movement.source_label}
                          </p>
                          <p className="mt-0.5 text-[10.5px] font-medium text-[#8AA0B3]">
                            {formatNuvviPayDate(movement.received_at)} · {relativeTime(movement.received_at)}
                          </p>
                        </div>
                        <p className="shrink-0 font-manrope text-sm font-extrabold tabular-nums text-[#102F4B]">
                          {formatNuvviPayCop(movement.amount_cop)}
                        </p>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <NuvviPaySourceBadge source={movement.source} label={movement.source_label} size="sm" />
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#D9ECFA] bg-white px-2 py-0.5 text-[10px] font-bold text-[#39566F]">
                            <KindIcon size={11} className="text-[#246FC1]" /> {movement.kind_label}
                          </span>
                          <span className="text-[10px] font-semibold text-[#8AA0B3]">{movement.device_name || "Manual"}</span>
                        </div>
                        <button
                          type="button"
                          aria-label={
                            voice.activeId === movement.id
                              ? `Detener audio de ${movement.source_label}`
                              : `Escuchar audio de ${movement.source_label} por ${formatNuvviPayCop(movement.amount_cop)}`
                          }
                          onClick={(event) => {
                            event.stopPropagation();
                            if (voice.activeId === movement.id) {
                              voice.stop();
                            } else {
                              voice.playMovementNow(movement);
                            }
                          }}
                          className={cn(
                            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[10.5px] font-bold transition",
                            voice.activeId === movement.id
                              ? "border-[#246FC1] bg-[#246FC1] text-white"
                              : "border-[#D9ECFA] bg-[#F8FCFF] text-[#246FC1]",
                          )}
                        >
                          {voice.loadingId === movement.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : voice.activeId === movement.id ? (
                            <>
                              <SoundwaveBars />
                              <span>Sonando</span>
                            </>
                          ) : (
                            <>
                              <Play size={11} fill="currentColor" />
                              <span>Audio</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF6FC] bg-[#FBFDFF] px-5 py-3.5">
                <p className="text-[11px] font-semibold text-[#6C8398]">
                  Página {page} de {totalPages} · {totalCount} movimientos
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || movementsQuery.isFetching}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-[11px] font-bold text-[#39566F] hover:bg-[#F8FCFF] disabled:opacity-40"
                  >
                    <ArrowLeft size={13} /> Anterior
                  </button>
                  <button
                    type="button"
                    disabled={!movementsQuery.data?.has_next || movementsQuery.isFetching}
                    onClick={() => setPage((current) => current + 1)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-[11px] font-bold text-[#39566F] hover:bg-[#F8FCFF] disabled:opacity-40"
                  >
                    Siguiente <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Modal detalle */}
      <Modal
        open={Boolean(selectedMovement)}
        onClose={() => setSelectedMovement(null)}
        title={selectedMovement ? `Pago recibido · ${selectedMovement.source_label}` : "Detalle del movimiento"}
        description={selectedMovement ? formatNuvviPayDate(selectedMovement.received_at) : undefined}
        icon={<Activity size={20} />}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSelectedMovement(null)}
              className="inline-flex min-h-10 items-center rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF]"
            >
              Cerrar
            </button>
            {selectedMovement && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (voice.activeId === selectedMovement.id) {
                      voice.stop();
                    } else {
                      voice.playMovementNow(selectedMovement);
                    }
                  }}
                  className={cn(
                    "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition",
                    voice.activeId === selectedMovement.id
                      ? "border-[#246FC1] bg-[#246FC1] text-white"
                      : "border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68] hover:bg-[#DCF6EC]",
                  )}
                >
                  {voice.loadingId === selectedMovement.id ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : voice.activeId === selectedMovement.id ? (
                    <SoundwaveBars />
                  ) : (
                    <Play size={13} fill="currentColor" />
                  )}
                  {voice.activeId === selectedMovement.id ? "Sonando… (Detener)" : "Escuchar anuncio"}
                </button>
                <button
                  type="button"
                  onClick={() => void copyRawText(selectedMovement.raw_text || selectedMovement.body || "")}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1B59A1]"
                >
                  {copiedText ? <Check size={14} /> : <Copy size={14} />}
                  {copiedText ? "Texto copiado" : "Copiar texto original"}
                </button>
              </>
            )}
          </>
        }
      >
        {selectedMovement && (
          <div className="space-y-4">
            <div className={cn(
              "rounded-2xl border p-5",
              selectedMovement.source === "nequi"
                ? "border-[#DDD1FF] bg-gradient-to-br from-[#F3EEFF] to-white"
                : selectedMovement.source === "bancolombia"
                  ? "border-[#FDE68A] bg-gradient-to-br from-[#FFFBEB] to-white"
                  : "border-[#FBCFD3] bg-gradient-to-br from-[#FDECEE] to-white",
            )}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#6C8398]">Monto detectado</p>
                  <p className="mt-1.5 font-manrope text-3xl font-extrabold tracking-tight text-[#102F4B]">
                    {formatNuvviPayCop(selectedMovement.amount_cop)}
                  </p>
                </div>
                <span className="hidden rounded-2xl border border-[#D9ECFA]/80 bg-white px-3.5 py-2.5 shadow-sm sm:inline-flex">
                  <NuvviPaySourceLogo source={selectedMovement.source} size="lg" />
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <NuvviPaySourceBadge source={selectedMovement.source} label={selectedMovement.source_label} size="md" />
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#39566F]">
                  {(() => {
                    const KindIcon = kindIcon(selectedMovement.kind);
                    return <KindIcon size={12} className="text-[#246FC1]" />;
                  })()}
                  {selectedMovement.kind_label}
                </span>
                {selectedMovement.sender_name && (
                  <span className="rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#39566F]">
                    {selectedMovement.sender_name}
                  </span>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6C8398]">Dispositivo</p>
                <p className="mt-1 font-manrope text-[13px] font-extrabold text-[#102F4B]">{selectedMovement.device_name || "Registro manual"}</p>
                <p className="mt-0.5 text-[11px] text-[#6C8398]">
                  {selectedMovement.device_id ? `ID ${selectedMovement.device_id.slice(0, 8)}…` : "Sin dispositivo"}
                </p>
              </div>
              <div className="rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6C8398]">Recibido</p>
                <p className="mt-1 font-manrope text-[13px] font-extrabold text-[#102F4B]">{formatNuvviPayDate(selectedMovement.received_at)}</p>
                <p className="mt-0.5 text-[11px] text-[#6C8398]">Registrado en NuvviPay {formatNuvviPayDate(selectedMovement.created_at)}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#EEF6FC] bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Confianza del análisis</p>
                <span className="font-manrope text-xs font-extrabold text-[#102F4B]">{Math.round(selectedMovement.confidence * 100)}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EEF6FC]">
                <div
                  className={cn("h-full rounded-full", selectedMovement.confidence >= 0.75 ? "bg-[#178C68]" : "bg-[#B97812]")}
                  style={{ width: `${Math.min(100, Math.max(0, selectedMovement.confidence * 100))}%` }}
                />
              </div>
              <div className="mt-3 grid gap-2 border-t border-[#EEF6FC] pt-3 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <span className="font-bold text-[#6C8398]">Remitente</span>
                  <span className="text-right font-semibold text-[#102F4B]">{selectedMovement.sender_name || "No identificado"}</span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="font-bold text-[#6C8398]">Reglas aplicadas</span>
                  <span className="text-right font-mono text-[11px] font-semibold text-[#39566F]">{selectedMovement.rule || "—"}</span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="font-bold text-[#6C8398]">Motivo</span>
                  <span className="max-w-[70%] text-right font-medium text-[#39566F]">{selectedMovement.reason || "—"}</span>
                </div>
              </div>
            </div>

            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#6C8398]">Texto original analizado</p>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-white/10 bg-[#0B2944] p-4 font-sans text-xs leading-relaxed text-[#E8F3FF]">
                {selectedMovement.raw_text || selectedMovement.body || "Sin texto original"}
              </pre>
            </div>
          </div>
        )}
      </Modal>

      <NuvviPayVoiceModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        voices={voice.voices}
        selectedCompanyVoice={context?.config?.voice_id}
        savingCompanyVoice={voiceConfigMutation.isPending}
        onSaveCompanyVoice={(voiceId) => voiceConfigMutation.mutate(voiceId)}
        preferences={voice.preferences}
        onUpdatePreferences={voice.updatePreferences}
        onPlayPreview={voice.playPreview}
        onStop={voice.stop}
        activeId={voice.activeId}
        loadingId={voice.loadingId}
        defaultDeviceName={context?.devices?.[0]?.name || "iPhone Caja"}
        companyAlertsEnabled={context?.config?.local_alerts_enabled ?? true}
      />
    </div>
  );
}
