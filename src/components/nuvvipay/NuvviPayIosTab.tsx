import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Info,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { NuvviPaySourceBadge } from "@/components/nuvvipay/NuvviPayShared";
import { env } from "@/config/env";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import {
  formatNuvviPayDate,
  nuvvipayApi,
  relativeTime,
  type NuvviPayDevice,
  type NuvviPayShortcutTokenResponse,
} from "@/services/nuvvipayApi";
import { cn } from "@/lib/utils";

export function CopyableCode({ label, code, tone = "dark" }: { label: string; code: string; tone?: "dark" | "light" }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      inventoryToast.success(`${label} copiado.`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      inventoryToast.error("No se pudo copiar", "Selecciona el texto manualmente y presiona Ctrl+C.");
    }
  };
  return (
    <div className={cn("rounded-2xl border p-3.5", tone === "dark" ? "border-[#D9ECFA] bg-white" : "border-[#EEF6FC] bg-[#FBFDFF]")}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-manrope text-[11px] font-extrabold text-[#102F4B]">{label}</p>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? "Copiado" : "Copiar"}
        </button>
      </div>
      <pre className="mt-2 overflow-x-auto rounded-xl bg-[#0B2944] p-3 font-mono text-[10.5px] leading-relaxed text-[#D7ECFF]">{code}</pre>
    </div>
  );
}

export function FieldTable({
  rows,
}: {
  rows: Array<{ field: string; value: string; required?: "obligatorio" | "recomendado" | "opcional"; note?: string }>;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#D9ECFA] bg-white">
      <table className="w-full min-w-[560px] border-collapse text-left text-[11.5px]">
        <thead>
          <tr className="border-b border-[#EEF6FC] bg-[#F8FCFF] text-[10px] font-extrabold uppercase tracking-wider text-[#6C8398]">
            <th className="px-3 py-2.5">Campo JSON</th>
            <th className="px-3 py-2.5">Valor en Atajos</th>
            <th className="px-3 py-2.5">Nivel</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.field} className="border-b border-[#F1F8FE] last:border-b-0 align-top">
              <td className="px-3 py-3">
                <code className="font-mono text-[11px] font-extrabold text-[#102F4B]">{row.field}</code>
              </td>
              <td className="px-3 py-3 text-[#39566F]">
                <span className="font-semibold text-[#102F4B]">{row.value}</span>
                {row.note && <span className="mt-1 block text-[10.5px] leading-relaxed text-[#6C8398]">{row.note}</span>}
              </td>
              <td className="whitespace-nowrap px-3 py-3">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-bold",
                    row.required === "obligatorio"
                      ? "bg-[#FDECEE] text-[#B91C1C]"
                      : row.required === "recomendado"
                        ? "bg-[#EBFBF5] text-[#178C68]"
                        : "bg-[#F4F9FD] text-[#526E85]",
                  )}
                >
                  {row.required || "opcional"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StepCard({
  number,
  title,
  subtitle,
  children,
}: {
  number: number;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#246FC1] font-manrope text-xs font-extrabold text-white">
          {number}
        </span>
        <div className="min-w-0">
          <p className="font-manrope text-sm font-extrabold text-[#102F4B]">{title}</p>
          {subtitle && <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6C8398]">{subtitle}</p>}
          <div className="mt-3 space-y-3 text-[12px] leading-relaxed text-[#39566F]">{children}</div>
        </div>
      </div>
    </div>
  );
}

function Accordion({
  title,
  subtitle,
  defaultOpen = false,
  children,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-[#F8FCFF]"
      >
        <div>
          <p className="font-manrope text-xs font-extrabold text-[#102F4B]">{title}</p>
          {subtitle && <p className="mt-0.5 text-[11px] text-[#6C8398]">{subtitle}</p>}
        </div>
        <ChevronDown size={16} className={cn("shrink-0 text-[#246FC1] transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="border-t border-[#EEF6FC] p-4">{children}</div>}
    </div>
  );
}

const connectionJson = `{
  "type": "connection",
  "device_name": "iPhone Caja"
}`;

const notificationJson = `{
  "type": "notification",
  "device_name": "iPhone Caja",
  "source": "<Notificación → App>",
  "title": "<Notificación → Título>",
  "text": "<Notificación → Cuerpo>",
  "sender": "<Notificación → Remitente>"
}`;

const smsJson = `{
  "type": "sms",
  "device_name": "iPhone Caja",
  "source": "auto",
  "text": "<Entrada de atajo>"
}`;

export function IosShortcutGuideSections() {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#F5DFB0] bg-[#FFF8EA] p-4 text-[11.5px] leading-relaxed text-[#7D5508]">
        <div className="flex items-start gap-2">
          <Info size={16} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-extrabold">Requisitos y cómo funciona</p>
            <p className="mt-1">
              La automatización <strong>Notificación</strong> de Atajos existe desde <strong>iOS 27</strong> (iPhone 11,
              iPhone SE 2.ª generación o posterior). Apple no permite que una app lea notificaciones por su cuenta: Atajos
              entrega cada notificación a la automatización y esta la reenvía a NuvviPay por HTTPS. Para SMS se usa la
              automatización <strong>Mensaje</strong>.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            title: "Señal de conexión",
            text: "Un atajo manual envía type=connection una sola vez. El iPhone queda vinculado automáticamente a la empresa.",
          },
          {
            title: "Notificaciones",
            text: "Automatización Notificación (iOS 27) para Nequi, Daviplata y Bancolombia. Envía título, cuerpo y remitente.",
          },
          {
            title: "Mensajes de texto",
            text: "Automatización Mensaje para SMS. Envía el texto completo como Entrada de atajo.",
          },
        ].map((item) => (
          <div key={item.title} className="rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] p-3.5">
            <p className="font-manrope text-xs font-extrabold text-[#102F4B]">{item.title}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#6C8398]">{item.text}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
        <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Antes de empezar revisa en el iPhone</p>
        <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-[#39566F]">
          <li>• <strong>iOS 27 o superior</strong>: Configuración → General → Actualización de software.</li>
          <li>• La app del banco debe tener <strong>Permitir notificaciones</strong> activo y <strong>Mostrar previsualizaciones</strong> en «Siempre» o «Al desbloquear». Si las vistas previas están ocultas, el cuerpo llega vacío.</li>
          <li>• Si la app tiene <strong>Requerir Face ID</strong> nativo de iOS, Atajos no recibe sus notificaciones. Mantén pulsado el icono de la app: si aparece «No requerir Face ID», desactívalo.</li>
          <li>• El iPhone debe estar encendido, con internet y desbloqueado al menos una vez después de reiniciar.</li>
          <li>• Para SMS, el filtro <strong>Remitente</strong> solo muestra contactos; usa <strong>Mensaje contiene</strong> para números cortos de bancos.</li>
        </ul>
      </div>

      <StepCard number={1} title="Genera y copia el enlace de conexión" subtitle="Hazlo desde esta pestaña, en el botón de arriba.">
        <p>
          Toca <strong>Generar enlace de conexión</strong> (o <strong>Regenerar enlace</strong> si ya tenías uno). Copia
          el <strong>enlace webhook</strong> completo, que incluye el token. Por seguridad el token solo se muestra
          completo una vez; si lo pierdes, genera uno nuevo y actualiza tus atajos.
        </p>
        <p>
          El enlace termina en <code className="font-mono font-bold text-[#102F4B]">/api/nuvvipay/shortcuts/ingest/?token=...</code>.
          También puedes usar la URL sin token y agregar el encabezado{" "}
          <code className="font-mono font-bold text-[#102F4B]">X-NuvviPay-Key</code> con el token.
        </p>
      </StepCard>

      <StepCard
        number={2}
        title="Conecta el iPhone una sola vez (señal de conexión)"
        subtitle="Forma rápida: 1 solo enlace y sin agregar campos al cuerpo."
      >
        <ol className="list-decimal space-y-1.5 pl-4">
          <li>Abre <strong>Atajos</strong> → toca <strong>+</strong> → escribe un nombre como <strong>Conectar NuvviPay</strong> → toca <strong>Editar</strong> si hace falta.</li>
          <li>Busca y agrega la acción <strong>Obtener contenido de URL</strong>.</li>
          <li>Pega el <strong>enlace rápido de conexión</strong> que te mostró el modal al generar el enlace (termina en <code className="font-mono font-bold">&amp;type=connection&amp;device_name=iPhone%20Caja</code>). Puedes cambiar <code className="font-mono font-bold">iPhone%20Caja</code> por el nombre del teléfono.</li>
          <li>Cambia <strong>Método</strong> a <strong>POST</strong>. No hace falta agregar ningún campo en <strong>Solicitar cuerpo</strong>.</li>
          <li>Toca <strong>▶ Ejecutar</strong>. La respuesta debe incluir <code className="font-mono font-bold">"event": "connection.ready"</code> y <code className="font-mono font-bold">"connected": true</code>. El iPhone aparecerá arriba en «iPhones vinculados».</li>
        </ol>
        <Accordion title="Opción alternativa: enviar la señal con cuerpo JSON">
          <div className="space-y-3">
            <p className="text-[11.5px] leading-relaxed text-[#526E85]">
              Si prefieres usar el enlace base (sin <code className="font-mono font-bold">type</code> ni <code className="font-mono font-bold">device_name</code> en la URL),
              en <strong>Solicitar cuerpo</strong> elige <strong>JSON</strong> y crea estos campos en minúscula, <strong>sin comillas y sin espacios al final</strong>:
            </p>
            <FieldTable
              rows={[
                { field: "type", value: "connection", required: "obligatorio" },
                { field: "device_name", value: "iPhone Caja", required: "obligatorio", note: "Escribe un nombre que identifique el teléfono del negocio." },
              ]}
            />
            <CopyableCode label="JSON · señal de conexión" code={connectionJson} tone="light" />
          </div>
        </Accordion>
      </StepCard>

      <StepCard
        number={3}
        title="Automatización para notificaciones (1 sola para Nequi, Daviplata y Bancolombia)"
        subtitle="Puedes vigilar las 3 apps en una sola automatización: NuvviPay detecta automáticamente cuál envió el aviso."
      >
        <ol className="list-decimal space-y-1.5 pl-4">
          <li>Abre <strong>Atajos</strong> → pestaña <strong>Biblioteca</strong> → <strong>Automatización</strong> → toca <strong>+</strong>. Si aparece «Describir un atajo», toca <strong>Editar</strong>.</li>
          <li>Toca <strong>Automatización</strong> → <strong>Notificación</strong>. El activador dirá «Cuando reciba una notificación de…».</li>
          <li>Toca <strong>App</strong> y selecciona las 3 juntas: <strong>Nequi Colombia</strong>, <strong>Mi Bancolombia</strong> y <strong>DaviPlata</strong>.</li>
          <li>Opcional: <strong>Añadir filtro</strong> por texto (por ejemplo Cuerpo contiene <code className="font-mono font-bold">Recibiste</code>). Para capturar todo, no agregues filtros; los filtros muy estrictos pueden descartar avisos.</li>
          <li>Toca la <strong>flecha ›</strong> del activador (no la ×): activa <strong>Automatización</strong> y desactiva <strong>Confirmar antes de ejecutar</strong>.</li>
          <li>Toca <strong>ⓘ</strong> → <strong>Privacidad</strong> → activa <strong>Permitir ejecución con el iPhone bloqueado</strong>.</li>
          <li>Debajo del activador agrega <strong>Obtener contenido de URL</strong>, pega el <strong>enlace unificado de notificaciones</strong> (o el enlace base con <code className="font-mono font-bold">?token=...</code>) y cambia <strong>Método</strong> a <strong>POST</strong>.</li>
          <li>En <strong>Solicitar cuerpo</strong> elige <strong>JSON</strong> y agrega los campos de la tabla. En <code className="font-mono font-bold">source</code> asigna directamente <strong>Notificación → App</strong>: NuvviPay entiende automáticamente <em>Nequi Colombia</em>, <em>Mi Bancolombia</em> y <em>DaviPlata</em> (y si llega vacío, lo detecta del texto o título).</li>
          <li>Vuelve atrás para guardar y comprueba en Biblioteca → Automatización que quedó <strong>activada</strong>.</li>
        </ol>
        <FieldTable
          rows={[
            { field: "type", value: "notification", required: "obligatorio", note: "También acepta «notificacion»." },
            { field: "device_name", value: "iPhone Caja", required: "obligatorio", note: "Nombre fijo del iPhone o variable «Nombre del dispositivo»." },
            { field: "text", value: "Notificación → Cuerpo", required: "obligatorio", note: "Texto completo del aviso; de aquí NuvviPay extrae el monto y las palabras de ingreso." },
            { field: "source", value: "Notificación → App", required: "recomendado", note: "Detecta automáticamente Nequi Colombia, Mi Bancolombia, DaviPlata o sus identificadores de app. Si llega vacío o desconocido, analiza el texto." },
            { field: "title", value: "Notificación → Título", required: "recomendado", note: "Ayuda a identificar el remitente o el banco." },
            { field: "sender", value: "Notificación → Remitente", required: "opcional", note: "Puede llegar vacío en algunas apps; NuvviPay también intenta extraer el remitente del texto." },
          ]}
        />
        <Accordion title="Alternativas: enlace sin JSON o 1 automatización por app">
          <div className="space-y-3">
            <p className="text-[11.5px] leading-relaxed text-[#526E85]">
              Si prefieres no armar ningún JSON, crea 1 automatización por cada app con su enlace rápido y en <strong>Solicitar cuerpo</strong> elige <strong>Archivo → Notificación → Cuerpo</strong>. El texto del pago viaja siempre dentro del cuerpo HTTPS, nunca en la URL.
            </p>
            <CopyableCode label="JSON · una sola automatización para las 3 apps" code={notificationJson} tone="light" />
          </div>
        </Accordion>
      </StepCard>

      <StepCard
        number={4}
        title="Automatización para SMS y mensajes de texto"
        subtitle="Forma rápida: URL de SMS + Entrada de atajo directo en el cuerpo."
      >
        <ol className="list-decimal space-y-1.5 pl-4">
          <li>Abre <strong>Atajos</strong> → <strong>Biblioteca</strong> → <strong>Automatización</strong> → <strong>+</strong> → si hace falta toca <strong>Editar</strong>.</li>
          <li>Toca <strong>Automatización</strong> → <strong>Mensaje</strong>.</li>
          <li>Cambia <strong>Remitente</strong> por <strong>Mensaje</strong> y escribe una palabra clave que contengan los SMS que quieres capturar: <code className="font-mono font-bold">Recibiste</code>, <code className="font-mono font-bold">Bancolombia</code>, <code className="font-mono font-bold">Daviplata</code>, <code className="font-mono font-bold">Nequi</code>, <code className="font-mono font-bold">abono</code> o <code className="font-mono font-bold">transferencia</code>. Un solo espacio <code className="font-mono font-bold">" "</code> captura casi cualquier SMS con espacios.</li>
          <li>Toca la <strong>flecha ›</strong> del activador: <strong>Automatización</strong> activada y <strong>Confirmar antes de ejecutar</strong> desactivado.</li>
          <li>Toca <strong>ⓘ</strong> → <strong>Privacidad</strong> → activa <strong>Permitir ejecución con el iPhone bloqueado</strong>.</li>
          <li>Agrega <strong>Obtener contenido de URL</strong> con el <strong>enlace rápido de SMS</strong>, método <strong>POST</strong>, y en <strong>Solicitar cuerpo</strong> elige <strong>Archivo</strong> → selecciona la variable <strong>Entrada de atajo</strong>.</li>
          <li>Guarda y verifica que la automatización quede activada.</li>
        </ol>
        <Accordion title="Opción alternativa: enviar el SMS con cuerpo JSON">
          <div className="space-y-3">
            <FieldTable
              rows={[
                { field: "type", value: "sms", required: "obligatorio" },
                { field: "device_name", value: "iPhone Caja", required: "obligatorio" },
                { field: "text", value: "Entrada de atajo", required: "obligatorio", note: "Texto completo del SMS." },
                { field: "source", value: "auto", required: "recomendado", note: "Usa auto si el SMS menciona el banco. Si el filtro es exclusivo de un banco, puedes fijar nequi, daviplata o bancolombia." },
                { field: "sender", value: "Entrada de atajo → Remitente", required: "opcional", note: "Solo si tu versión de Atajos ofrece esta propiedad para el mensaje." },
              ]}
            />
            <CopyableCode label="JSON · SMS" code={smsJson} tone="light" />
          </div>
        </Accordion>
      </StepCard>

      <StepCard number={5} title="Comprueba que está funcionando" subtitle="Revisa la respuesta y los movimientos.">
        <ul className="space-y-1.5">
          <li>• Ejecuta el atajo de conexión del paso 2 y verifica que arriba aparezca <strong>iPhone conectado</strong>.</li>
          <li>• Con la app del banco cerrada, envía una notificación o SMS de prueba desde otro teléfono.</li>
          <li>• Abre <strong>Movimientos</strong> en NuvviPay: debe aparecer el pago con medio, monto y remitente detectados.</li>
          <li>• La respuesta del webhook incluye <code className="font-mono font-bold">movement.amount_cop</code>, <code className="font-mono font-bold">movement.source</code>, <code className="font-mono font-bold">movement.sender_name</code> y <code className="font-mono font-bold">movement.raw_text</code>.</li>
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <CopyableCode
            label="Respuesta · pago detectado"
            code={`{
  "accepted": true,
  "event": "movement.created",
  "created": true,
  "movement": {
    "source": "nequi",
    "source_label": "Nequi",
    "amount_cop": 50000,
    "sender_name": "Juan Pérez"
  }
}`}
            tone="light"
          />
          <CopyableCode
            label="Respuesta · aviso ignorado"
            code={`{
  "accepted": true,
  "event": "ignored",
  "ignored": true,
  "reason": "Parece una salida o pago realizado, no un ingreso."
}`}
            tone="light"
          />
        </div>
      </StepCard>

      <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 sm:p-5">
        <p className="font-manrope text-sm font-extrabold text-[#102F4B]">Qué datos puede leer NuvviPay del iPhone</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[#6C8398]">
          En iOS 27 la variable <strong>Notificación</strong> entrega estas propiedades. Atajos no entrega fotos,
          adjuntos ni notificaciones antiguas.
        </p>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-[#EEF6FC]">
          <table className="w-full min-w-[620px] border-collapse text-left text-[11.5px]">
            <thead>
              <tr className="border-b border-[#EEF6FC] bg-[#F8FCFF] text-[10px] font-extrabold uppercase tracking-wider text-[#6C8398]">
                <th className="px-3 py-2.5">Propiedad iOS</th>
                <th className="px-3 py-2.5">Campo NuvviPay</th>
                <th className="px-3 py-2.5">Para qué sirve</th>
              </tr>
            </thead>
            <tbody className="text-[#39566F]">
              {[
                ["Título", "title", "Nombre del remitente, chat o banco. Ayuda a identificar la fuente."],
                ["Cuerpo", "text", "Texto del aviso. NuvviPay extrae monto, plataforma, palabras de ingreso y remitente."],
                ["Remitente", "sender", "Contacto o número que envía; puede llegar vacío en algunas apps."],
                ["App / Identificador del paquete", "source (fijo)", "En apps de terceros el nombre puede llegar vacío; por eso fijamos nequi, daviplata o bancolombia en cada automatización."],
                ["Fecha", "No se envía", "NuvviPay registra la hora de recepción del servidor para evitar errores de formato."],
                ["Subtítulo / Destinatarios / Contenido asociado", "No necesarios", "Atajos no entrega fotos ni archivos adjuntos."],
              ].map(([ios, field, use]) => (
                <tr key={ios} className="border-b border-[#F1F8FE] align-top last:border-b-0">
                  <td className="px-3 py-2.5 font-semibold text-[#102F4B]">{ios}</td>
                  <td className="px-3 py-2.5"><code className="font-mono text-[11px] font-bold text-[#246FC1]">{field}</code></td>
                  <td className="px-3 py-2.5">{use}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 rounded-xl border border-[#F5DFB0] bg-[#FFF8EA] p-3 text-[11px] leading-relaxed text-[#7D5508]">
          <strong>Limitaciones:</strong> no llegan fotos ni adjuntos; no se leen notificaciones anteriores; no se ejecuta
          con el iPhone apagado; las notificaciones con vista previa oculta llegan sin texto; las apps con «Requerir Face
          ID» nativo de iOS no se entregan a Atajos; tras reiniciar el iPhone hay que desbloquearlo una vez.
        </p>
      </div>

      <Accordion
        title="Solución de problemas frecuentes"
        subtitle="Si no llega la conexión, no se ejecuta la automatización o la respuesta es un error."
      >
        <div className="space-y-3 text-[11.5px] leading-relaxed text-[#526E85]">
          {[
            {
              q: "Error 400: «Envía type=\"connection\"… / texto de la notificación/mensaje (text)…»",
              a: "El cuerpo JSON llegó vacío, no se envió en modo JSON o los nombres de campo no coinciden. En el paso 2 (conexión) asegúrate de usar Solicitar cuerpo → JSON con type = connection y device_name = iPhone Caja (en minúscula, sin comillas ni espacios al final). En los pasos 3 y 4 agrega el campo text y asígnale Notificación → Cuerpo (notificaciones) o Entrada de atajo (SMS). Si la respuesta incluye received_keys, revisa esos nombres para detectar el campo mal escrito.",
            },
            {
              q: "Error 401: invalid_token",
              a: "El token no es correcto, fue revocado o el enlace no lo incluye y falta el encabezado X-NuvviPay-Key. Genera un enlace nuevo y actualiza la URL o el encabezado en todos los atajos.",
            },
            {
              q: "Error 403: subscription_required",
              a: "La suscripción de la empresa no está activa. Actívala en nuvvi.cloud → Mi suscripción.",
            },
            {
              q: "Respuesta 200 con ignored: true",
              a: "El aviso llegó pero NuvviPay no lo registró porque no es un ingreso: puede ser un egreso, un código de verificación, una promoción o un aviso de saldo. Revisa el campo reason de la respuesta.",
            },
            {
              q: "La automatización no se ejecuta",
              a: "Revisa: Automatización activada en la flecha › del activador; Confirmar antes de ejecutar desactivado; app correcta seleccionada; sin filtros demasiado estrictos; vistas previas activas; la app no tiene Requerir Face ID nativo; el iPhone no está en Concentración que retenga la notificación; la app no está abierta en pantalla.",
            },
            {
              q: "Llega el aviso pero sin texto o sin remitente",
              a: "Activa Configuración → Notificaciones → [app] → Mostrar previsualizaciones en Siempre o Al desbloquear. Algunas apps no entregan el remitente; el cuerpo suele bastar para detectar el pago.",
            },
            {
              q: "El iPhone no aparece vinculado",
              a: "Ejecuta primero el atajo de conexión del paso 2. Debe devolver connection.ready. Si responde 401, el token del enlace/encabezado no coincide.",
            },
          ].map((item) => (
            <Accordion key={item.q} title={item.q}>
              <p>{item.a}</p>
            </Accordion>
          ))}
        </div>
      </Accordion>
    </div>
  );
}

export function IosShortcutTab({
  companyId,
  canManage,
  devices,
}: {
  companyId: string;
  canManage: boolean;
  devices: NuvviPayDevice[];
}) {
  const queryClient = useQueryClient();
  const [revealOpen, setRevealOpen] = useState(false);
  const [reveal, setReveal] = useState<NuvviPayShortcutTokenResponse | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ["nuvvipay-shortcut", companyId],
    queryFn: () => nuvvipayApi.getShortcutStatus(companyId),
    refetchInterval: 15000,
    retry: 1,
  });

  const generateMutation = useMutation({
    mutationFn: () => nuvvipayApi.createShortcutToken(companyId),
    onSuccess: async (data) => {
      setReveal(data);
      setRevealOpen(true);
      await queryClient.invalidateQueries({ queryKey: ["nuvvipay-shortcut", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["nuvvipay-context", companyId] });
    },
    onError: () => inventoryToast.error("No se pudo generar el enlace de conexión para iPhone."),
  });

  const revokeMutation = useMutation({
    mutationFn: () => nuvvipayApi.revokeShortcutToken(companyId),
    onSuccess: async () => {
      setReveal(null);
      await queryClient.invalidateQueries({ queryKey: ["nuvvipay-shortcut", companyId] });
      inventoryToast.success("Token de iPhone revocado", "Los Atajos existentes dejarán de enviar eventos.");
    },
    onError: () => inventoryToast.error("No se pudo revocar el token de iPhone."),
  });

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

  const status = statusQuery.data;
  const iosDevices = status?.ios_devices?.length
    ? status.ios_devices
    : devices.filter((device) => device.platform === "ios");
  const configured = Boolean(status?.configured);
  const connected = Boolean(status?.connected) || iosDevices.some((device) => device.is_online);
  const ingestUrl = status?.ingest_url || `${env.API_BASE_URL.replace(/\/+$/, "")}/api/nuvvipay/shortcuts/ingest/`;

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EEF6FC] pb-4">
          <div className="flex items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#0B2944] to-[#246FC1] text-white shadow-sm">
              <Smartphone size={22} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">Conexión iPhone por Atajos</h2>
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold",
                    connected
                      ? "border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68]"
                      : configured
                        ? "border-[#F5D487] bg-[#FFF8E6] text-[#946200]"
                        : "border-[#D9ECFA] bg-[#F8FCFF] text-[#6C8398]",
                  )}
                >
                  {connected ? "iPhone conectado" : configured ? "Esperando señal del iPhone" : "Sin configurar"}
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#526E85]">
                Sigue el paso a paso de abajo para que el iPhone envíe una señal de conexión y las notificaciones o SMS
                de Nequi, Daviplata, Bancolombia y Mensajes. NuvviPay identifica automáticamente el medio, el monto y el
                remitente, y registra solo los ingresos recibidos.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManage && !configured && (
              <button
                type="button"
                disabled={generateMutation.isPending || statusQuery.isLoading}
                onClick={() => generateMutation.mutate()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white shadow-[0_8px_20px_rgba(36,111,193,0.22)] transition hover:bg-[#1B59A1] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
              >
                {generateMutation.isPending ? <RefreshCw size={14} className="animate-spin" /> : <Smartphone size={14} />}
                Generar enlace de conexión
              </button>
            )}
            {canManage && configured && (
              <>
                <button
                  type="button"
                  disabled={generateMutation.isPending || revokeMutation.isPending}
                  onClick={() => generateMutation.mutate()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#102F4B] transition hover:bg-[#F1F8FF] disabled:opacity-50"
                >
                  {generateMutation.isPending ? <RefreshCw size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  Regenerar enlace
                </button>
                <button
                  type="button"
                  disabled={revokeMutation.isPending || generateMutation.isPending}
                  onClick={() => revokeMutation.mutate()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#F8B4B4] bg-[#FEF2F2] px-3.5 py-2 text-xs font-bold text-[#B91C1C] transition hover:bg-[#FDE8E8] disabled:opacity-50"
                >
                  {revokeMutation.isPending ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  Revocar token
                </button>
              </>
            )}
          </div>
        </div>

        {!canManage && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#F5DFB0] bg-[#FFF8EA] p-3.5 text-xs text-[#7D5508]">
            <Lock size={15} className="mt-0.5 shrink-0" />
            <span>Solo el propietario o administrador principal puede generar o revocar la conexión iPhone.</span>
          </div>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
            <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#6C8398]">Estado de la conexión</p>
            {statusQuery.isLoading ? (
              <div className="mt-3 h-5 w-40 animate-pulse rounded-lg bg-[#E6F1FA]" />
            ) : (
              <>
                <p className="mt-2 font-manrope text-sm font-extrabold text-[#102F4B]">
                  {connected ? "iPhone conectado y enviando en tiempo real" : configured ? "Enlace listo: ejecuta el atajo de conexión en el iPhone" : "Genera el enlace para conectar el iPhone"}
                </p>
                {configured && (
                  <p className="mt-1 text-[11.5px] text-[#526E85]">
                    Token: <code className="font-mono font-bold text-[#102F4B]">{status?.token_masked}</code>
                    {status?.created_at ? ` · Creado ${formatNuvviPayDate(status.created_at)}` : ""}
                    {status?.last_used_at ? ` · Última señal ${relativeTime(status.last_used_at)}` : ""}
                  </p>
                )}
                <div className="mt-3 rounded-xl border border-[#D9ECFA] bg-white p-3">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#6C8398]">Webhook de ingesta</p>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold text-[#246FC1]">{ingestUrl}</code>
                    <button
                      type="button"
                      onClick={() => void copyText(ingestUrl, "base-url", "URL del webhook copiada.")}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                    >
                      {copied === "base-url" ? <Check size={12} /> : <Copy size={12} />}
                      Copiar
                    </button>
                  </div>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-[#6C8398]">
                    El enlace con el que se conecta el iPhone incluye el token. También puedes usar esta URL y agregar el
                    encabezado <code className="font-mono font-bold">X-NuvviPay-Key</code> con tu token.
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#6C8398]">iPhones vinculados</p>
            {iosDevices.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-[#6C8398]">
                Aún no hay un iPhone vinculado. Genera el enlace y ejecuta el atajo de conexión del paso 2; aparecerá
                aquí con su nombre y estado en línea.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {iosDevices.map((device) => (
                  <div key={device.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#EEF6FC] bg-[#FBFDFF] p-3">
                    <div className="min-w-0">
                      <p className="truncate font-manrope text-xs font-extrabold text-[#102F4B]">{device.name || "iPhone"}</p>
                      <p className="mt-0.5 text-[10.5px] text-[#6C8398]">
                        {device.platform_label || "iOS"} {device.app_version ? `· ${device.app_version}` : ""} · {relativeTime(device.last_seen_at)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                        device.is_online ? "bg-[#D8F5EB] text-[#178C68]" : "bg-[#EEF6FC] text-[#6C8398]",
                      )}
                    >
                      {device.is_online ? "En línea" : "Desconectado"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#EEF6FC] pb-4">
          <div>
            <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">Guía paso a paso para configurar Atajos</h2>
            <p className="mt-0.5 text-xs text-[#6C8398]">
              Sigue los pasos en orden. Incluye los nombres exactos de las acciones y propiedades de Atajos en iOS 27.
            </p>
          </div>
          <span className="hidden h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#EDF8FF] text-[#246FC1] ring-1 ring-[#D9ECFA] sm:grid">
            <ShieldCheck size={20} />
          </span>
        </div>
        <div className="mt-4">
          <IosShortcutGuideSections />
        </div>
      </section>

      <Modal
        open={revealOpen && Boolean(reveal)}
        onClose={() => setRevealOpen(false)}
        title="Conexión iPhone lista"
        description="Copia el enlace y configúralo en Atajos. Por seguridad el token no se mostrará completo de nuevo."
        icon={<Smartphone size={20} />}
        size="lg"
        busy={false}
        footer={
          <button
            type="button"
            onClick={() => setRevealOpen(false)}
            className="inline-flex min-h-10 items-center rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1B59A1]"
          >
            Listo, ya copié los enlaces
          </button>
        }
      >
        {reveal && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#A7E6D1] bg-[#EBFBF5] p-4">
              <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#178C68]">1. Enlace rápido de conexión (POST · sin campos)</p>
              <p className="mt-1 text-[11px] text-[#39566F]">
                Pégalo en <strong>Obtener contenido de URL</strong>, pon <strong>Método: POST</strong> y ejecuta. No necesitas agregar campos en el cuerpo.
              </p>
              <code className="mt-2 block break-all rounded-xl bg-white p-3 font-mono text-[10.5px] font-bold text-[#102F4B] ring-1 ring-[#A7E6D1]">
                {reveal.connection_webhook_url || `${reveal.webhook_url}&type=connection&device_name=iPhone%20Caja`}
              </code>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    reveal.connection_webhook_url || `${reveal.webhook_url}&type=connection&device_name=iPhone%20Caja`,
                    "connection-url",
                    "Enlace rápido de conexión copiado.",
                  )
                }
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#A7E6D1] bg-white px-3 py-2 text-[11px] font-bold text-[#178C68] hover:bg-[#F4FFFB]"
              >
                {copied === "connection-url" ? <Check size={13} /> : <Copy size={13} />}
                {copied === "connection-url" ? "Copiado" : "Copiar enlace de conexión"}
              </button>
            </div>

            <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
              <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#246FC1]">2. Enlace unificado (1 automatización para las 3 apps)</p>
              <p className="mt-1 text-[11px] text-[#526E85]">
                Selecciona <strong>Nequi Colombia</strong>, <strong>Mi Bancolombia</strong> y <strong>DaviPlata</strong> juntas en una sola automatización y envía <code className="font-mono font-bold">source = Notificación → App</code> (NuvviPay detecta la app automáticamente).
              </p>
              <div className="mt-2 rounded-xl border border-[#D9ECFA] bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-[#102F4B]">Todas las apps (auto-detección)</span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        reveal.unified_notification_webhook_url || `${reveal.webhook_url}&type=notification&source=auto&device_name=iPhone%20Caja`,
                        "quick-unified",
                        "Enlace unificado copiado.",
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2 py-1 text-[10px] font-bold text-[#246FC1] hover:bg-[#F8FCFF]"
                  >
                    {copied === "quick-unified" ? <Check size={12} /> : <Copy size={12} />}
                    {copied === "quick-unified" ? "Copiado" : "Copiar"}
                  </button>
                </div>
                <code className="mt-1.5 block break-all font-mono text-[10px] text-[#526E85]">
                  {reveal.unified_notification_webhook_url || `${reveal.webhook_url}&type=notification&source=auto&device_name=iPhone%20Caja`}
                </code>
              </div>

              <p className="mt-3 text-[10.5px] font-extrabold uppercase tracking-wider text-[#6C8398]">O enlaces individuales por app (cuerpo = solo el texto)</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {[
                  {
                    key: "nequi",
                    label: "Nequi (notificación)",
                    url: reveal.notification_webhook_urls?.nequi || `${reveal.webhook_url}&type=notification&source=nequi&device_name=iPhone%20Caja`,
                  },
                  {
                    key: "daviplata",
                    label: "Daviplata (notificación)",
                    url: reveal.notification_webhook_urls?.daviplata || `${reveal.webhook_url}&type=notification&source=daviplata&device_name=iPhone%20Caja`,
                  },
                  {
                    key: "bancolombia",
                    label: "Bancolombia (notificación)",
                    url: reveal.notification_webhook_urls?.bancolombia || `${reveal.webhook_url}&type=notification&source=bancolombia&device_name=iPhone%20Caja`,
                  },
                  {
                    key: "sms",
                    label: "SMS / Mensajes",
                    url: reveal.sms_webhook_url || `${reveal.webhook_url}&type=sms&source=auto&device_name=iPhone%20Caja`,
                  },
                ].map((item) => (
                  <div key={item.key} className="rounded-xl border border-[#D9ECFA] bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[11px] font-extrabold text-[#102F4B]">
                        {item.key !== "sms" && <NuvviPaySourceBadge source={item.key} size="sm" className="h-5 px-1.5" />}
                        <span>{item.key === "sms" ? item.label : "Notificación"}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyText(item.url, `quick-${item.key}`, `Enlace de ${item.label} copiado.`)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                      >
                        {copied === `quick-${item.key}` ? <Check size={12} /> : <Copy size={12} />}
                        {copied === `quick-${item.key}` ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                    <code className="mt-1.5 block truncate font-mono text-[10px] text-[#526E85]">{item.url}</code>
                  </div>
                ))}
              </div>
            </div>

            <Accordion title="Avanzado: enlace base, token y ejemplos JSON">
              <div className="space-y-3">
                <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6C8398]">Enlace webhook base (POST)</p>
                  <code className="mt-1 block break-all rounded-lg bg-white p-2.5 font-mono text-[10.5px] font-bold text-[#102F4B] ring-1 ring-[#D9ECFA]">
                    {reveal.webhook_url}
                  </code>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyText(reveal.webhook_url, "webhook-url", "Enlace webhook base copiado.")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1.5 text-[10.5px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                    >
                      {copied === "webhook-url" ? <Check size={12} /> : <Copy size={12} />}
                      {copied === "webhook-url" ? "Copiado" : "Copiar enlace base"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyText(reveal.token, "token", "Token copiado.")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1.5 text-[10.5px] font-bold text-[#246FC1] hover:bg-[#F8FCFF]"
                    >
                      {copied === "token" ? <Check size={12} /> : <Copy size={12} />}
                      {copied === "token" ? "Copiado" : "Copiar token"}
                    </button>
                  </div>
                  <p className="mt-2 text-[10.5px] text-[#526E85]">
                    Encabezado opcional:{" "}
                    <code className="font-mono font-bold text-[#102F4B]">{reveal.header_name}: {reveal.token}</code>
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <CopyableCode label="JSON · conexión" code={connectionJson} tone="light" />
                  <CopyableCode label="JSON · notificación" code={notificationJson} tone="light" />
                </div>
              </div>
            </Accordion>

            <div className="flex items-start gap-2 rounded-2xl border border-[#F5DFB0] bg-[#FFF8EA] p-3 text-[11px] leading-relaxed text-[#7D5508]">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>
                Guarda los enlaces en tus Atajos antes de cerrar esta ventana. Si los pierdes, genera un enlace nuevo y
                actualiza la URL en los atajos existentes.
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
