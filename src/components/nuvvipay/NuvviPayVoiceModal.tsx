import { useState } from "react";
import { Loader2, Play, Square, Volume2, VolumeX } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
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

export function NuvviPayVoiceModal({
  open,
  onClose,
  voices,
  preferences,
  onUpdatePreferences,
  onPlayPreview,
  onStop,
  activeId,
  loadingId,
  defaultDeviceName = "iPhone Alejo",
  companyAlertsEnabled = true,
}: {
  open: boolean;
  onClose: () => void;
  voices: NuvviPayVoiceOption[];
  preferences: NuvviPayVoicePreferences;
  onUpdatePreferences: (patch: Partial<NuvviPayVoicePreferences>) => void;
  onPlayPreview: (params: { amount_cop: number; source: string; device_name: string; voice?: string }) => void;
  onStop: () => void;
  activeId: string | null;
  loadingId: string | null;
  defaultDeviceName?: string;
  companyAlertsEnabled?: boolean;
}) {
  const [source, setSource] = useState<"nequi" | "daviplata" | "bancolombia">("daviplata");
  const [deviceName, setDeviceName] = useState(defaultDeviceName);
  const [customAmount, setCustomAmount] = useState("45000");

  const parsedCustom = Math.max(1, parseInt(customAmount.replace(/\D/g, "") || "0", 10) || 10000);
  const isPlaying = Boolean(activeId);

  return (
    <Modal
      open={open}
      onClose={() => {
        onStop();
        onClose();
      }}
      title="Anuncio de voz en vivo"
      description="Configura y prueba la voz neuronal colombiana que anuncia cada pago recibido."
      icon={<Volume2 size={20} />}
      size="md"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {isPlaying ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#F8B4B4] bg-[#FEF2F2] px-3.5 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FDE8E8]"
            >
              <Square size={13} fill="currentColor" /> Detener audio
            </button>
          ) : (
            <span className="text-[11px] font-semibold text-[#6C8398]">
              {preferences.enabled && companyAlertsEnabled ? "Voz activa en esta pantalla" : "Voz silenciada"}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1B59A1]"
          >
            Listo
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {!companyAlertsEnabled && (
          <div className="rounded-2xl border border-[#F5DFB0] bg-[#FFF8EA] p-3 text-xs leading-relaxed text-[#7D5508]">
            Las alertas locales están desactivadas en la configuración general de la empresa. Actívalas en la pestaña
            General para que los pagos suenen automáticamente.
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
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
                {preferences.enabled ? "Reproducción automática activa" : "Reproducción silenciada"}
              </p>
              <p className="mt-0.5 text-[10.5px] opacity-80">Solo para este navegador</p>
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
              <p className="mt-0.5 text-[10.5px] opacity-80">Sonido suave antes de hablar</p>
            </div>
            <span className={cn("h-3 w-3 rounded-full", preferences.chimeEnabled ? "bg-[#246FC1]" : "bg-[#C7D7E6]")} />
          </button>
        </div>

        <div className="space-y-2 rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <label htmlFor="nuvvipay-voice-select" className="text-[11px] font-extrabold uppercase tracking-wider text-[#6C8398]">
            Voz neuronal del sistema
          </label>
          <select
            id="nuvvipay-voice-select"
            value={preferences.voice}
            onChange={(event) => onUpdatePreferences({ voice: event.target.value })}
            className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 text-xs font-bold text-[#102F4B] outline-none focus:border-[#4F9FF0]"
          >
            {voices.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {voice.label}
              </option>
            ))}
          </select>

          <div className="pt-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#526E85]">
              <label htmlFor="nuvvipay-voice-volume">Volumen</label>
              <span className="tabular-nums text-[#102F4B]">{Math.round(preferences.volume * 100)}%</span>
            </div>
            <input
              id="nuvvipay-voice-volume"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(preferences.volume * 100)}
              onChange={(event) => onUpdatePreferences({ volume: Number(event.target.value) / 100 })}
              className="mt-1.5 w-full accent-[#246FC1]"
            />
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6C8398]">Probar anuncio real</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="nuvvipay-voice-device" className="text-[10.5px] font-bold text-[#526E85]">
                Dispositivo de prueba
              </label>
              <input
                id="nuvvipay-voice-device"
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
                      source === item ? "ring-2 ring-[#246FC1] ring-offset-1" : "opacity-70 hover:opacity-100",
                    )}
                  >
                    <NuvviPaySourceBadge source={item} size="sm" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SAMPLE_AMOUNTS.map((sample) => {
              const previewId = `preview-${sample.amount}`;
              const busy = loadingId === previewId;
              const playing = activeId === previewId && !busy;
              return (
                <button
                  key={sample.amount}
                  type="button"
                  onClick={() =>
                    onPlayPreview({
                      amount_cop: sample.amount,
                      source,
                      device_name: deviceName,
                      voice: preferences.voice,
                    })
                  }
                  className={cn(
                    "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition",
                    playing
                      ? "border-[#246FC1] bg-[#246FC1] text-white"
                      : "border-[#D9ECFA] bg-white text-[#102F4B] hover:border-[#4F9FF0] hover:bg-[#EDF8FF]",
                  )}
                >
                  {busy ? <Loader2 size={13} className="animate-spin" /> : <Play size={12} fill="currentColor" />}
                  {sample.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Monto personalizado de prueba"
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
                  voice: preferences.voice,
                })
              }
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#246FC1] px-3.5 text-xs font-bold text-white hover:bg-[#1B59A1]"
            >
              {loadingId === `preview-${parsedCustom}` ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Play size={12} fill="currentColor" />
              )}
              Escuchar
            </button>
          </div>
          <p className="text-[10.5px] leading-relaxed text-[#6C8398]">
            Ejemplo: <em>«Recibiste desde el dispositivo {deviceName.trim() || "iPhone Caja"}, diez mil pesos, por{" "}
            {source === "nequi" ? "Nequi" : source === "bancolombia" ? "Bancolombia" : "Daviplata"}.»</em>{" "}
            El audio se genera al instante en memoria y se elimina automáticamente tras 30 minutos (no se guardan archivos).
          </p>
        </div>
      </div>
    </Modal>
  );
}
