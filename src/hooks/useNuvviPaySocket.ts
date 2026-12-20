import { useEffect, useRef, useState } from "react";
import {
  buildNuvviPayWebSocketUrl,
  refreshNuvviPayAccessToken,
  type NuvviPaySocketEvent,
} from "@/services/nuvvipayApi";

export type NuvviPaySocketState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "unauthorized"
  | "subscription_required";

export function useNuvviPaySocket({
  companyId,
  enabled,
  onEvent,
}: {
  companyId?: string;
  enabled: boolean;
  onEvent?: (event: NuvviPaySocketEvent) => void;
}) {
  const [state, setState] = useState<NuvviPaySocketState>("disconnected");
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled || !companyId) {
      setState("disconnected");
      return;
    }
    let disposed = false;
    let retry = 0;
    let socket: WebSocket | null = null;
    let pingTimer: number | null = null;
    let reconnectTimer: number | null = null;

    const clearTimers = () => {
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const connect = async () => {
      if (disposed) return;
      const token = localStorage.getItem("access_token");
      if (!token) {
        setState("unauthorized");
        return;
      }
      setState(retry === 0 ? "connecting" : "reconnecting");
      try {
        socket = new WebSocket(buildNuvviPayWebSocketUrl(companyId, token));
      } catch {
        setState("reconnecting");
        return;
      }

      socket.onopen = () => {
        if (disposed) {
          socket?.close();
          return;
        }
        retry = 0;
        setState("connected");
        pingTimer = window.setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ action: "ping" }));
          }
        }, 25000);
      };

      socket.onmessage = (message) => {
        if (disposed) return;
        try {
          const payload = JSON.parse(String(message.data)) as NuvviPaySocketEvent;
          if (payload.event === "error") {
            if (payload.code === "subscription_required") setState("subscription_required");
            if (payload.code === "forbidden") setState("unauthorized");
          }
          onEventRef.current?.(payload);
        } catch {
          // Ignora mensajes que no sean JSON válido.
        }
      };

      socket.onerror = () => {
        try {
          socket?.close();
        } catch {
          // no-op
        }
      };

      socket.onclose = async (event) => {
        clearTimers();
        if (disposed) return;
        if (event.code === 4401) {
          const newToken = await refreshNuvviPayAccessToken();
          if (!newToken) {
            setState("unauthorized");
            return;
          }
          retry = 0;
          void connect();
          return;
        }
        if (event.code === 4403) {
          setState("subscription_required");
          return;
        }
        if (event.code === 1000) {
          setState("disconnected");
          return;
        }
        retry += 1;
        setState("reconnecting");
        const delay = Math.min(15000, 1000 * 2 ** Math.min(retry - 1, 3));
        reconnectTimer = window.setTimeout(() => {
          void connect();
        }, delay);
      };
    };

    void connect();

    return () => {
      disposed = true;
      clearTimers();
      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        try {
          socket.close(1000);
        } catch {
          // no-op
        }
      }
    };
  }, [companyId, enabled]);

  return state;
}
