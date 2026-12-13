# Nuvvi Frontend — instrucciones para agentes

Complementan el `AGENTS.md` del workspace. Aplican a `Nuvvi FRONTEND/` (React 18, TypeScript, Vite, pnpm, React Query).

## Sistema de modales

- Toda creación, edición, detalle, confirmación y eliminación ocurre en modal o panel lateral; nunca en una página aparte salvo autorización expresa.
- Excepción autorizada: la creación/edición de factura usa la página `/app/facturacion/nueva`; las operaciones secundarias (cliente, producto, descuento, medio de pago, vista previa) siguen en modales.
- Usar `src/components/ui/Modal.tsx` y los componentes/tokens existentes. Extender tamaños y variantes ahí, no duplicar modales.
- Cada modal debe cubrir: foco inicial y trampa de foco, `Escape`, cierre con cambios sin guardar, `busy` para bloquear doble envío, contenido desplazable, footer estable, animación sutil y adaptación móvil.
- Formularios complejos: pestañas/secciones/tarjetas dentro del mismo modal.
- Validación en tiempo real con mensajes junto al campo; los errores del backend se muestran sin ocultarlos.
- Tras una mutación, invalidar las queries de React Query afectadas y notificar con `inventoryToast`/sistema existente. No recargar la página.

## Facturación (desde la Fase 04.2)

- Antes de tocar cálculos, impuestos, descuentos, medios de pago o estructuras fiscales, consulta la skill `matias-api-ubl21` y la documentación oficial vigente. No inventes campos ni identificadores.
- El motor local `src/pages/portal/billing/money.ts` replica el backend en centavos con redondeo HALF_UP. Cualquier cambio debe mantener paridad y actualizar `tests/billing-money.test.mjs`.
- El navegador nunca llama a MATIAS ni recibe tokens, `client_uuid` ni certificados; solo consume la API de Nuvvi.
- Los totales mostrados son una anticipación: el backend recalcula y devuelve la fuente de verdad al guardar.

## Inventario

- Reutilizar `StockPage`, `KardexPage`, `SearchableSelect`, `Modal` y las utilidades de inventario. No duplicar lógica de validación.
- Los listados muestran existencias reales: producto simple con su saldo; producto con variantes con el total agregado.
- Si un producto/variante no tiene unidades disponibles, la UI debe bloquear salidas, traslados y cualquier consumo; el backend sigue siendo la autoridad.
- Paginación y filtros se resuelven en servidor.

## Calidad

- `pnpm` queda fijado en `9.15.9` (`packageManager`). Usar `npx -y pnpm@9.15.9 ...` si no está global.
- Antes de entregar: `pnpm run lint`, `pnpm test`, `tsc -b`, `pnpm run build` (según el alcance).
- No añadir dependencias si las existentes resuelven la necesidad.
- Mantener accesibilidad: roles, etiquetas, foco visible, teclado y contraste.
- No hacer commit ni push sin autorización explícita de la fase.
