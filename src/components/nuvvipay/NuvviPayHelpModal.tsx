import { useEffect, useState } from "react";
import { BookOpen, HelpCircle, Smartphone } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";
import { ApiDocumentationContent } from "./NuvviPayApiTab";
import { IosShortcutGuideSections } from "./NuvviPayIosTab";

export function NuvviPayHelpModal({
  open,
  onClose,
  onGoToTab,
}: {
  open: boolean;
  onClose: () => void;
  onGoToTab?: (tab: "iphone" | "api") => void;
}) {
  const [tab, setTab] = useState<"iphone" | "api">("iphone");

  useEffect(() => {
    if (open) setTab("iphone");
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ayuda para conectar y configurar NuvviPay"
      description="Guía completa: iPhone por Atajos, qué datos se leen, cómo se detectan los pagos y cómo conectar plataformas por API."
      icon={<HelpCircle size={20} />}
      size="lg"
      busy={false}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF]"
          >
            Cerrar
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {onGoToTab && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onGoToTab("iphone");
                    onClose();
                  }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F1F8FF]"
                >
                  <Smartphone size={14} className="text-[#246FC1]" /> Ir a iPhone · Atajos
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onGoToTab("api");
                    onClose();
                  }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#246FC1] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1B59A1]"
                >
                  <BookOpen size={14} /> Ir a API y Webhooks
                </button>
              </>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 text-[11.5px] leading-relaxed text-[#39566F]">
          <p className="font-manrope text-xs font-extrabold text-[#102F4B]">¿Cómo detecta NuvviPay un pago?</p>
          <p className="mt-1">
            NuvviPay recibe el texto de una notificación, SMS o evento de una plataforma conectada. El analizador busca
            palabras de dinero recibido (<strong>recibiste, te enviaron, transferencia recibida, abono, se acreditó,
            consignaron, te llegó…</strong>), extrae el <strong>monto en pesos</strong> y detecta la plataforma
            (<strong>Nequi, Daviplata o Bancolombia</strong>) y el <strong>remitente</strong> cuando aparece en el texto.
            Descarta automáticamente egresos, códigos de verificación, promociones y avisos de saldo sin ingreso, y
            responde <code className="font-mono font-bold">ignored</code> con el motivo.
          </p>
        </div>

        <div role="tablist" aria-label="Temas de ayuda" className="inline-flex flex-wrap gap-1 rounded-2xl border border-[#D9ECFA] bg-[#F4F9FD] p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "iphone"}
            onClick={() => setTab("iphone")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition",
              tab === "iphone" ? "bg-white text-[#246FC1] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]",
            )}
          >
            <Smartphone size={14} /> iPhone · Atajos
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "api"}
            onClick={() => setTab("api")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition",
              tab === "api" ? "bg-white text-[#246FC1] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]",
            )}
          >
            <BookOpen size={14} /> API y Webhooks
          </button>
        </div>

        {tab === "iphone" ? (
          <IosShortcutGuideSections />
        ) : (
          <ApiDocumentationContent />
        )}
      </div>
    </Modal>
  );
}
