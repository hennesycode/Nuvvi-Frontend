import { useState } from "react";
import { Check, Loader2, Play, Square, Volume2, VolumeX } from "lucide-react";
import { NuvviPaySourceBadge } from "@/components/nuvvipay/NuvviPayShared";
import { cn } from "@/lib/utils";
import type { NuvviPayVoicePreferences } from "@/hooks/useNuvviPayVoice";
import type { NuvviPayVoiceOption } from "@/services/nuvvipayApi";

const SAMPLE_AMOUNTS = [
  { amount: 80, label: "$ 80" },
  { amount: 10000, label: "$ 10.000" },
  { amount: 20000, label: "$ 20.000" },
  { amount: 45000, label: "$ 45.000" },
];

export function SoundwaveBars({
  className,
  barClassName = "bg-current",
}: {
  className?: string;
  barClassName?: string;
}) {
  return (
    <span className={cn("inline-flex h-3.5 items-end gap-[2px]", className)} aria-hidden="true">
      <span className={cn("nuvvi-eq-bar h-full w-[2.5px] rounded-full", barClassName)} />
      <span className={cn("nuvvi-eq-bar h-full w-[2.5px] rounded-full", barClassName)} />
      <span className={cn("nuvvi-eq-bar h-full w-[2.5px] rounded-full", barClassName)} />
    </span>
  );
}

export function NuvviPayVoicePanel({
  voices,
  selectedCompanyVoice,
  savingCompanyVoice = false,
  onSaveCompanyVoice,
  preferences,
  onUpdatePreferences,
  onPlayPreview,
  onStop,
  activeId,
  loadingId,
  defaultDeviceName = "iPhone Alejo",
  companyAlertsEnabled = true,
  compact = false,
}: {
  voices: NuvviPayVoiceOption[];
  selectedCompanyVoice?: string;
  savingCompanyVoice?: boolean;
  onSaveCompanyVoice?: (voiceId: string) => void;
  preferences: NuvviPayVoicePreferences;
  onUpdatePreferences: (patch: Partial<NuvviPayVoicePreferences>) => void;
  onPlayPreview: (params: { amount_cop: number; source: string; device_name: string; voice?: string; id?: string }) => void;
  onStop: () => void;
  activeId: string | null;
  loadingId: string | null;
  defaultDeviceName?: string;
  companyAlertsEnabled?: boolean;
  compact?: boolean;
}) {
  const [source, setSource] = useState<"nequi" | "daviplata" | "bancolombia">("daviplata");
  const [deviceName, setDeviceName] = useState(defaultDeviceName);
  const [customAmount, setCustomAmount] = useState("45000");

  const activeVoiceId = selectedCompanyVoice || preferences.voice;
  const parsedCustom = Math.max(1, parseInt(customAmount.replace(/\D/g, "") || "0", 10) || 10000);
  const femaleVoices = voices.filter((v) => v.gender === "female");
  const maleVoices = voices.filter((v) => v.gender === "male");

  const selectVoice = (voiceId: string) => {
    onUpdatePreferences({ voice: voiceId });
    if (onSaveCompanyVoice && voiceId !== selectedCompanyVoice) {
      onSaveCompanyVoice(voiceId);
    }
  };

  const renderVoiceCard = (voice: NuvviPayVoiceOption) => {
    const isSelected = activeVoiceId === voice.id;
    const previewKey = `voice-${voice.id}`;
    const isBusy = loadingId === previewKey;
    const isPlaying = activeId === previewKey && !isBusy;
    const displayName = voice.name || voice.label.split("·")[0].trim();

    return (
      <div
        key={voice.id}
        className={cn(
          "flex flex-col justify-between gap-2.5 rounded-2xl border p-3 transition",
          isSelected
            ? "border-[#246FC1] bg-[#F1F8FF] shadow-[0_6px_18px_rgba(36,111,193,0.12)]"
            : "border-[#D9ECFA] bg-white hover:border-[#99C8F3] hover:bg-[#FBFDFF]",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => selectVoice(voice.id)}
            disabled={savingCompanyVoice}
            className="min-w-0 flex-1 text-left focus-visible:outline-none"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-manrope text-[13px] font-extrabold text-[#102F4B]">{displayName}</span>
              <span className="rounded-full border border-[#D9ECFA] bg-white px-2 py-0.5 text-[9.5px] font-bold text-[#526E85]">
                {voice.country || voice.locale}
              </span>
              {isSelected && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#246FC1] px-2 py-0.5 text-[9.5px] font-bold text-white">
                  <Check size={10} /> Activa
                </span>
              )}
            </div>
            {voice.description && (
              <p className="mt-1 text-[10.5px] leading-snug text-[#6C8398]">{voice.description}</p>
            )}
          </button>

          <button
            type="button"
            aria-label={isPlaying ? `Detener prueba de ${displayName}` : `Probar voz ${displayName}`}
            onClick={() => {
              if (isPlaying) {
                onStop();
                return;
              }
              onPlayPreview({
                amount_cop: parsedCustom,
                source,
                device_name: deviceName,
                voice: voice.id,
                id: previewKey,
              });
            }}
            className={cn(
              "grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]",
              isPlaying
                ? "border-[#246FC1] bg-[#246FC1] text-white shadow-sm"
                : "border-[#D9ECFA] bg-white text-[#246FC1] hover:border-[#246FC1] hover:bg-[#EDF8FF]",
            )}
          >
            {isBusy ? (
              <Loader2 size={14} className="animate-spin" />
            ) : isPlaying ? (
              <SoundwaveBars />
            ) : (
              <Play size={13} fill="currentColor" className="translate-x-[0.5px]" />
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#E6F1FA] pt-2">
          <span className="truncate font-mono text-[9.5px] text-[#8AA0B3]">{voice.locale}</span>
          <button
            type="button"
            disabled={isSelected || savingCompanyVoice}
            onClick={() => selectVoice(voice.id)}
            className={cn(
              "rounded-lg px-2 py-1 text-[10px] font-bold transition",
              isSelected
                ? "bg-[#E6F2FF] text-[#246FC1]"
                : "bg-white text-[#39566F] ring-1 ring-[#D9ECFA] hover:bg-[#246FC1] hover:text-white hover:ring-[#246FC1]",
            )}
          >
            {isSelected ? "Voz definida" : "Elegir voz"}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {!companyAlertsEnabled && (
        <div className="rounded-2xl border border-[#F5DFB0] bg-[#FFF8EA] p-3 text-xs leading-relaxed text-[#7D5508]">
          Las alertas y voz en vivo están desactivadas en la configuración de la empresa. Activa el interruptor{" "}
          <strong>Avisos y voz en vivo</strong> para que los pagos suenen automáticamente.
        </div>
      )}

      {/* Controles locales y caché */}
      <div className="grid gap-3 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onUpdatePreferences({ enabled: !preferences.enabled })}
          className={cn(
            "flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition",
            preferences.enabled
              ? "border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68]"
              : "border-[#D9ECFA] bg-[#F8FCFF] text-[#526E85]",
          )}
        >
          <div>
            <p className="font-manrope text-xs font-extrabold">
              {preferences.enabled ? "Auto-reproducción activa" : "Navegador silenciado"}
            </p>
            <p className="mt-0.5 text-[10.5px] opacity-80">Control local de esta pantalla</p>
          </div>
          {preferences.enabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>

        <button
          type="button"
          onClick={() => onUpdatePreferences({ chimeEnabled: !preferences.chimeEnabled })}
          className={cn(
            "flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition",
            preferences.chimeEnabled
              ? "border-[#D9ECFA] bg-[#EDF8FF] text-[#246FC1]"
              : "border-[#D9ECFA] bg-[#F8FCFF] text-[#526E85]",
          )}
        >
          <div>
            <p className="font-manrope text-xs font-extrabold">
              {preferences.chimeEnabled ? "Timbre de caja activo" : "Sin timbre previo"}
            </p>
            <p className="mt-0.5 text-[10.5px] opacity-80">Tono suave antes de la voz</p>
          </div>
          <span className={cn("h-3 w-3 rounded-full", preferences.chimeEnabled ? "bg-[#246FC1]" : "bg-[#C7D7E6]")} />
        </button>

        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#526E85]">
            <label htmlFor={compact ? "nuvvipay-vol-modal" : "nuvvipay-vol-panel"}>Volumen local</label>
            <span className="tabular-nums text-[#102F4B]">{Math.round(preferences.volume * 100)}%</span>
          </div>
          <input
            id={compact ? "nuvvipay-vol-modal" : "nuvvipay-vol-panel"}
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(preferences.volume * 100)}
            onChange={(event) => onUpdatePreferences({ volume: Number(event.target.value) / 100 })}
            className="mt-2 w-full accent-[#246FC1]"
          />
        </div>
      </div>

      {/* Probador de montos en tiempo real */}
      <div className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6C8398]">
            Probar anuncio en tiempo real
          </p>
          <span className="rounded-full border border-[#D9ECFA] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#246FC1]">
            Caché efímero · 30 min en memoria
          </span>
        </div>

        <div className="grid gap-2.5 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div>
            <label
              htmlFor={compact ? "nuvvipay-dev-modal" : "nuvvipay-dev-panel"}
              className="text-[10.5px] font-bold text-[#526E85]"
            >
              Dispositivo de prueba
            </label>
            <input
              id={compact ? "nuvvipay-dev-modal" : "nuvvipay-dev-panel"}
              type="text"
              maxLength={48}
              value={deviceName}
              onChange={(event) => setDeviceName(event.target.value)}
              placeholder="iPhone Caja"
              className="mt-1 h-9 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-semibold text-[#102F4B] outline-none focus:border-[#4F9FF0]"
            />
          </div>

          <div>
            <p className="text-[10.5px] font-bold text-[#526E85]">Medio</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {(["nequi", "daviplata", "bancolombia"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setSource(item)}
                  className={cn(
                    "rounded-full p-0.5 transition",
                    source === item ? "ring-2 ring-[#246FC1] ring-offset-1" : "opacity-65 hover:opacity-100",
                  )}
                >
                  <NuvviPaySourceBadge source={item} size="sm" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor={compact ? "nuvvipay-amt-modal" : "nuvvipay-amt-panel"}
              className="text-[10.5px] font-bold text-[#526E85]"
            >
              Monto personalizado
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id={compact ? "nuvvipay-amt-modal" : "nuvvipay-amt-panel"}
                type="text"
                inputMode="numeric"
                value={customAmount}
                onChange={(event) => setCustomAmount(event.target.value.replace(/[^\d.,]/g, ""))}
                placeholder="Ej: 120500"
                className="h-9 min-w-0 flex-1 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-semibold tabular-nums text-[#102F4B] outline-none focus:border-[#4F9FF0]"
              />
              <button
                type="button"
                onClick={() =>
                  onPlayPreview({
                    amount_cop: parsedCustom,
                    source,
                    device_name: deviceName,
                    voice: activeVoiceId,
                    id: `preview-custom-${parsedCustom}`,
                  })
                }
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#246FC1] px-3 text-xs font-bold text-white hover:bg-[#1B59A1]"
              >
                {loadingId === `preview-custom-${parsedCustom}` ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : activeId === `preview-custom-${parsedCustom}` ? (
                  <SoundwaveBars />
                ) : (
                  <Play size={12} fill="currentColor" />
                )}
                Probar
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {SAMPLE_AMOUNTS.map((sample) => {
            const previewId = `preview-${sample.amount}`;
            const busy = loadingId === previewId;
            const playing = activeId === previewId && !busy;
            return (
              <button
                key={sample.amount}
                type="button"
                onClick={() => {
                  if (playing) {
                    onStop();
                    return;
                  }
                  onPlayPreview({
                    amount_cop: sample.amount,
                    source,
                    device_name: deviceName,
                    voice: activeVoiceId,
                    id: previewId,
                  });
                }}
                className={cn(
                  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition",
                  playing
                    ? "border-[#246FC1] bg-[#246FC1] text-white"
                    : "border-[#D9ECFA] bg-white text-[#102F4B] hover:border-[#4F9FF0] hover:bg-[#EDF8FF]",
                )}
              >
                {busy ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : playing ? (
                  <SoundwaveBars />
                ) : (
                  <Play size={12} fill="currentColor" />
                )}
                {sample.label}
              </button>
            );
          })}
          {activeId && (
            <button
              type="button"
              onClick={onStop}
              className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#F8B4B4] bg-[#FEF2F2] px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FDE8E8]"
            >
              <Square size={12} fill="currentColor" /> Detener
            </button>
          )}
        </div>

        <p className="text-[10.5px] leading-relaxed text-[#6C8398]">
          Ejemplo hablado: <em>«Recibiste desde el dispositivo {deviceName.trim() || "iPhone Caja"}, diez mil pesos, por{" "}
          {source === "nequi" ? "Nequi" : source === "bancolombia" ? "Bancolombia" : "Daviplata"}.»</em> No se almacenan
          archivos en disco: si se repite dentro de 30 minutos se reutiliza desde memoria y luego se elimina solo.
        </p>
      </div>

      {/* Catálogo Mujeres / Hombres */}
      <div className="space-y-4">
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="font-manrope text-xs font-extrabold uppercase tracking-wider text-[#102F4B]">
              Voces de mujeres ({femaleVoices.length})
            </p>
            <span className="text-[10.5px] font-semibold text-[#6C8398]">Toca ▶ para escuchar con el monto de prueba</span>
          </div>
          <div className={cn("grid gap-2.5", compact ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3")}>
            {femaleVoices.map(renderVoiceCard)}
          </div>
        </div>

        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="font-manrope text-xs font-extrabold uppercase tracking-wider text-[#102F4B]">
              Voces de hombres ({maleVoices.length})
            </p>
            <span className="text-[10.5px] font-semibold text-[#6C8398]">Neuronal en tiempo real · 100% realista</span>
          </div>
          <div className={cn("grid gap-2.5", compact ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3")}>
            {maleVoices.map(renderVoiceCard)}
          </div>
        </div>
      </div>
    </div>
  );
}
