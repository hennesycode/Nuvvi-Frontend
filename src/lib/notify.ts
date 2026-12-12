import { sileo, type SileoOptions } from "sileo";

type NotifyInput = string | SileoOptions;

function toOptions(input: NotifyInput, description?: string): SileoOptions {
  if (typeof input === "string") {
    return description ? { title: input, description } : { title: input };
  }
  return input;
}

export const toast = {
  success: (input: NotifyInput, description?: string) => sileo.success(toOptions(input, description)),
  error: (input: NotifyInput, description?: string) => sileo.error(toOptions(input, description)),
  warning: (input: NotifyInput, description?: string) => sileo.warning(toOptions(input, description)),
  info: (input: NotifyInput, description?: string) => sileo.info(toOptions(input, description)),
  loading: (input: NotifyInput, description?: string) =>
    sileo.show({ ...toOptions(input, description), type: "loading", duration: null }),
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
