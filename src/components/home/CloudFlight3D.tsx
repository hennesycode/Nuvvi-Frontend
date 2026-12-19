import { motion, AnimatePresence } from "framer-motion";

interface CloudCluster {
  id: number;
  x: string;
  y: string;
  width: number;
  delay: number;
  duration: number;
  startScale: number;
  endScale: number;
  blur: number;
  opacity: number;
  driftX: number;
  driftY: number;
}

const FLIGHT_CLOUDS: CloudCluster[] = [
  { id: 1, x: "14%", y: "22%", width: 320, delay: 0.0, duration: 1.05, startScale: 0.18, endScale: 2.9, blur: 1, opacity: 0.92, driftX: -220, driftY: -120 },
  { id: 2, x: "72%", y: "18%", width: 360, delay: 0.06, duration: 1.0, startScale: 0.15, endScale: 3.1, blur: 2, opacity: 0.9, driftX: 240, driftY: -110 },
  { id: 3, x: "45%", y: "48%", width: 420, delay: 0.12, duration: 0.95, startScale: 0.12, endScale: 3.4, blur: 0, opacity: 0.96, driftX: 20, driftY: 30 },
  { id: 4, x: "20%", y: "68%", width: 340, delay: 0.16, duration: 0.98, startScale: 0.2, endScale: 2.8, blur: 2, opacity: 0.88, driftX: -210, driftY: 140 },
  { id: 5, x: "76%", y: "66%", width: 350, delay: 0.2, duration: 0.92, startScale: 0.18, endScale: 3.0, blur: 1, opacity: 0.9, driftX: 230, driftY: 130 },
  { id: 6, x: "52%", y: "24%", width: 280, delay: 0.24, duration: 0.88, startScale: 0.14, endScale: 2.7, blur: 3, opacity: 0.82, driftX: 30, driftY: -140 },
  { id: 7, x: "32%", y: "42%", width: 300, delay: 0.28, duration: 0.85, startScale: 0.16, endScale: 2.9, blur: 2, opacity: 0.85, driftX: -160, driftY: 10 },
  { id: 8, x: "66%", y: "44%", width: 310, delay: 0.32, duration: 0.84, startScale: 0.16, endScale: 2.95, blur: 2, opacity: 0.85, driftX: 180, driftY: 15 },
];

const SPEED_STREAKS = [
  { id: 1, top: "18%", left: "22%", angle: -18, delay: 0.05 },
  { id: 2, top: "28%", left: "74%", angle: 16, delay: 0.1 },
  { id: 3, top: "48%", left: "14%", angle: -6, delay: 0.14 },
  { id: 4, top: "52%", left: "82%", angle: 7, delay: 0.18 },
  { id: 5, top: "74%", left: "24%", angle: 18, delay: 0.22 },
  { id: 6, top: "76%", left: "72%", angle: -16, delay: 0.26 },
];

function VolumetricCloudSvg({ idSuffix }: { idSuffix: string | number }) {
  return (
    <svg viewBox="0 0 420 210" fill="none" className="h-auto w-full drop-shadow-[0_24px_38px_rgba(36,111,193,0.18)]">
      <defs>
        <linearGradient id={`cloud-top-${idSuffix}`} x1="210" y1="20" x2="210" y2="185" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="68%" stopColor="#F2F8FF" />
          <stop offset="100%" stopColor="#D7ECFF" />
        </linearGradient>
        <linearGradient id={`cloud-shadow-${idSuffix}`} x1="210" y1="120" x2="210" y2="195" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DCEEFF" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#9FD0FF" stopOpacity="0.65" />
        </linearGradient>
      </defs>
      {/* Base shadow volume */}
      <path
        d="M78 176C48 176 26 156 26 130C26 107 43 88 66 84C74 52 104 28 140 28C164 28 186 38 200 54C214 34 238 22 266 22C310 22 346 54 352 96C378 100 396 120 396 144C396 164 378 176 352 176H78Z"
        fill={`url(#cloud-shadow-${idSuffix})`}
        transform="translate(0, 10)"
      />
      {/* Main 3D puffed cloud */}
      <path
        d="M78 170C48 170 26 150 26 124C26 101 43 82 66 78C74 46 104 22 140 22C164 22 186 32 200 48C214 28 238 16 266 16C310 16 346 48 352 90C378 94 396 114 396 138C396 158 378 170 352 170H78Z"
        fill={`url(#cloud-top-${idSuffix})`}
      />
      {/* Specular highlights for 3D depth */}
      <ellipse cx="145" cy="64" rx="46" ry="26" fill="#FFFFFF" fillOpacity="0.72" />
      <ellipse cx="264" cy="54" rx="54" ry="30" fill="#FFFFFF" fillOpacity="0.78" />
      <ellipse cx="332" cy="116" rx="34" ry="18" fill="#FFFFFF" fillOpacity="0.55" />
    </svg>
  );
}

export function AmbientCloudSky3D() {
  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden bg-gradient-to-b from-[#DCEEFF] via-[#F2F8FF] to-white"
      style={{ perspective: "1200px" }}
      aria-hidden="true"
    >
      {/* Atmospheric sun glow */}
      <div className="absolute -top-36 left-1/2 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-[#B5DCFF]/45 blur-3xl" />

      {/* Far depth 3D drifting clouds */}
      <motion.div
        animate={{ x: ["-3%", "4%", "-3%"], y: [0, -10, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
        className="absolute left-[4%] top-[8%] w-[340px] opacity-65 sm:w-[430px]"
        style={{ transform: "translateZ(-120px)" }}
      >
        <VolumetricCloudSvg idSuffix="amb-1" />
      </motion.div>

      <motion.div
        animate={{ x: ["4%", "-4%", "4%"], y: [0, 12, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
        className="absolute right-[2%] top-[14%] w-[360px] opacity-60 sm:w-[460px]"
        style={{ transform: "translateZ(-180px)" }}
      >
        <VolumetricCloudSvg idSuffix="amb-2" />
      </motion.div>

      <motion.div
        animate={{ x: ["-2%", "3%", "-2%"], y: [0, 8, 0] }}
        transition={{ duration: 24, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -bottom-10 left-[12%] w-[420px] opacity-55 sm:w-[520px]"
      >
        <VolumetricCloudSvg idSuffix="amb-3" />
      </motion.div>

      <motion.div
        animate={{ x: ["3%", "-3%", "3%"], y: [0, -8, 0] }}
        transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -bottom-8 right-[8%] w-[380px] opacity-55 sm:w-[480px]"
      >
        <VolumetricCloudSvg idSuffix="amb-4" />
      </motion.div>
    </div>
  );
}

export function CloudFlightOverlay({
  active,
  onSkip,
}: {
  active: boolean;
  onSkip: () => void;
}) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="cloud-flight-overlay"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: "easeOut" } }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#9ED0FF] via-[#D8EEFF] to-[#F5FAFF]"
          style={{ perspective: "900px" }}
        >
          {/* High-speed wind streaks */}
          {SPEED_STREAKS.map((streak) => (
            <motion.div
              key={streak.id}
              initial={{ opacity: 0, scaleX: 0.2 }}
              animate={{ opacity: [0, 0.75, 0], scaleX: [0.2, 2.4, 3.2] }}
              transition={{ duration: 0.85, delay: streak.delay, ease: "easeIn" }}
              style={{
                top: streak.top,
                left: streak.left,
                rotate: `${streak.angle}deg`,
              }}
              className="pointer-events-none absolute h-[2px] w-36 rounded-full bg-gradient-to-r from-transparent via-white to-transparent"
            />
          ))}

          {/* 3D Volumetric clouds rushing past the camera */}
          {FLIGHT_CLOUDS.map((cloud) => (
            <motion.div
              key={cloud.id}
              initial={{
                scale: cloud.startScale,
                opacity: 0,
                x: 0,
                y: 0,
                rotateX: 12,
              }}
              animate={{
                scale: cloud.endScale,
                opacity: [0, cloud.opacity, cloud.opacity, 0],
                x: cloud.driftX,
                y: cloud.driftY,
                rotateX: 0,
              }}
              transition={{
                duration: cloud.duration,
                delay: cloud.delay,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                left: cloud.x,
                top: cloud.y,
                width: cloud.width,
                filter: cloud.blur ? `blur(${cloud.blur}px)` : undefined,
                transformStyle: "preserve-3d",
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            >
              <VolumetricCloudSvg idSuffix={`flight-${cloud.id}`} />
            </motion.div>
          ))}

          {/* Center Nuvvi emblem soaring forward */}
          <motion.div
            initial={{ scale: 0.78, opacity: 0 }}
            animate={{ scale: [0.78, 1.06, 1.18], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.15, ease: "easeOut" }}
            className="relative z-10 flex flex-col items-center text-center px-6"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/95 shadow-[0_16px_44px_rgba(36,111,193,0.28)] border border-[#D9ECFA]">
              <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-10 w-10" />
            </div>
            <p className="mt-4 font-manrope text-lg font-extrabold tracking-tight text-[#102F4B]">
              Despegando hacia tu cuenta Nuvvi...
            </p>
          </motion.div>

          <button
            type="button"
            onClick={onSkip}
            className="absolute bottom-8 right-8 z-20 rounded-full border border-white/70 bg-white/70 px-4 py-1.5 text-xs font-semibold text-[#102F4B] backdrop-blur-md transition hover:bg-white"
          >
            Saltar animación
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const FREEFALL_CLOUDS: ReadonlyArray<{
  id: number;
  x: string;
  width: number;
  delay: number;
  duration: number;
  startScale: number;
  endScale: number;
  blur: number;
  opacity: number;
}> = [
  { id: 1, x: "12%", width: 320, delay: 0.0, duration: 0.85, startScale: 0.7, endScale: 1.85, blur: 1, opacity: 0.92 },
  { id: 2, x: "82%", width: 340, delay: 0.05, duration: 0.82, startScale: 0.65, endScale: 1.95, blur: 2, opacity: 0.9 },
  { id: 3, x: "48%", width: 420, delay: 0.09, duration: 0.78, startScale: 0.55, endScale: 2.3, blur: 0, opacity: 0.96 },
  { id: 4, x: "26%", width: 290, delay: 0.14, duration: 0.76, startScale: 0.6, endScale: 1.9, blur: 2, opacity: 0.85 },
  { id: 5, x: "70%", width: 310, delay: 0.18, duration: 0.74, startScale: 0.6, endScale: 2.0, blur: 2, opacity: 0.85 },
  { id: 6, x: "38%", width: 360, delay: 0.24, duration: 0.72, startScale: 0.75, endScale: 2.15, blur: 1, opacity: 0.9 },
  { id: 7, x: "62%", width: 300, delay: 0.28, duration: 0.7, startScale: 0.65, endScale: 1.95, blur: 3, opacity: 0.8 },
];

const VERTICAL_STREAKS = [
  { id: 1, left: "10%", delay: 0.02, height: 150 },
  { id: 2, left: "22%", delay: 0.1, height: 190 },
  { id: 3, left: "34%", delay: 0.06, height: 130 },
  { id: 4, left: "66%", delay: 0.08, height: 170 },
  { id: 5, left: "78%", delay: 0.03, height: 210 },
  { id: 6, left: "90%", delay: 0.12, height: 140 },
];

export function CloudFreeFallOverlay({
  active,
  title = "Descendiendo hacia tu pago seguro...",
  onSkip,
}: {
  active: boolean;
  title?: string;
  onSkip?: () => void;
}) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="cloud-freefall-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.22, ease: "easeOut" } }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: "easeOut" } }}
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#69B4F8] via-[#BBE0FF] to-[#F3F9FF]"
          style={{ perspective: "900px" }}
        >
          {/* Vertical wind streaks rushing upward to sell free-fall */}
          {VERTICAL_STREAKS.map((streak) => (
            <motion.div
              key={streak.id}
              initial={{ y: "110vh", opacity: 0 }}
              animate={{ y: "-35vh", opacity: [0, 0.85, 0.85, 0] }}
              transition={{ duration: 0.62, delay: streak.delay, repeat: 1, ease: "easeIn" }}
              style={{ left: streak.left, height: streak.height }}
              className="pointer-events-none absolute top-0 w-[2px] rounded-full bg-gradient-to-b from-transparent via-white to-transparent"
            />
          ))}

          {/* Volumetric clouds rushing UP past the viewer */}
          {FREEFALL_CLOUDS.map((cloud) => (
            <motion.div
              key={cloud.id}
              initial={{ y: "115vh", scale: cloud.startScale, opacity: 0 }}
              animate={{
                y: "-45vh",
                scale: cloud.endScale,
                opacity: [0, cloud.opacity, cloud.opacity, 0],
              }}
              transition={{
                duration: cloud.duration,
                delay: cloud.delay,
                ease: [0.32, 0, 0.67, 0.85],
              }}
              style={{
                left: cloud.x,
                top: 0,
                width: cloud.width,
                filter: cloud.blur ? `blur(${cloud.blur}px)` : undefined,
              }}
              className="pointer-events-none absolute -translate-x-1/2"
            >
              <VolumetricCloudSvg idSuffix={`freefall-${cloud.id}`} />
            </motion.div>
          ))}

          {/* Center emblem dropping gently through the sky */}
          <motion.div
            initial={{ y: -90, scale: 0.86, opacity: 0 }}
            animate={{ y: [-90, 0, 12], scale: [0.86, 1.04, 1], opacity: [0, 1, 1] }}
            transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center px-6 text-center"
          >
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
              className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D9ECFA] bg-white/95 shadow-[0_18px_46px_rgba(36,111,193,0.3)]"
            >
              <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-10 w-10" />
            </motion.div>
            <p className="mt-4 font-manrope text-lg font-extrabold tracking-tight text-[#102F4B] drop-shadow-sm">
              {title}
            </p>
            <p className="mt-1 text-xs font-semibold text-[#246FC1]">
              Cifrado SSL · Pasarela Wompi
            </p>
          </motion.div>

          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="absolute bottom-8 right-8 z-20 rounded-full border border-white/70 bg-white/75 px-4 py-1.5 text-xs font-semibold text-[#102F4B] backdrop-blur-md transition hover:bg-white"
            >
              Saltar animación
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
