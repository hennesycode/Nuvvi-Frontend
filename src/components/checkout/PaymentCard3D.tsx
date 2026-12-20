import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { Nfc } from "lucide-react";
import {
  CARD_BRANDS,
  maskedCardDisplay,
  type CardBrand,
  type CardBrandMeta,
} from "@/utils/cardPayment";

interface PaymentCard3DProps {
  number: string;
  holder: string;
  expiry: string;
  cvc: string;
  brand: CardBrand;
  flipped: boolean;
  acceptedBrands: CardBrandMeta[];
  onFlip?: () => void;
}

const PLACEHOLDER_HOLDER = "Nombre del titular";

export function PaymentCard3D({
  number,
  holder,
  expiry,
  cvc,
  brand,
  flipped,
  acceptedBrands,
  onFlip,
}: PaymentCard3DProps) {
  const reducedMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const springX = useSpring(tiltX, { stiffness: 180, damping: 22, mass: 0.7 });
  const springY = useSpring(tiltY, { stiffness: 180, damping: 22, mass: 0.7 });

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (reducedMotion || event.pointerType === "touch") return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
    const py = Math.min(Math.max((event.clientY - rect.top) / rect.height, 0), 1);
    tiltX.set((0.5 - py) * 10);
    tiltY.set((px - 0.5) * 14);
    const glare = cardRef.current?.querySelector<HTMLElement>("[data-card-glare]");
    glare?.style.setProperty("--glare-x", `${px * 100}%`);
    glare?.style.setProperty("--glare-y", `${py * 100}%`);
  };

  const handlePointerLeave = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  const brandMeta = brand ? CARD_BRANDS[brand] : null;
  const displayNumber = maskedCardDisplay(number, brand);
  const numberChars = displayNumber.split("");
  const cvcTotal = brand === "amex" ? 4 : 3;
  const cvcFilled = Math.min(cvc.replace(/\D/g, "").length, cvcTotal);
  const holderValue = holder.trim();
  const holderDisplay = (holderValue || PLACEHOLDER_HOLDER).toUpperCase();
  const expiryDisplay = expiry || "MM/AA";
  const acceptedFallback = acceptedBrands.length > 0 ? acceptedBrands : Object.values(CARD_BRANDS);

  return (
    <div
      ref={cardRef}
      className="relative mx-auto w-full max-w-[360px] select-none [perspective:1500px]"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <motion.div
        className="relative w-full"
        style={{ rotateX: springX, rotateY: springY, transformStyle: "preserve-3d" }}
      >
        <motion.div
          className="relative aspect-[1.586/1] w-full [transform-style:preserve-3d]"
          initial={false}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 190, damping: 22, mass: 0.9 }
          }
        >
          {/* FRENTE */}
          <div
            aria-hidden="true"
            onClick={onFlip}
            className="absolute inset-0 cursor-pointer overflow-hidden rounded-[20px] border border-white/15 bg-[linear-gradient(135deg,#081F36_0%,#102F4B_45%,#1B59A1_100%)] text-white shadow-[0_24px_55px_-20px_rgba(8,31,54,0.7)] [backface-visibility:hidden] sm:rounded-[22px]"
          >
            <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-[#4F9FF0]/35 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-[#69AAF0]/20 blur-3xl" />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(255,255,255,0.16),transparent_45%)]" />
            <div
              data-card-glare
              className="pointer-events-none absolute inset-0 opacity-70 mix-blend-screen"
              style={{
                background:
                  "radial-gradient(circle at var(--glare-x, 25%) var(--glare-y, 20%), rgba(255,255,255,0.30), transparent 48%)",
              }}
            />
            <div className="nuvvi-card-sheen" />

            <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-lg bg-white/95 p-0.5 shadow-sm">
                    <img
                      src="/logo-favicon-nuvvi.png"
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  </span>
                  <div className="leading-none">
                    <p className="font-manrope text-[13px] font-extrabold tracking-[0.18em] text-white">
                      NUVVI
                    </p>
                    <p className="mt-1 text-[8px] font-semibold uppercase tracking-[0.2em] text-white/55">
                      Débito o crédito
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {brandMeta ? (
                    <motion.img
                      key={brandMeta.key}
                      initial={{ opacity: 0, scale: 0.85, y: -2 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.22 }}
                      src={brandMeta.logo}
                      alt=""
                      className="h-8 w-auto rounded-md shadow-[0_4px_14px_rgba(0,0,0,0.25)]"
                    />
                  ) : (
                    acceptedFallback.map((item) => (
                      <img
                        key={item.key}
                        src={item.logo}
                        alt=""
                        className="h-7 w-auto rounded-md opacity-95 shadow-sm"
                      />
                    ))
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="relative h-8 w-11 overflow-hidden rounded-[7px] bg-[linear-gradient(135deg,#F8DC8A_0%,#D9A93A_48%,#A9771F_100%)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.4)]">
                  <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-black/15" />
                  <div className="absolute inset-y-0 left-1/3 w-px bg-black/15" />
                  <div className="absolute inset-y-0 right-1/3 w-px bg-black/15" />
                  <div className="absolute left-1/2 top-1/2 h-3.5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-[4px] border border-black/15 bg-white/10" />
                </div>
                <div className="nuvvi-card-chip-glow flex items-center gap-1 text-white/70">
                  <Nfc size={20} strokeWidth={1.8} />
                </div>
              </div>

              <div className="min-w-0">
                <p className="whitespace-nowrap font-mono text-[17px] font-semibold leading-none tracking-[0.1em] text-white/95 drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] sm:text-[19px]">
                  {numberChars.map((char, idx) => (
                    <span key={idx} className={char === "•" ? "text-white/35" : "text-white"}>
                      {char}
                    </span>
                  ))}
                </p>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-white/50">
                      Titular
                    </p>
                    <p
                      className={`mt-0.5 truncate font-manrope text-[11px] font-bold uppercase tracking-wide sm:text-xs ${
                        holderValue ? "text-white" : "text-white/40"
                      }`}
                    >
                      {holderDisplay}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-white/50">
                      Vence
                    </p>
                    <p
                      className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums sm:text-xs ${
                        expiry ? "text-white" : "text-white/40"
                      }`}
                    >
                      {expiryDisplay}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* REVERSO */}
          <div
            aria-hidden="true"
            onClick={onFlip}
            className="absolute inset-0 cursor-pointer overflow-hidden rounded-[20px] border border-white/15 bg-[linear-gradient(135deg,#0A2540_0%,#102F4B_55%,#173F6B_100%)] text-white shadow-[0_24px_55px_-20px_rgba(8,31,54,0.7)] [backface-visibility:hidden] [transform:rotateY(180deg)] sm:rounded-[22px]"
          >
            <div className="nuvvi-card-sheen" />
            <div className="relative z-10 flex h-full flex-col">
              <div className="flex items-center justify-between px-4 pt-3.5 sm:px-5 sm:pt-4">
                <p className="font-manrope text-[11px] font-extrabold tracking-[0.18em] text-white/85">
                  NUVVI
                </p>
                <p className="text-[8px] font-semibold uppercase tracking-[0.18em] text-white/45">
                  Pago seguro
                </p>
              </div>
              <div className="mt-2.5 h-8 w-full bg-[#051625] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.5)] sm:h-9" />
              <div className="flex flex-1 flex-col justify-between px-4 pb-3.5 pt-3 sm:px-5 sm:pb-5">
                <div>
                  <div className="flex items-stretch gap-2.5">
                    <div className="flex h-8 flex-1 items-center overflow-hidden rounded-[5px] bg-white/95 px-2">
                      <div className="h-2.5 w-full bg-[repeating-linear-gradient(90deg,#BFDDFB_0_7px,transparent_7px_12px)] opacity-90" />
                    </div>
                    <div className="flex h-8 min-w-[62px] items-center justify-center gap-0.5 rounded-[5px] bg-white px-2 font-mono text-sm font-bold tracking-[0.14em] text-[#102F4B]">
                      {Array.from({ length: cvcTotal }).map((_, idx) => (
                        <span
                          key={idx}
                          className={idx < cvcFilled ? "text-[#102F4B]" : "text-[#102F4B]/25"}
                        >
                          •
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[8px] font-semibold uppercase tracking-[0.16em] text-white/45">
                    <span>Firma autorizada</span>
                    <span>CVV</span>
                  </div>
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 shrink-0 rounded-full bg-[conic-gradient(from_120deg,#7FD8FF,#A78BFA,#F9A8D4,#FDE68A,#7FD8FF)] opacity-80 shadow-[0_0_14px_rgba(127,216,255,0.45)]" />
                    <p className="max-w-[185px] text-[8px] leading-snug text-white/55">
                      Tokenización directa con Wompi. Nuvvi nunca ve ni almacena tu tarjeta ni tu CVV.
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center rounded-full border border-white/15 bg-white/10 px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-white/75 backdrop-blur-sm">
                    PCI-DSS
                  </span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
