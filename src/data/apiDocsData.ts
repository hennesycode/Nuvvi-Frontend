export type HttpMethod = "GET" | "POST" | "DELETE" | "PATCH";

export interface DocParam {
  name: string;
  type: string;
  required: boolean;
  description: string;
}

export interface DocPageItem {
  id: string;
  group: string;
  title: string;
  method?: HttpMethod;
  path?: string;
  summary: string;
  description: string;
  headers?: DocParam[];
  params?: DocParam[];
  bodyParams?: DocParam[];
  curlExample?: string;
  jsExample?: string;
  pythonExample?: string;
  responseStatus?: string;
  responseExample?: string;
  notes?: string[];
  sections?: Array<{ id: string; label: string }>;
}

export interface DocSidebarGroup {
  id: string;
  label: string;
  collapsible?: boolean;
  items: string[];
}

export const API_BASE_URL = "https://api.nuvvi.cloud";

export const DOC_GROUPS: DocSidebarGroup[] = [
  {
    id: "general",
    label: "General",
    collapsible: false,
    items: ["indice", "colecciones", "limites", "respuestas"],
  },
  {
    id: "autenticacion",
    label: "Autenticación",
    collapsible: true,
    items: ["auth-intro", "auth-headers", "auth-gestion"],
  },
  {
    id: "maestros",
    label: "Catálogos y Maestros",
    collapsible: true,
    items: ["catalogs-get", "customers-list", "customers-create", "products-list", "products-create"],
  },
  {
    id: "facturas",
    label: "Facturas",
    collapsible: true,
    items: [
      "invoices-fields",
      "invoices-create",
      "invoices-list",
      "invoices-get",
      "invoices-prepare",
      "invoices-issue",
      "invoices-reconcile",
      "invoices-download",
    ],
  },
  {
    id: "notas",
    label: "Notas Crédito y Débito",
    collapsible: true,
    items: ["notes-create", "notes-list", "notes-get", "notes-issue", "notes-reconcile", "notes-download"],
  },
  {
    id: "radian",
    label: "RADIAN",
    collapsible: true,
    items: ["radian-list", "radian-sync", "radian-event", "radian-tacit"],
  },
  {
    id: "webhooks",
    label: "Webhooks",
    collapsible: true,
    items: ["webhooks-intro", "webhooks-signature", "webhooks-events"],
  },
];

export const DOC_PAGES: Record<string, DocPageItem> = {
  indice: {
    id: "indice",
    group: "General",
    title: "Introducción a Nuvvi API",
    summary: "Documentación oficial para integrar facturación electrónica DIAN, notas, RADIAN y webhooks en tiempo real.",
    description:
      "La API de Nuvvi está diseñada para facilitar la integración de soluciones de facturación electrónica en Colombia. Proporciona a los desarrolladores herramientas seguras para gestionar clientes, productos, impuestos, emitir facturas electrónicas, notas crédito/débito y eventos RADIAN cumpliendo con la normativa vigente de la DIAN.",
    sections: [
      { id: "sinopsis", label: "Sinopsis" },
      { id: "accesos", label: "Accesos rápidos" },
    ],
  },
  colecciones: {
    id: "colecciones",
    group: "General",
    title: "Colecciones",
    summary: "Descarga la colección oficial de Nuvvi API v1 lista para Postman, Bruno o Insomnia.",
    description:
      "Importa nuestra colección preconfigurada con variables de entorno ({{base_url}}, {{public_key}}, {{secret_key}}) para probar todos los endpoints de catálogos, clientes, productos, facturación electrónica, notas y RADIAN en minutos.",
    sections: [
      { id: "sinopsis", label: "Colección Postman v2.1" },
      { id: "variables", label: "Variables recomendadas" },
    ],
    notes: [
      "Configura base_url = https://api.nuvvi.cloud (o tu entorno de pruebas).",
      "Genera tu par API Key Public y API Key Secret desde Configuración > Conecta tu software en el portal Nuvvi.",
    ],
  },
  limites: {
    id: "limites",
    group: "General",
    title: "Límite de request",
    summary: "Políticas de tasa de peticiones, concurrencia e idempotencia segura para emisión electrónica.",
    description:
      "Nuvvi aplica controles de tasa y concurrencia para proteger la estabilidad de tu operación y garantizar que ningún documento electrónico se emita por duplicado.",
    sections: [
      { id: "sinopsis", label: "Límites de tasa" },
      { id: "idempotencia", label: "Idempotencia y reintentos" },
    ],
    notes: [
      "Límite estándar recomendado: hasta 60 peticiones por minuto por empresa en operaciones de lectura y 30 emisiones por minuto.",
      "Envía siempre un UUID v4 único en el campo client_uuid al crear facturas para garantizar idempotencia ante reintentos de red.",
      "Ante un timeout o error 409/500/503 durante emisión, nunca generes una factura nueva con otro consecutivo: consulta primero /reconcile/.",
    ],
  },
  respuestas: {
    id: "respuestas",
    group: "General",
    title: "Respuestas del API",
    summary: "Estructura estándar de respuestas exitosas y códigos de error HTTP retornados por Nuvvi API.",
    description:
      "Todas las respuestas de Nuvvi API se entregan en formato JSON (UTF-8) con códigos HTTP semánticos para facilitar el manejo de errores en tu integración.",
    sections: [
      { id: "sinopsis", label: "Estructura estándar" },
      { id: "codigos", label: "Códigos HTTP" },
    ],
    responseStatus: "402 Payment Required (Cupo agotado)",
    responseExample: `{
  "detail": "El cupo de documentos está agotado.",
  "code": "quota_exhausted",
  "quota_exhausted": true,
  "quota_info": {
    "total_documents": 100,
    "consumed_documents": 100,
    "committed_documents": 0,
    "available_documents": 0,
    "document_type": "Factura electrónica"
  }
}`,
    notes: [
      "200 OK / 201 Created: Operación completada correctamente.",
      "202 Accepted: Emisión electrónica encolada o en validación DIAN.",
      "400 Bad Request / 422 Unprocessable Entity: Error de validación en campos o reglas fiscales.",
      "401 Unauthorized: API Key Public o Secret inválida, ausente o desactivada.",
      "402 Payment Required: Cupo de documentos electrónicos agotado o no vigente.",
      "409 Conflict: Operación en curso o conflicto de estado/consecutivo.",
      "500 / 503: Error temporal del servicio o respuesta incierta; usa /reconcile/ antes de reintentar.",
    ],
  },
  "auth-intro": {
    id: "auth-intro",
    group: "Autenticación",
    title: "Introducción a la autenticación",
    summary: "Modelo de seguridad de doble clave (API Key Public + API Key Secret) sin vencimiento.",
    description:
      "Nuvvi autentica integraciones servidor-a-servidor mediante un par de credenciales criptográficas permanentes por empresa: una clave pública (API Key Public) que identifica la integración y una clave privada cifrada (API Key Secret) que autoriza las peticiones.",
    sections: [
      { id: "sinopsis", label: "Modelo de doble clave" },
      { id: "seguridad", label: "Buenas prácticas" },
    ],
    notes: [
      "La API Key Secret se muestra una única vez al momento de generarla o rotarla.",
      "Nunca expongas tu API Key Secret en aplicaciones frontend, repositorios públicos o código móvil.",
      "Las claves tienen vigencia permanente hasta que las apagues, revoques o elimines desde el portal.",
    ],
  },
  "auth-headers": {
    id: "auth-headers",
    group: "Autenticación",
    title: "Autenticación por cabeceras",
    summary: "Cómo enviar tus credenciales en cada petición HTTP hacia /api/v1/.",
    description:
      "Puedes autenticarte enviando las cabeceras dedicadas X-API-Public-Key y X-API-Secret-Key, o mediante la cabecera estándar Authorization: ApiKey <public>:<secret>.",
    headers: [
      { name: "X-API-Public-Key", type: "string", required: true, description: "Clave pública de la conexión (prefijo nvv_pub_...)." },
      { name: "X-API-Secret-Key", type: "string", required: true, description: "Clave secreta privada (prefijo nvv_sec_...)." },
      { name: "Content-Type", type: "string", required: true, description: "application/json" },
      { name: "Accept", type: "string", required: true, description: "application/json" },
    ],
    curlExample: `curl -X GET "${API_BASE_URL}/api/v1/catalogs/" \\
  -H "X-API-Public-Key: nvv_pub_xxxxxxxxxxxxxxxx" \\
  -H "X-API-Secret-Key: nvv_sec_xxxxxxxxxxxxxxxx" \\
  -H "Accept: application/json"`,
    jsExample: `const response = await fetch("${API_BASE_URL}/api/v1/catalogs/", {
  headers: {
    "X-API-Public-Key": process.env.NUVVI_PUBLIC_KEY,
    "X-API-Secret-Key": process.env.NUVVI_SECRET_KEY,
    "Accept": "application/json",
  },
});
const data = await response.json();`,
    pythonExample: `import os, requests

res = requests.get(
    "${API_BASE_URL}/api/v1/catalogs/",
    headers={
        "X-API-Public-Key": os.environ["NUVVI_PUBLIC_KEY"],
        "X-API-Secret-Key": os.environ["NUVVI_SECRET_KEY"],
        "Accept": "application/json",
    },
    timeout=15,
)
print(res.json())`,
  },
  "auth-gestion": {
    id: "auth-gestion",
    group: "Autenticación",
    title: "Gestión y rotación de claves",
    summary: "Encendido rápido, revocación, restablecimiento y eliminación desde el portal Nuvvi.",
    description:
      "Desde Configuración > Sección 2: Conecta tu software, el administrador principal puede crear múltiples conexiones API, encender o apagar una clave al instante, revocarla si sospecha compromiso o generar una nueva clave secreta sin perder la configuración de la empresa.",
    sections: [{ id: "sinopsis", label: "Ciclo de vida" }],
  },
  "catalogs-get": {
    id: "catalogs-get",
    group: "Catálogos y Maestros",
    title: "Obtener catálogos DIAN y empresa",
    method: "GET",
    path: "/api/v1/catalogs/",
    summary: "Retorna todos los catálogos fiscales, unidades, resoluciones activas, motivos de notas, eventos RADIAN y cupo disponible.",
    description:
      "Consulta en una sola llamada todos los identificadores requeridos para construir clientes, productos, facturas, notas y eventos RADIAN válidos ante la DIAN.",
    curlExample: `curl -X GET "${API_BASE_URL}/api/v1/catalogs/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{
  "company": {
    "id": "uuid-empresa",
    "legal_name": "MI EMPRESA SAS",
    "nit": "900123456",
    "environment": "production"
  },
  "quota": {
    "total_documents": 500,
    "consumed_documents": 120,
    "available_documents": 380,
    "has_active_quota": true
  },
  "units": [{ "id": 1, "code": "NIU", "name": "Unidad" }],
  "numbering_ranges": [{ "id": "res-1", "resolution_number": "18760000001", "prefix": "FEV" }],
  "note_catalogs": { "credit_reasons": [], "debit_reasons": [] },
  "radian_events": [{ "code": "030", "label": "Acuse de recibo de factura electrónica" }]
}`,
  },
  "customers-list": {
    id: "customers-list",
    group: "Catálogos y Maestros",
    title: "Listar clientes",
    method: "GET",
    path: "/api/v1/customers/",
    summary: "Lista o busca adquirientes registrados en la empresa.",
    description: "Permite buscar clientes por nombre, razón social, NIT/cédula o correo electrónico usando el parámetro ?search=.",
    params: [{ name: "search", type: "string", required: false, description: "Filtro por nombre, NIT/cédula o correo." }],
    curlExample: `curl -X GET "${API_BASE_URL}/api/v1/customers/?search=900555" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{
  "results": [
    {
      "id": "6f8a9c12-...",
      "company_name": "Cliente Externo SAS",
      "dni": "900555444",
      "verification_digit": "1",
      "email": "cliente@externo.com"
    }
  ]
}`,
  },
  "customers-create": {
    id: "customers-create",
    group: "Catálogos y Maestros",
    title: "Crear cliente",
    method: "POST",
    path: "/api/v1/customers/",
    summary: "Registra un adquiriente con validación de NIT/DV (Módulo 11) y catálogos DIAN.",
    description: "Crea un cliente comercial en Nuvvi para reutilizarlo en facturas electrónicas mediante su customer_id.",
    bodyParams: [
      { name: "company_name", type: "string", required: true, description: "Razón social o nombre completo." },
      { name: "dni", type: "string", required: true, description: "Número de documento sin puntos ni dígito de verificación." },
      { name: "identity_document_id", type: "string", required: true, description: "ID del tipo de documento (catálogo DIAN)." },
      { name: "type_organization_id", type: "string", required: true, description: "1 = Jurídica, 2 = Natural." },
      { name: "tax_regime_id", type: "string", required: true, description: "ID régimen tributario." },
      { name: "tax_level_id", type: "string", required: true, description: "ID responsabilidad fiscal." },
      { name: "country_id", type: "string", required: true, description: "ID país (45 = Colombia)." },
      { name: "department_id", type: "string", required: true, description: "ID departamento." },
      { name: "city_id", type: "string", required: true, description: "ID municipio." },
      { name: "email", type: "string", required: true, description: "Correo electrónico para envío del documento." },
    ],
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/customers/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "company_name": "Cliente Externo SAS",
    "dni": "900555444",
    "identity_document_id": "6",
    "type_organization_id": "1",
    "tax_regime_id": "1",
    "tax_level_id": "5",
    "country_id": "45",
    "department_id": "11",
    "city_id": "149",
    "email": "facturacion@cliente.com",
    "address": "Cra 7 # 10-20",
    "mobile": "3009998877"
  }'`,
    responseStatus: "201 Created",
    responseExample: `{
  "id": "6f8a9c12-...",
  "company_name": "Cliente Externo SAS",
  "dni": "900555444",
  "verification_digit": "1"
}`,
  },
  "products-list": {
    id: "products-list",
    group: "Catálogos y Maestros",
    title: "Listar productos",
    method: "GET",
    path: "/api/v1/products/",
    summary: "Consulta productos/variantes activos con precios, impuestos y existencias.",
    description: "Devuelve el catálogo de variantes disponibles para facturar con su variant_id, precio base, precio final, impuestos y stock disponible.",
    params: [{ name: "search", type: "string", required: false, description: "Buscar por nombre, SKU o código de barras." }],
    curlExample: `curl -X GET "${API_BASE_URL}/api/v1/products/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{
  "results": [
    {
      "variant_id": 42,
      "name": "Suscripción Software Anual",
      "sku": "SOFT-ANUAL-01",
      "base_price": "100000.0000",
      "final_price": "119000.0000",
      "taxes": [{ "tax_id": "1", "code": "01", "name": "IVA 19%", "rate": "19.0000" }]
    }
  ]
}`,
  },
  "products-create": {
    id: "products-create",
    group: "Catálogos y Maestros",
    title: "Crear producto e impuestos",
    method: "POST",
    path: "/api/v1/products/",
    summary: "Registra un producto con SKU, precio unitario, unidad de medida e impuestos (IVA/INC).",
    description: "Permite sincronizar productos desde tu sistema hacia Nuvvi calculando automáticamente la base e impuestos con precisión decimal.",
    bodyParams: [
      { name: "name", type: "string", required: true, description: "Nombre del producto o servicio." },
      { name: "sku", type: "string", required: true, description: "Código único SKU por empresa." },
      { name: "base_price", type: "string", required: true, description: "Precio unitario decimal." },
      { name: "unit_code", type: "string", required: false, description: "Código de unidad DIAN (ej. NIU)." },
      { name: "tax_behavior", type: "string", required: false, description: "taxed | exempt | excluded (por defecto taxed)." },
      { name: "price_includes_tax", type: "boolean", required: false, description: "Indica si base_price ya incluye IVA." },
      { name: "taxes", type: "array", required: false, description: "Lista de impuestos [{ tax_id, code, name, rate }]." },
    ],
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/products/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Suscripción Software Anual",
    "sku": "SOFT-ANUAL-01",
    "base_price": "100000.00",
    "unit_code": "NIU",
    "tax_behavior": "taxed",
    "taxes": [{ "tax_id": "1", "code": "01", "name": "IVA 19%", "rate": "19.00" }]
  }'`,
    responseStatus: "201 Created",
    responseExample: `{
  "variant_id": 42,
  "product_id": 31,
  "name": "Suscripción Software Anual",
  "sku": "SOFT-ANUAL-01",
  "base_price": "100000.0000",
  "final_price": "119000.0000"
}`,
  },
  "invoices-fields": {
    id: "invoices-fields",
    group: "Facturas",
    title: "Campos de la factura",
    summary: "Estructura monetaria y fiscal UBL 2.1 recalculada automáticamente por Nuvvi.",
    description:
      "Al enviar una factura a Nuvvi, nuestro motor monetario recalcula bases gravables, descuentos por línea, descuentos globales, impuestos (IVA/INC) y totales UBL con precisión Decimal (HALF_UP), evitando rechazos DIAN por redondeo.",
    bodyParams: [
      { name: "client_uuid", type: "uuid", required: false, description: "UUID v4 único para garantizar idempotencia." },
      { name: "customer_id", type: "uuid", required: false, description: "ID del cliente creado en /api/v1/customers/." },
      { name: "customer", type: "object", required: false, description: "Datos del adquiriente en línea si no usas customer_id." },
      { name: "payment_terms", type: "string", required: false, description: "cash (contado) o credit (crédito)." },
      { name: "lines", type: "array", required: true, description: "Líneas con variant_id, quantity, unit_price opcional y descuentos." },
      { name: "emit_now", type: "boolean", required: false, description: "Si es true, prepara y emite ante la DIAN en la misma llamada." },
    ],
  },
  "invoices-create": {
    id: "invoices-create",
    group: "Facturas",
    title: "Crear y emitir factura",
    method: "POST",
    path: "/api/v1/invoices/",
    summary: "Crea una factura electrónica en Nuvvi y opcionalmente la valida y emite ante la DIAN.",
    description:
      "Registra la factura en tu historial y estadísticas de Nuvvi, descuenta inventario y cupo documental, y si envías emit_now: true realiza la preparación fiscal y transmisión electrónica.",
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/invoices/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "client_uuid": "8c2d9480-4e3f-4c21-9b0a-7e3190f1a111",
    "customer_id": "6f8a9c12-...",
    "payment_terms": "cash",
    "emit_now": true,
    "lines": [
      { "variant_id": 42, "quantity": "2" }
    ]
  }'`,
    responseStatus: "202 Accepted (con emit_now: true)",
    responseExample: `{
  "invoice": {
    "id": "b1f2c3d4-...",
    "status": "prepared",
    "subtotal_net": "200000.00",
    "tax_total": "38000.00",
    "total": "238000.00"
  },
  "emission": {
    "attempt_id": "a9e8d7c6-...",
    "status": "queued",
    "attempt_number": 1
  }
}`,
  },
  "invoices-list": {
    id: "invoices-list",
    group: "Facturas",
    title: "Listar facturas",
    method: "GET",
    path: "/api/v1/invoices/",
    summary: "Obtiene el listado de facturas electrónicas de la empresa.",
    description: "Devuelve las facturas más recientes con su estado fiscal, totales, número asignado y CUFE.",
    curlExample: `curl -X GET "${API_BASE_URL}/api/v1/invoices/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{ "results": [] }`,
  },
  "invoices-get": {
    id: "invoices-get",
    group: "Facturas",
    title: "Ver factura",
    method: "GET",
    path: "/api/v1/invoices/{invoice_id}/",
    summary: "Consulta el detalle completo de una factura, CUFE, documentos disponibles y último intento de emisión.",
    description: "Usa este endpoint para verificar si la factura ya fue validada y obtener los IDs de PDF/XML listos para descargar.",
    curlExample: `curl -X GET "${API_BASE_URL}/api/v1/invoices/{invoice_id}/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{
  "invoice": { "id": "b1f2c3d4-...", "status": "validated", "display_number": "FEV1" },
  "documents": { "pdf": true, "xml": true },
  "latest_attempt": { "status": "validated", "fiscal_number": "FEV1", "cufe": "abc123..." }
}`,
  },
  "invoices-prepare": {
    id: "invoices-prepare",
    group: "Facturas",
    title: "Preparar y validar factura",
    method: "POST",
    path: "/api/v1/invoices/{invoice_id}/prepare/",
    summary: "Ejecuta la validación fiscal previa sin consumir numeración ni emitir.",
    description: "Valida certificado, cupo documental, resolución de numeración, cliente y totales antes de transmitir.",
    bodyParams: [{ name: "resolution_id", type: "string", required: true, description: "ID o número de resolución de facturación." }],
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/invoices/{invoice_id}/prepare/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..." \\
  -H "Content-Type: application/json" \\
  -d '{ "resolution_id": "res-1" }'`,
    responseStatus: "200 OK",
    responseExample: `{ "prepared": true, "blocking": [], "warnings": [] }`,
  },
  "invoices-issue": {
    id: "invoices-issue",
    group: "Facturas",
    title: "Emitir factura preparada",
    method: "POST",
    path: "/api/v1/invoices/{invoice_id}/issue/",
    summary: "Transmite una factura preparada a la DIAN.",
    description: "Reserva inventario y cupo documental y encola la transmisión electrónica oficial.",
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/invoices/{invoice_id}/issue/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "202 Accepted",
    responseExample: `{ "attempt_id": "a9e8d7c6-...", "status": "queued", "attempt_number": 1 }`,
  },
  "invoices-reconcile": {
    id: "invoices-reconcile",
    group: "Facturas",
    title: "Conciliar estado DIAN",
    method: "POST",
    path: "/api/v1/invoices/{invoice_id}/reconcile/",
    summary: "Consulta y sincroniza el estado oficial de un intento pendiente o incierto.",
    description: "Úsalo cuando una emisión devuelva estado pendiente o error temporal de red para recuperar la respuesta oficial sin duplicar consecutivos.",
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/invoices/{invoice_id}/reconcile/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{ "attempt_status": "validated", "invoice_status": "validated", "last_error": "" }`,
  },
  "invoices-download": {
    id: "invoices-download",
    group: "Facturas",
    title: "Descargar PDF / XML",
    method: "GET",
    path: "/api/v1/invoices/{invoice_id}/documents/{document_id}/file/",
    summary: "Descarga la representación gráfica (PDF) o el XML/AttachedDocument oficial de la factura.",
    description: "Retorna el archivo binario con Content-Type y Content-Disposition listos para almacenar o entregar al adquiriente.",
    curlExample: `curl -L -X GET "${API_BASE_URL}/api/v1/invoices/{invoice_id}/documents/{document_id}/file/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..." \\
  --output factura.pdf`,
    responseStatus: "200 OK (application/pdf o application/xml)",
  },
  "notes-create": {
    id: "notes-create",
    group: "Notas Crédito y Débito",
    title: "Crear y emitir nota",
    method: "POST",
    path: "/api/v1/notes/",
    summary: "Crea una Nota Crédito o Nota Débito referenciando una factura electrónica validada.",
    description: "Permite anular, devolver productos, otorgar descuentos posteriores o incrementar valores sobre una factura ya validada por la DIAN.",
    bodyParams: [
      { name: "source_invoice_id", type: "uuid", required: true, description: "ID de la factura validada." },
      { name: "note_type", type: "string", required: true, description: "credit (Nota Crédito) o debit (Nota Débito)." },
      { name: "correction_code", type: "string", required: true, description: "Código de concepto DIAN (desde /api/v1/catalogs/)." },
      { name: "emit_now", type: "boolean", required: false, description: "Si es true, emite la nota inmediatamente." },
    ],
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/notes/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "source_invoice_id": "b1f2c3d4-...",
    "note_type": "credit",
    "adjustment_kind": "full_cancellation",
    "correction_code": "2",
    "notes": "Anulación total por error en pedido",
    "emit_now": true
  }'`,
    responseStatus: "202 Accepted",
    responseExample: `{
  "note": { "id": "n1234567-...", "note_type": "credit", "status": "validated" },
  "attempt_id": "att-123",
  "attempt_status": "validated"
}`,
  },
  "notes-list": {
    id: "notes-list",
    group: "Notas Crédito y Débito",
    title: "Listar notas",
    method: "GET",
    path: "/api/v1/notes/",
    summary: "Lista las Notas Crédito y Débito electrónicas de la empresa.",
    description: "Incluye estado, CUDE, factura de referencia y totales.",
    curlExample: `curl -X GET "${API_BASE_URL}/api/v1/notes/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{ "results": [] }`,
  },
  "notes-get": {
    id: "notes-get",
    group: "Notas Crédito y Débito",
    title: "Ver nota",
    method: "GET",
    path: "/api/v1/notes/{note_id}/",
    summary: "Obtiene el detalle de una nota electrónica y disponibilidad de PDF/XML.",
    description: "Consulta CUDE, número fiscal, líneas y documentos descargables.",
    curlExample: `curl -X GET "${API_BASE_URL}/api/v1/notes/{note_id}/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{ "note": { "id": "n1234567-...", "status": "validated" }, "documents": { "pdf": true, "xml": true } }`,
  },
  "notes-issue": {
    id: "notes-issue",
    group: "Notas Crédito y Débito",
    title: "Emitir nota",
    method: "POST",
    path: "/api/v1/notes/{note_id}/issue/",
    summary: "Emite una nota en borrador hacia la DIAN.",
    description: "Valida cupo documental y transmite la nota electrónica.",
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/notes/{note_id}/issue/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "202 Accepted",
    responseExample: `{ "attempt_id": "att-123", "attempt_status": "validated" }`,
  },
  "notes-reconcile": {
    id: "notes-reconcile",
    group: "Notas Crédito y Débito",
    title: "Conciliar nota",
    method: "POST",
    path: "/api/v1/notes/{note_id}/reconcile/",
    summary: "Consulta el estado oficial de una nota pendiente en la DIAN.",
    description: "Sincroniza CUDE y número fiscal sin duplicar la emisión.",
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/notes/{note_id}/reconcile/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{ "attempt_status": "validated", "note_status": "validated", "cude": "..." }`,
  },
  "notes-download": {
    id: "notes-download",
    group: "Notas Crédito y Débito",
    title: "Descargar PDF / XML de nota",
    method: "GET",
    path: "/api/v1/notes/{note_id}/documents/{document_id}/file/",
    summary: "Descarga el PDF o XML oficial de una nota electrónica.",
    description: "Retorna el binario del documento fiscal de la nota.",
    curlExample: `curl -L -X GET "${API_BASE_URL}/api/v1/notes/{note_id}/documents/{document_id}/file/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..." \\
  --output nota.pdf`,
    responseStatus: "200 OK",
  },
  "radian-list": {
    id: "radian-list",
    group: "RADIAN",
    title: "Listar documentos RADIAN",
    method: "GET",
    path: "/api/v1/radian/documents/",
    summary: "Lista las facturas a crédito recibidas o emitidas habilitadas para eventos RADIAN.",
    description: "Consulta estado RADIAN, fechas límite y eventos aplicados sobre cada documento.",
    curlExample: `curl -X GET "${API_BASE_URL}/api/v1/radian/documents/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{ "results": [] }`,
  },
  "radian-sync": {
    id: "radian-sync",
    group: "RADIAN",
    title: "Sincronizar documentos recibidos",
    method: "POST",
    path: "/api/v1/radian/documents/sync/",
    summary: "Sincroniza desde el buzón fiscal las facturas electrónicas recibidas.",
    description: "Actualiza la bandeja RADIAN de la empresa para gestionar acuses, recibos y aceptaciones.",
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/radian/documents/sync/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "200 OK",
    responseExample: `{ "synced": 4 }`,
  },
  "radian-event": {
    id: "radian-event",
    group: "RADIAN",
    title: "Enviar evento RADIAN (030–033)",
    method: "POST",
    path: "/api/v1/radian/documents/{document_id}/events/",
    summary: "Emite eventos 030 (Acuse), 031 (Reclamo), 032 (Recibo de bien/servicio) o 033 (Aceptación expresa).",
    description: "Valida las precondiciones legales DIAN antes de enviar el evento y registra el CUDE resultante.",
    bodyParams: [
      { name: "event_code", type: "string", required: true, description: "030, 031, 032 o 033." },
      { name: "notes", type: "string", required: false, description: "Observación opcional (máx. 200 caracteres)." },
      { name: "claim_code", type: "string", required: false, description: "Código de motivo de reclamo (requerido para 031)." },
    ],
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/radian/documents/{document_id}/events/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..." \\
  -H "Content-Type: application/json" \\
  -d '{ "event_code": "030", "notes": "Acuse recibido conforme" }'`,
    responseStatus: "201 Created",
    responseExample: `{ "id": "ev-1", "event_code": "030", "status": "accepted", "cude": "..." }`,
  },
  "radian-tacit": {
    id: "radian-tacit",
    group: "RADIAN",
    title: "Aceptación tácita (034)",
    method: "POST",
    path: "/api/v1/radian/documents/{document_id}/tacit-acceptance/",
    summary: "Emite el evento 034 de Aceptación Tácita cuando se cumplen los 3 días hábiles legales.",
    description: "Verifica automáticamente los requisitos previos de tiempo y eventos 030/032 antes de transmitir el 034.",
    curlExample: `curl -X POST "${API_BASE_URL}/api/v1/radian/documents/{document_id}/tacit-acceptance/" \\
  -H "X-API-Public-Key: nvv_pub_..." \\
  -H "X-API-Secret-Key: nvv_sec_..."`,
    responseStatus: "201 Created",
    responseExample: `{ "id": "ev-2", "event_code": "034", "status": "accepted" }`,
  },
  "webhooks-intro": {
    id: "webhooks-intro",
    group: "Webhooks",
    title: "Introducción a Webhooks",
    summary: "Notificaciones push en tiempo real hacia tu servidor HTTPS.",
    description:
      "Configura uno o más endpoints HTTPS en Configuración > Conecta tu software > Webhooks en tiempo real para recibir eventos instantáneos sin hacer polling.",
    sections: [{ id: "sinopsis", label: "Funcionamiento" }],
  },
  "webhooks-signature": {
    id: "webhooks-signature",
    group: "Webhooks",
    title: "Verificación de firma HMAC-SHA256",
    summary: "Valida la cabecera X-Nuvvi-Signature para confirmar la autenticidad de cada webhook.",
    description:
      "Cada entrega incluye las cabeceras X-Nuvvi-Timestamp y X-Nuvvi-Signature con el formato t=<timestamp>,v1=<hex_hmac>. Calcula HMAC-SHA256 sobre '<timestamp>.<raw_body>' usando tu Signing Secret (whsec_...).",
    jsExample: `import crypto from "node:crypto";

export function verifyNuvviSignature(rawBody, signatureHeader, secret) {
  const parts = Object.fromEntries(signatureHeader.split(",").map((p) => p.split("=")));
  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${parts.t}.\${rawBody}\`)
    .digest("hex");
  return crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected));
}`,
    pythonExample: `import hashlib, hmac

def verify_nuvvi_signature(raw_body: bytes, signature_header: str, secret: str) -> bool:
    parts = dict(item.split("=", 1) for item in signature_header.split(","))
    signed = f"{parts['t']}.".encode() + raw_body
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    return hmac.compare_digest(parts["v1"], expected)`,
  },
  "webhooks-events": {
    id: "webhooks-events",
    group: "Webhooks",
    title: "Catálogo de eventos",
    summary: "Eventos y comodines soportados en tiempo real.",
    description:
      "Puedes suscribirte a eventos individuales o usar el comodín global * para recibir todos los eventos de tu empresa.",
    notes: [
      "invoice.validated / invoice.rejected — Resultado oficial DIAN de facturas electrónicas.",
      "note.validated / note.rejected — Resultado oficial DIAN de notas crédito y débito.",
      "pos.sale.validated / pos.return.validated — Validación de documentos POS.",
      "support_document.validated — Validación de Documento Soporte.",
      "radian.event.accepted — Aceptación de eventos RADIAN (030–034).",
      "quota.exhausted / quota.low — Alertas de cupo documental.",
    ],
  },
};

export function buildPostmanCollectionJson() {
  return JSON.stringify(
    {
      info: {
        name: "Nuvvi API v1",
        schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
        description: "Colección oficial de Nuvvi API v1 para Facturación Electrónica, Notas, Catálogos y RADIAN.",
      },
      variable: [
        { key: "base_url", value: API_BASE_URL },
        { key: "public_key", value: "nvv_pub_reemplazar" },
        { key: "secret_key", value: "nvv_sec_reemplazar" },
      ],
      item: Object.values(DOC_PAGES)
        .filter((p) => p.method && p.path)
        .map((p) => ({
          name: p.title,
          request: {
            method: p.method,
            header: [
              { key: "X-API-Public-Key", value: "{{public_key}}" },
              { key: "X-API-Secret-Key", value: "{{secret_key}}" },
              { key: "Accept", value: "application/json" },
              { key: "Content-Type", value: "application/json" },
            ],
            url: {
              raw: `{{base_url}}${p.path}`,
              host: ["{{base_url}}"],
              path: p.path?.replace(/^\//, "").split("/"),
            },
          },
        })),
    },
    null,
    2
  );
}
