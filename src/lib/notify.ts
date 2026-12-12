import { sileo, type SileoOptions } from "sileo";

type NotifyInput = string | SileoOptions;
type NotifyKind = "success" | "error" | "warning" | "info" | "loading";

const DEFAULT_TITLES: Record<NotifyKind, string> = {
  success: "Operación exitosa",
  error: "No se pudo completar",
  warning: "Atención",
  info: "Información",
  loading: "Procesando…",
};

function toOptions(kind: NotifyKind, input: NotifyInput, description?: string): SileoOptions {
  if (typeof input !== "string") {
    return input;
  }

  if (description) {
    return { title: input, description };
  }

  const trimmed = input.trim();
  if (trimmed.length <= 34) {
    return { title: trimmed };
  }

  const colonIndex = trimmed.indexOf(":");
  if (colonIndex > 2 && colonIndex <= 34) {
    return {
      title: trimmed.slice(0, colonIndex).trim(),
      description: trimmed.slice(colonIndex + 1).trim(),
    };
  }

  const dotIndex = trimmed.indexOf(". ");
  if (dotIndex > 2 && dotIndex <= 34) {
    return {
      title: trimmed.slice(0, dotIndex).trim(),
      description: trimmed.slice(dotIndex + 2).trim(),
    };
  }

  return {
    title: DEFAULT_TITLES[kind],
    description: trimmed,
  };
}

export const toast = {
  success: (input: NotifyInput, description?: string) =>
    sileo.success({ duration: 6000, ...toOptions("success", input, description) }),
  error: (input: NotifyInput, description?: string) =>
    sileo.error({ duration: 7500, ...toOptions("error", input, description) }),
  warning: (input: NotifyInput, description?: string) =>
    sileo.warning({ duration: 6500, ...toOptions("warning", input, description) }),
  info: (input: NotifyInput, description?: string) =>
    sileo.info({ duration: 6000, ...toOptions("info", input, description) }),
  loading: (input: NotifyInput, description?: string) =>
    sileo.show({ ...toOptions("loading", input, description), type: "loading", duration: null }),
  dismiss: (id?: string) => {
    if (id) {
      sileo.dismiss(id);
    } else {
      sileo.clear();
    }
  },
  promise: sileo.promise,
};

export { sileo };
