import { useCallback, useEffect, useRef, useState } from "react";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import {
  nuvvipayApi,
  type NuvviPayMovement,
  type NuvviPayVoiceOption,
} from "@/services/nuvvipayApi";

export interface NuvviPayVoicePreferences {
  enabled: boolean;
  voice: string;
  volume: number;
  chimeEnabled: boolean;
}

const STORAGE_KEY = "nuvvipay:voice:prefs:v1";

export const DEFAULT_NUVVIPAY_VOICES: NuvviPayVoiceOption[] = [
  // Mujeres
  {
    id: "es-CO-SalomeNeural",
    name: "Salomé",
    label: "Salomé · Colombia (Femenina)",
    country: "Colombia",
    locale: "es-CO",
    gender: "female",
    description: "Cálida, natural y cercana. Ideal para comercios en Colombia.",
  },
  {
    id: "es-MX-DaliaNeural",
    name: "Dalia",
    label: "Dalia · México (Femenina)",
    country: "México",
    locale: "es-MX",
    gender: "female",
    description: "Voz neutra y muy clara para anuncios de caja.",
  },
  {
    id: "es-US-PalomaNeural",
    name: "Paloma",
    label: "Paloma · Latam (Femenina)",
    country: "EE. UU. / Latam",
    locale: "es-US",
    gender: "female",
    description: "Tono ejecutivo latinoamericano, dicción muy limpia.",
  },
  {
    id: "es-VE-PaolaNeural",
    name: "Paola",
    label: "Paola · Venezuela (Femenina)",
    country: "Venezuela",
    locale: "es-VE",
    gender: "female",
    description: "Fluida y amable, acento caribeño suave.",
  },
  {
    id: "es-AR-ElenaNeural",
    name: "Elena",
    label: "Elena · Argentina (Femenina)",
    country: "Argentina",
    locale: "es-AR",
    gender: "female",
    description: "Expresiva y nítida, muy natural en montos.",
  },
  {
    id: "es-ES-ElviraNeural",
    name: "Elvira",
    label: "Elvira · España (Femenina)",
    country: "España",
    locale: "es-ES",
    gender: "female",
    description: "Profesional y equilibrada, estilo asistente.",
  },
  // Hombres
  {
    id: "es-CO-GonzaloNeural",
    name: "Gonzalo",
    label: "Gonzalo · Colombia (Masculina)",
    country: "Colombia",
    locale: "es-CO",
    gender: "male",
    description: "Clara, firme y natural. Acento colombiano.",
  },
  {
    id: "es-MX-JorgeNeural",
    name: "Jorge",
    label: "Jorge · México (Masculina)",
    country: "México",
    locale: "es-MX",
    gender: "male",
    description: "Voz grave neutra latinoamericana, muy inteligible.",
  },
  {
    id: "es-US-AlonsoNeural",
    name: "Alonso",
    label: "Alonso · Latam (Masculina)",
    country: "EE. UU. / Latam",
    locale: "es-US",
    gender: "male",
    description: "Tono comercial moderno y preciso.",
  },
  {
    id: "es-VE-SebastianNeural",
    name: "Sebastián",
    label: "Sebastián · Venezuela (Masculina)",
    country: "Venezuela",
    locale: "es-VE",
    gender: "male",
    description: "Cercana y dinámica, ideal para alertas rápidas.",
  },
  {
    id: "es-AR-TomasNeural",
    name: "Tomás",
    label: "Tomás · Argentina (Masculina)",
    country: "Argentina",
    locale: "es-AR",
    gender: "male",
    description: "Natural y serena, excelente articulación.",
  },
  {
    id: "es-ES-AlvaroNeural",
    name: "Álvaro",
    label: "Álvaro · España (Masculina)",
    country: "España",
    locale: "es-ES",
    gender: "male",
    description: "Formal y precisa, estilo locutor.",
  },
];

const DEFAULT_PREFS: NuvviPayVoicePreferences = {
  enabled: true,
  voice: "es-CO-SalomeNeural",
  volume: 1,
  chimeEnabled: true,
};

function loadPreferences(): NuvviPayVoicePreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<NuvviPayVoicePreferences>;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_PREFS.enabled,
      voice: typeof parsed.voice === "string" && parsed.voice.trim() ? parsed.voice : DEFAULT_PREFS.voice,
      volume:
        typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_PREFS.volume,
      chimeEnabled: typeof parsed.chimeEnabled === "boolean" ? parsed.chimeEnabled : DEFAULT_PREFS.chimeEnabled,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePreferences(prefs: NuvviPayVoicePreferences) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignora restricciones de almacenamiento del navegador.
  }
}

function buildFallbackAnnouncement(params: {
  amount_cop: number;
  device_name?: string;
  source?: string;
}): string {
  const sourceLabel =
    params.source === "nequi"
      ? "Nequi"
      : params.source === "daviplata"
        ? "Daviplata"
        : params.source === "bancolombia"
          ? "Bancolombia"
          : "";
  const device = (params.device_name || "").trim();
  const amountText = `${Math.round(params.amount_cop)} pesos`;
  let phrase = device ? `Recibiste desde el dispositivo ${device}, ${amountText}` : `Recibiste ${amountText}`;
  if (sourceLabel) phrase += `, por ${sourceLabel}`;
  return `${phrase}.`;
}

function playPaymentChime(audioCtx: AudioContext | null, volume: number): Promise<void> {
  return new Promise((resolve) => {
    if (!audioCtx || volume <= 0) {
      resolve();
      return;
    }
    try {
      const now = audioCtx.currentTime;
      const playNote = (freq: number, start: number, duration: number, gainPeak: number) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak * volume), start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      };
      // Dos notas cálidas de caja registradora moderna (E5 -> B5).
      playNote(659.25, now, 0.19, 0.14);
      playNote(987.77, now + 0.11, 0.28, 0.18);
      window.setTimeout(resolve, 310);
    } catch {
      resolve();
    }
  });
}

function speakBrowserFallback(text: string, volume: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "es-CO";
      utterance.volume = Math.max(0, Math.min(1, volume));
      utterance.rate = 1.02;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.toLowerCase().startsWith("es-co")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("es-419")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("es-mx")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("es"));
      if (preferred) utterance.voice = preferred;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve();
    }
  });
}

type QueueTask =
  | { kind: "movement"; id: string; movement: NuvviPayMovement }
  | {
      kind: "preview";
      id: string;
      params: { amount_cop: number; source: string; device_name: string; voice?: string };
    };

export function useNuvviPayVoice({
  companyId,
  availableVoices,
  companyVoiceId,
}: {
  companyId?: string;
  availableVoices?: NuvviPayVoiceOption[];
  companyVoiceId?: string;
}) {
  const [preferences, setPreferences] = useState<NuvviPayVoicePreferences>(() => loadPreferences());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const prefsRef = useRef(preferences);
  prefsRef.current = preferences;
  const companyVoiceRef = useRef(companyVoiceId);
  companyVoiceRef.current = companyVoiceId;

  const queueRef = useRef<QueueTask[]>([]);
  const processingRef = useRef(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentUrlRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const voices = availableVoices?.length ? availableVoices : DEFAULT_NUVVIPAY_VOICES;

  const getOrCreateAudioCtx = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const cleanupCurrentAudio = useCallback(() => {
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current.src = "";
      currentAudioRef.current = null;
    }
    if (currentUrlRef.current) {
      URL.revokeObjectURL(currentUrlRef.current);
      currentUrlRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    queueRef.current = [];
    processingRef.current = false;
    cleanupCurrentAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Sin soporte activo de síntesis local.
      }
    }
    setLoadingId(null);
    setActiveId(null);
  }, [cleanupCurrentAudio]);

  const playBlob = useCallback(
    (blob: Blob, volume: number): Promise<"played" | "blocked" | "error"> => {
      return new Promise((resolve) => {
        cleanupCurrentAudio();
        const url = URL.createObjectURL(blob);
        currentUrlRef.current = url;
        const audio = new Audio(url);
        audio.volume = Math.max(0, Math.min(1, volume));
        audio.preload = "auto";
        currentAudioRef.current = audio;

        const finish = (result: "played" | "blocked" | "error") => {
          cleanupCurrentAudio();
          resolve(result);
        };

        audio.onended = () => finish("played");
        audio.onerror = () => finish("error");
        audio.play().catch((err: unknown) => {
          const name = err && typeof err === "object" && "name" in err ? String(err.name) : "";
          finish(name === "NotAllowedError" ? "blocked" : "error");
        });
      });
    },
    [cleanupCurrentAudio],
  );

  const processQueue = useCallback(async () => {
    if (processingRef.current || !companyId) return;
    processingRef.current = true;
    try {
      while (queueRef.current.length > 0) {
        const task = queueRef.current.shift();
        if (!task) break;
        const prefs = prefsRef.current;
        const voice =
          task.kind === "preview" && task.params.voice
            ? task.params.voice
            : companyVoiceRef.current || prefs.voice;
        setLoadingId(task.id);
        setActiveId(task.id);

        try {
          const blob =
            task.kind === "movement"
              ? await nuvvipayApi.getMovementVoiceBlob(companyId, task.movement.id, voice)
              : await nuvvipayApi.getVoicePreviewBlob(companyId, {
                  voice,
                  amount_cop: task.params.amount_cop,
                  source: task.params.source,
                  device_name: task.params.device_name,
                });
          setLoadingId(null);
          if (prefs.chimeEnabled) {
            await playPaymentChime(getOrCreateAudioCtx(), prefs.volume);
          }
          const outcome = await playBlob(blob, prefs.volume);
          if (outcome === "blocked") {
            setAutoplayBlocked(true);
            inventoryToast.info(
              "Activa el audio en esta pestaña",
              "El navegador bloqueó la reproducción automática. Pulsa «Voz activa» y haz una prueba para habilitarla.",
            );
          } else if (outcome === "played") {
            setAutoplayBlocked(false);
          } else if (outcome === "error") {
            const fallbackText =
              task.kind === "movement"
                ? buildFallbackAnnouncement({
                    amount_cop: task.movement.amount_cop,
                    device_name: task.movement.device_name,
                    source: task.movement.source,
                  })
                : buildFallbackAnnouncement(task.params);
            await speakBrowserFallback(fallbackText, prefs.volume);
          }
        } catch {
          setLoadingId(null);
          if (prefs.chimeEnabled) {
            await playPaymentChime(getOrCreateAudioCtx(), prefs.volume);
          }
          const fallbackText =
            task.kind === "movement"
              ? buildFallbackAnnouncement({
                  amount_cop: task.movement.amount_cop,
                  device_name: task.movement.device_name,
                  source: task.movement.source,
                })
              : buildFallbackAnnouncement(task.params);
          await speakBrowserFallback(fallbackText, prefs.volume);
        }
      }
    } finally {
      processingRef.current = false;
      setLoadingId(null);
      setActiveId(null);
    }
  }, [companyId, getOrCreateAudioCtx, playBlob]);

  const enqueueMovement = useCallback(
    (movement: NuvviPayMovement) => {
      if (!companyId) return;
      queueRef.current.push({ kind: "movement", id: movement.id, movement });
      void processQueue();
    },
    [companyId, processQueue],
  );

  const playMovementNow = useCallback(
    (movement: NuvviPayMovement) => {
      if (!companyId) return;
      getOrCreateAudioCtx();
      stop();
      setAutoplayBlocked(false);
      queueRef.current.push({ kind: "movement", id: movement.id, movement });
      void processQueue();
    },
    [companyId, getOrCreateAudioCtx, processQueue, stop],
  );

  const playPreview = useCallback(
    (params: { amount_cop: number; source: string; device_name: string; voice?: string; id?: string }) => {
      if (!companyId) return;
      getOrCreateAudioCtx();
      stop();
      setAutoplayBlocked(false);
      queueRef.current.push({
        kind: "preview",
        id: params.id || `preview-${params.amount_cop}`,
        params,
      });
      void processQueue();
    },
    [companyId, getOrCreateAudioCtx, processQueue, stop],
  );

  const updatePreferences = useCallback((patch: Partial<NuvviPayVoicePreferences>) => {
    setPreferences((prev) => {
      const next: NuvviPayVoicePreferences = {
        ...prev,
        ...patch,
        volume:
          typeof patch.volume === "number" && Number.isFinite(patch.volume)
            ? Math.max(0, Math.min(1, patch.volume))
            : prev.volume,
      };
      savePreferences(next);
      return next;
    });
  }, []);

  const unlockAudio = useCallback(() => {
    getOrCreateAudioCtx();
    setAutoplayBlocked(false);
  }, [getOrCreateAudioCtx]);

  useEffect(() => {
    return () => {
      stop();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stop]);

  return {
    voices,
    preferences,
    updatePreferences,
    enqueueMovement,
    playMovementNow,
    playPreview,
    stop,
    unlockAudio,
    autoplayBlocked,
    activeId,
    loadingId,
  };
}
