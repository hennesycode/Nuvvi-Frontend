export const COLOMBIA_DEPARTMENTS: ReadonlyArray<string> = [
  "Amazonas",
  "Antioquia",
  "Arauca",
  "Atlántico",
  "Bogotá D.C.",
  "Bolívar",
  "Boyacá",
  "Caldas",
  "Caquetá",
  "Casanare",
  "Cauca",
  "Cesar",
  "Chocó",
  "Córdoba",
  "Cundinamarca",
  "Guainía",
  "Guaviare",
  "Huila",
  "La Guajira",
  "Magdalena",
  "Meta",
  "Nariño",
  "Norte de Santander",
  "Putumayo",
  "Quindío",
  "Risaralda",
  "San Andrés y Providencia",
  "Santander",
  "Sucre",
  "Tolima",
  "Valle del Cauca",
  "Vaupés",
  "Vichada",
];

export const MAIN_CITIES_BY_DEPARTMENT: Record<string, string[]> = {
  "Bogotá D.C.": ["Bogotá"],
  Antioquia: ["Medellín", "Envigado", "Itagüí", "Bello", "Sabaneta", "Rionegro", "Apartadó"],
  "Valle del Cauca": ["Cali", "Palmira", "Buenaventura", "Tuluá", "Cartago", "Buga", "Jamundí"],
  Atlántico: ["Barranquilla", "Soledad", "Malambo", "Sabanalarga"],
  Santander: ["Bucaramanga", "Floridablanca", "Girón", "Piedecuesta", "Barrancabermeja"],
  Bolívar: ["Cartagena", "Magangué", "Turbaco"],
  Cundinamarca: ["Chía", "Soacha", "Zipaquirá", "Facatativá", "Fusagasugá", "Cajicá", "Mosquera", "Funza"],
  Risaralda: ["Pereira", "Dosquebradas", "Santa Rosa de Cabal"],
  Caldas: ["Manizales", "Villamaría", "La Dorada"],
  Quindío: ["Armenia", "Calarcá", "Montenegro"],
  "Norte de Santander": ["Cúcuta", "Ocaña", "Pamplona"],
  Tolima: ["Ibagué", "Espinal", "Melgar"],
  Huila: ["Neiva", "Pitalito", "Garzón"],
  Meta: ["Villavicencio", "Acacías", "Granada"],
  Nariño: ["Pasto", "Ipiales", "Tumaco"],
  Magdalena: ["Santa Marta", "Ciénaga"],
  Córdoba: ["Montería", "Lorica", "Cereté"],
  Cesar: ["Valledupar", "Aguachica"],
  Boyacá: ["Tunja", "Duitama", "Sogamoso", "Chiquinquirá"],
  Cauca: ["Popayán", "Santander de Quilichao"],
  Sucre: ["Sincelejo", "Corozal"],
  "La Guajira": ["Riohacha", "Maicao"],
  Casanare: ["Yopal", "Aguazul"],
};

export const DIAN_TAX_REGIME_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
  code: string;
  helper: string;
}> = [
  {
    value: "no_responsable_iva",
    label: "No responsable de IVA",
    code: "R-99-PN",
    helper: "Régimen simplificado / persona natural sin IVA",
  },
  {
    value: "responsable_iva",
    label: "Responsable de IVA",
    code: "48",
    helper: "Régimen ordinario / empresas y comercios con IVA",
  },
  {
    value: "regimen_simple",
    label: "Régimen Simple de Tributación",
    code: "O-47",
    helper: "RST unificado ante la DIAN",
  },
  {
    value: "gran_contribuyente",
    label: "Gran contribuyente",
    code: "O-13",
    helper: "Designado por resolución DIAN",
  },
  {
    value: "autorretenedor",
    label: "Autorretenedor",
    code: "O-15",
    helper: "Autorretenedor de renta",
  },
];

export const DIAN_DOC_TYPES: ReadonlyArray<{
  value: "NIT" | "CC" | "CE" | "PP" | "TI" | "DIE";
  label: string;
}> = [
  { value: "NIT", label: "NIT" },
  { value: "CC", label: "Cédula de ciudadanía (CC)" },
  { value: "CE", label: "Cédula de extranjería (CE)" },
  { value: "PP", label: "Pasaporte (PP)" },
  { value: "TI", label: "Tarjeta de identidad (TI)" },
  { value: "DIE", label: "Doc. identificación extranjero (DIE)" },
];
