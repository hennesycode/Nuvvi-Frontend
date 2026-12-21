import { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  Copy,
  Check,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import { ApiKeysSection } from "@/components/config/ApiKeysSection";
import { env } from "@/config/env";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { cn } from "@/lib/utils";
import { CopyableCode, FieldTable } from "./NuvviPayIosTab";

function CopyButton({ text, label, copyKey, copied, onCopy }: { text: string; label: string; copyKey: string; copied: string | null; onCopy: (text: string, key: string, message?: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onCopy(text, copyKey, `${label} copiado.`)}
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
    >
      {copied === copyKey ? <Check size={12} /> : <Copy size={12} />}
      {copied === copyKey ? "Copiado" : "Copiar"}
    </button>
  );
}

export function ApiDocumentationContent() {
  const apiBase = `${env.API_BASE_URL.replace(/\/+$/, "")}/api/v1/nuvvipay`;
  const requestExample = JSON.stringify(
    {
      type: "notification",
      client_event_id: "erp-pago-0001",
      device_uid: "erp-webhook-1",
      device_name: "ERP Webhook",
      device_platform: "unknown",
      source: "auto",
      text: "Nequi: Recibiste $50.000 de Juan Pérez",
    },
    null,
    2,
  );
  const structuredExample = JSON.stringify(
    {
      type: "event",
      client_event_id: "erp-pago-0002",
      device_uid: "erp-webhook-1",
      device_name: "ERP Webhook",
      device_platform: "unknown",
      source: "bancolombia",
      amount_cop: 300000,
      sender_name: "Cliente ERP",
      title: "Transferencia Bancolombia",
    },
    null,
    2,
  );
  const connectionExample = JSON.stringify(
    {
      type: "connection",
      device_uid: "erp-webhook-1",
      device_name: "ERP Webhook",
      device_platform: "unknown",
    },
    null,
    2,
  );
  const curlExample = `curl -X POST "${apiBase}/events/" \\\n  -H "Content-Type: application/json" \\\n  -H "X-API-Public-Key: <TU_PUBLIC_KEY>" \\\n  -H "X-API-Secret-Key: <TU_SECRET_KEY>" \\\n  -d '${JSON.stringify({ type: "notification", client_event_id: "erp-0001", device_uid: "erp-1", device_name: "ERP", text: "Nequi: Recibiste $50.000 de Juan Pérez" })}'`;

  return (
    <div className="space-y-5 text-[11.5px] leading-relaxed text-[#526E85]">
      <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
        <p className="font-manrope text-xs font-extrabold text-[#102F4B]">URL base y autenticación</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code className="rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#246FC1]">{apiBase}</code>
          <span className="text-[11px]">Todas las rutas son HTTPS y reciben/devuelven JSON.</span>
        </div>
        <ul className="mt-3 space-y-1.5">
          <li>• Encabezados: <code className="font-mono font-bold text-[#102F4B]">X-API-Public-Key</code> y <code className="font-mono font-bold text-[#102F4B]">X-API-Secret-Key</code>.</li>
          <li>• Alternativa: <code className="font-mono font-bold text-[#102F4B]">Authorization: ApiKey &lt;public_key&gt;:&lt;secret_key&gt;</code>.</li>
          <li>• Crea las llaves en la sección <strong>API Keys</strong> de esta pestaña. La Secret Key se muestra una sola vez.</li>
          <li>• Cada API Key queda aislada a la empresa y tenant que la creó.</li>
        </ul>
      </div>

      <div>
        <p className="font-manrope text-sm font-extrabold text-[#102F4B]">Endpoints disponibles</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {[
            {
              method: "POST",
              path: "/events/",
              title: "Ingresar conexión o pago",
              text: "Recibe la señal de conexión de un dispositivo o una notificación/SMS/evento de pago. Analiza el texto o acepta un evento estructurado.",
            },
            {
              method: "GET",
              path: "/movements/",
              title: "Listar movimientos",
              text: "Pagos registrados con filtros source, kind, search, page y page_size (máximo 200 por página).",
            },
            {
              method: "GET",
              path: "/devices/",
              title: "Listar dispositivos",
              text: "Dispositivos activos vinculados a la empresa, con plataforma, última actividad y estado en línea.",
            },
            {
              method: "GET",
              path: "/status/",
              title: "Estado de la integración",
              text: "Suscripción, configuración, estadísticas, dispositivos y catálogo de eventos de salida.",
            },
          ].map((endpoint) => (
            <div key={endpoint.path} className="rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] p-3.5">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "rounded-lg px-2 py-1 font-mono text-[10px] font-extrabold",
                    endpoint.method === "POST" ? "bg-[#EBFBF5] text-[#178C68]" : "bg-[#EDF8FF] text-[#246FC1]",
                  )}
                >
                  {endpoint.method}
                </span>
                <code className="break-all font-mono text-[11px] font-bold text-[#102F4B]">{apiBase}{endpoint.path}</code>
              </div>
              <p className="mt-1.5 font-manrope text-xs font-extrabold text-[#102F4B]">{endpoint.title}</p>
              <p className="mt-0.5 text-[11px]">{endpoint.text}</p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="font-manrope text-sm font-extrabold text-[#102F4B]">Campos del cuerpo en POST /events/</p>
        <div className="mt-2">
          <FieldTable
            rows={[
              { field: "type", value: "connection | notification | sms | event", required: "opcional", note: "Por defecto notification. Usa connection para vincular un dispositivo." },
              { field: "text", value: "Texto de la notificación o SMS", required: "opcional", note: "Obligatorio si no envías amount_cop + source. NuvviPay analiza el texto." },
              { field: "source", value: "auto | nequi | daviplata | bancolombia", required: "opcional", note: "Por defecto auto. Si es fijo, fuerza la plataforma detectada." },
              { field: "amount_cop", value: "Entero en pesos", required: "opcional", note: "Si lo envías con source, se acepta como evento estructurado." },
              { field: "sender_name", value: "Nombre del remitente", required: "opcional", note: "Si no se envía, se intenta extraer del texto." },
              { field: "title", value: "Título del aviso", required: "opcional", note: "Se usa para analizar y mostrar el movimiento." },
              { field: "body", value: "Texto del cuerpo", required: "opcional", note: "Alternativa a text; si ambos existen, text tiene prioridad para el análisis." },
              { field: "received_at", value: "ISO-8601", required: "opcional", note: "Si se omite, se usa la hora del servidor." },
              { field: "client_event_id", value: "ID único de tu plataforma", required: "opcional", note: "Idempotencia por dispositivo + client_event_id. Reenviar el mismo ID no duplica." },
              { field: "device_uid", value: "Identificador del dispositivo/plataforma", required: "opcional", note: "Si se omite, se deriva de la API Key y device_name." },
              { field: "device_name", value: "Nombre visible", required: "opcional", note: "Aparece en Dispositivos vinculados." },
              { field: "device_platform", value: "android | ios | unknown", required: "opcional", note: "Para plataformas externas usa unknown." },
            ]}
          />
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <CopyableCode label="Ejemplo · señal de conexión" code={connectionExample} tone="light" />
        <CopyableCode label="Ejemplo · notificación por texto" code={requestExample} tone="light" />
        <CopyableCode label="Ejemplo · evento estructurado" code={structuredExample} tone="light" />
        <CopyableCode label="Ejemplo cURL" code={curlExample} tone="light" />
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <CopyableCode
          label="Respuesta 201 · pago creado"
          code={`{
  "accepted": true,
  "event": "movement.created",
  "created": true,
  "duplicated": false,
  "ignored": false,
  "movement": {
    "id": "uuid",
    "source": "nequi",
    "source_label": "Nequi",
    "amount_cop": 50000,
    "sender_name": "Juan Pérez",
    "kind": "notification"
  }
}`}
          tone="light"
        />
        <CopyableCode
          label="Respuesta 200 · ignorado (no es ingreso)"
          code={`{
  "accepted": true,
  "event": "ignored",
  "created": false,
  "ignored": true,
  "reason": "Parece una salida o pago realizado, no un ingreso."
}`}
          tone="light"
        />
        <CopyableCode
          label="Respuesta 200 · duplicado idempotente"
          code={`{
  "accepted": true,
  "event": "movement.duplicate",
  "created": false,
  "duplicated": true,
  "ignored": false,
  "movement": { "id": "uuid" }
}`}
          tone="light"
        />
        <CopyableCode
          label="Respuesta 200 · conexión"
          code={`{
  "accepted": true,
  "event": "connection.ready",
  "connected": true,
  "device": { "id": "uuid", "name": "ERP Webhook", "is_active": true }
}`}
          tone="light"
        />
      </div>

      <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
        <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Webhooks salientes en tiempo real</p>
        <p className="mt-1">
          Configura un endpoint HTTPS en la sección de <strong>Webhooks</strong> y elige los eventos{" "}
          <code className="font-mono font-bold text-[#102F4B]">nuvvipay.*</code>. NuvviPay envía un POST JSON con el
          sobre del evento y firma cada entrega con HMAC-SHA256.
        </p>
        <ul className="mt-2 space-y-1">
          <li>• Eventos: <code className="font-mono font-bold">nuvvipay.movement.created</code>, <code className="font-mono font-bold">nuvvipay.device.connected</code>, <code className="font-mono font-bold">nuvvipay.device.updated</code>, <code className="font-mono font-bold">nuvvipay.config.updated</code>.</li>
          <li>• También acepta <code className="font-mono font-bold">*</code> para todos los eventos y <code className="font-mono font-bold">nuvvipay.*</code> para todos los de NuvviPay.</li>
          <li>• Encabezados: <code className="font-mono font-bold">X-Nuvvi-Event</code>, <code className="font-mono font-bold">X-Nuvvi-Delivery</code>, <code className="font-mono font-bold">X-Nuvvi-Timestamp</code> y <code className="font-mono font-bold">X-Nuvvi-Signature</code>.</li>
          <li>• Firma: <code className="font-mono font-bold">X-Nuvvi-Signature: t=&lt;timestamp&gt;,v1=&lt;hmac_sha256(secret, timestamp + "." + raw_body)&gt;</code>.</li>
          <li>• La URL debe usar HTTPS; las direcciones privadas o de metadatos están bloqueadas.</li>
          <li>• Cada webhook guarda un historial de entregas con estado HTTP, latencia y último código de respuesta.</li>
        </ul>
        <div className="mt-3">
          <CopyableCode
            label="Sobre del webhook"
            code={`{
  "id": "event-uuid",
  "event": "nuvvipay.movement.created",
  "created_at": "2026-12-20T20:30:00-05:00",
  "company_id": "company-uuid",
  "data": {
    "id": "movement-uuid",
    "source": "nequi",
    "source_label": "Nequi",
    "amount_cop": 50000,
    "sender_name": "Juan Pérez",
    "device_name": "iPhone Caja"
  }
}`}
            tone="light"
          />
        </div>
        <div className="mt-3">
          <CopyableCode
            label="Verificación de firma (Node.js)"
            code={`const crypto = require("crypto");
const [tPart, vPart] = req.headers["x-nuvvi-signature"].split(",");
const timestamp = tPart.slice(2);
const expected = crypto
  .createHmac("sha256", process.env.NUVVI_WEBHOOK_SECRET)
  .update(timestamp + "." + rawBody)
  .digest("hex");
const valid = vPart.slice(3) === expected;`}
            tone="light"
          />
        </div>
      </div>

      <div>
        <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Códigos de error</p>
        <div className="mt-2 overflow-x-auto rounded-2xl border border-[#D9ECFA] bg-white">
          <table className="w-full min-w-[520px] border-collapse text-left text-[11.5px]">
            <thead>
              <tr className="border-b border-[#EEF6FC] bg-[#F8FCFF] text-[10px] font-extrabold uppercase tracking-wider text-[#6C8398]">
                <th className="px-3 py-2.5">HTTP</th>
                <th className="px-3 py-2.5">Código</th>
                <th className="px-3 py-2.5">Significado</th>
              </tr>
            </thead>
            <tbody className="text-[#39566F]">
              {[
                ["400", "validation_error", "Faltan campos o el payload no es válido. Revisa detail y errors."],
                ["401", "authentication_failed / invalid_token", "API Key o token inválidos, inactivos o revocados."],
                ["403", "subscription_required / forbidden", "La suscripción Nuvvi no está activa o el usuario no tiene permiso."],
                ["200", "ignored", "El aviso llegó pero no es un ingreso (egreso, OTP, promoción o saldo). Revisa reason."],
              ].map(([http, code, meaning]) => (
                <tr key={`${http}-${code}`} className="border-b border-[#F1F8FE] align-top last:border-b-0">
                  <td className="px-3 py-2.5 font-mono font-bold text-[#102F4B]">{http}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-[#246FC1]">{code}</td>
                  <td className="px-3 py-2.5">{meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ApiIntegrationTab({
  companyId,
  canManage,
  companyName,
}: {
  companyId: string;
  canManage: boolean;
  companyName?: string;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const [docsOpen, setDocsOpen] = useState(false);
  const apiBase = `${env.API_BASE_URL.replace(/\/+$/, "")}/api/v1/nuvvipay`;
  const copyText = async (text: string, key: string, message = "Copiado al portapapeles.") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      inventoryToast.success(message);
      window.setTimeout(() => setCopied((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      inventoryToast.error("No se pudo copiar", "Selecciona el texto manualmente y presiona Ctrl+C.");
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF6FC] pb-4">
          <div className="flex items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#0B2944] to-[#246FC1] text-white shadow-sm">
              <Webhook size={22} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">API NuvviPay en tiempo real</h2>
                <span className="rounded-full border border-[#D9ECFA] bg-[#F8FCFF] px-2.5 py-0.5 text-[10.5px] font-bold text-[#246FC1]">
                  API v1 · HTTPS / WSS
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#526E85]">
                Conecta ERP, plataformas de cobro, automatizaciones o webhooks con {companyName || "tu empresa"}. Envía
                notificaciones o eventos estructurados para que NuvviPay identifique si ingresó dinero por Nequi,
                Daviplata o Bancolombia y lo publique en tiempo real.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {[
            {
              n: 1,
              title: "Crea tu API Key",
              text: "En la sección API Keys de abajo genera una llave. Guarda la Public Key y la Secret Key; el secreto se muestra una sola vez.",
            },
            {
              n: 2,
              title: "Conecta la plataforma",
              text: `Envía un POST a ${apiBase}/events/ con los encabezados X-API-Public-Key y X-API-Secret-Key.`,
            },
            {
              n: 3,
              title: "Envía eventos",
              text: "Usa type=connection para vincular un dispositivo y type=notification/sms/event con text o amount_cop + source para cada pago.",
            },
            {
              n: 4,
              title: "Escucha en tiempo real",
              text: "Configura un Webhook HTTPS en la sección inferior y selecciona los eventos nuvvipay.*, o consume el WebSocket autenticado.",
            },
          ].map((step) => (
            <div key={step.n} className="rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] p-4">
              <span className="grid h-7 w-7 place-items-center rounded-xl bg-[#246FC1] font-manrope text-[11px] font-extrabold text-white">
                {step.n}
              </span>
              <p className="mt-2.5 font-manrope text-xs font-extrabold text-[#102F4B]">{step.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#6C8398]">{step.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-manrope text-xs font-extrabold text-[#102F4B]">URL base de la API</p>
              <CopyButton text={apiBase} label="URL base" copyKey="api-base" copied={copied} onCopy={(text, key, message) => void copyText(text, key, message)} />
            </div>
            <code className="mt-2 block break-all rounded-xl border border-[#D9ECFA] bg-white p-3 font-mono text-[11px] font-bold text-[#246FC1]">
              {apiBase}
            </code>
          </div>
          <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
            <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Autenticación</p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#526E85]">
              Encabezados <code className="font-mono font-bold text-[#102F4B]">X-API-Public-Key</code> y{" "}
              <code className="font-mono font-bold text-[#102F4B]">X-API-Secret-Key</code>, o{" "}
              <code className="font-mono font-bold text-[#102F4B]">Authorization: ApiKey &lt;public&gt;:&lt;secret&gt;</code>.
              Las llaves son por empresa y se administran abajo.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#A7E6D1] bg-[#EBFBF5] p-3.5 text-[11px] leading-relaxed text-[#39566F]">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[#178C68]" />
          <span>
            <strong>Respuesta en tiempo real:</strong> cuando se crea un movimiento, NuvviPay lo publica por WebSocket y
            dispara los webhooks suscritos con el evento <code className="font-mono font-bold">nuvvipay.movement.created</code>.
            La respuesta del POST incluye el movimiento con monto, medio, remitente y texto original.
          </span>
        </div>
      </section>

      <ApiKeysSection
        companyId={companyId}
        canManage={canManage}
        companyName={companyName}
        sectionBadge="NuvviPay · Integración API"
        title="API Keys y Webhooks de NuvviPay"
        description={
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-[#526E85]">
            Crea credenciales seguras (<strong className="text-[#102F4B]">API Key Public</strong> y{" "}
            <strong className="text-[#102F4B]">API Key Secret</strong>) para plataformas externas y configura{" "}
            <strong className="text-[#102F4B]">Webhooks</strong> firmados con HMAC-SHA256 que reciben los pagos de
            NuvviPay en tiempo real.
          </p>
        }
        docsLink={null}
        webhookEventFilter={(event) => event.code === "*" || event.code.startsWith("nuvvipay.")}
        webhookIntroText="Recibe en tu servidor cada pago detectado por NuvviPay, las conexiones de dispositivos y los cambios de configuración en tiempo real."
      />

      <section className="overflow-hidden rounded-3xl border border-[#D9ECFA] bg-white shadow-[0_10px_32px_rgba(16,47,75,0.05)]">
        <button
          type="button"
          aria-expanded={docsOpen}
          onClick={() => setDocsOpen((value) => !value)}
          className="flex w-full items-center justify-between gap-4 p-5 text-left transition hover:bg-[#F8FCFF] sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#0B2944] to-[#246FC1] text-white shadow-sm">
              <BookOpen size={22} />
            </span>
            <div>
              <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#246FC1]">Referencia técnica completa</p>
              <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">DOCUMENTACIÓN</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#6C8398]">
                Endpoints, autenticación, campos del payload, ejemplos de solicitud y respuesta, webhooks, firma
                HMAC-SHA256 y códigos de error. Toca para abrir o cerrar.
              </p>
            </div>
          </div>
          <ChevronDown
            size={20}
            className={cn("shrink-0 text-[#246FC1] transition-transform", docsOpen && "rotate-180")}
          />
        </button>
        {docsOpen && (
          <div className="border-t border-[#EEF6FC] p-5 sm:p-6">
            <ApiDocumentationContent />
          </div>
        )}
      </section>
    </div>
  );
}
