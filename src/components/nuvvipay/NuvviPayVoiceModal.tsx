import { Square, Volume2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { NuvviPayVoicePanel } from "@/components/nuvvipay/NuvviPayVoicePanel";
import type { NuvviPayVoicePreferences } from "@/hooks/useNuvviPayVoice";
import type { NuvviPayVoiceOption } from "@/services/nuvvipayApi";

export function NuvviPayVoiceModal({
  open,
  onClose,
  voices,
  selectedCompanyVoice,
  savingCompanyVoice,
  onSaveCompanyVoice,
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
}) {
  const isPlaying = Boolean(activeId);

  return (
    <Modal
      open={open}
      onClose={() => {
        onStop();
        onClose();
      }}
      title="Anuncio de voz en vivo"
      description="Escucha, compara y define la voz neuronal (mujer u hombre) que NuvviPay usará para anunciar cada pago."
      icon={<Volume2 size={20} />}
      size="lg"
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
              {preferences.enabled && companyAlertsEnabled ? "Voz activa en tiempo real" : "Voz silenciada"}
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
      <NuvviPayVoicePanel
        voices={voices}
        selectedCompanyVoice={selectedCompanyVoice}
        savingCompanyVoice={savingCompanyVoice}
        onSaveCompanyVoice={onSaveCompanyVoice}
        preferences={preferences}
        onUpdatePreferences={onUpdatePreferences}
        onPlayPreview={onPlayPreview}
        onStop={onStop}
        activeId={activeId}
        loadingId={loadingId}
        defaultDeviceName={defaultDeviceName}
        companyAlertsEnabled={companyAlertsEnabled}
        compact
      />
    </Modal>
  );
}
