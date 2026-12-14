import { sileo } from "sileo";

const BASE = {
  roundness: 18,
  // Arriba a la derecha evita que el aviso tape el footer de los modales en móvil.
  position: "top-right",
} as const;

/**
 * Notificaciones de inventario con lectura cómoda: permanecen entre 12 y 18
 * segundos, destacan la acción realizada y se pueden descartar manualmente.
 */
export const inventoryToast = {
  success(title: string, description?: string) {
    return sileo.success({ ...BASE, title, description, duration: 14000, fill: "#0F6B52" });
  },
  error(title: string, description?: string) {
    return sileo.error({ ...BASE, title, description, duration: 18000, fill: "#9B2C3F" });
  },
  warning(title: string, description?: string) {
    return sileo.warning({ ...BASE, title, description, duration: 16000, fill: "#8A5A12" });
  },
  info(title: string, description?: string) {
    return sileo.info({ ...BASE, title, description, duration: 12000, fill: "#1D4F86" });
  },
  loading(title: string, description?: string) {
    return sileo.show({
      roundness: BASE.roundness,
      position: BASE.position,
      title,
      description,
      type: "loading",
      duration: null,
      fill: "#102F4B",
    });
  },
  dismiss(id?: string) {
    if (id) sileo.dismiss(id);
  },
};
