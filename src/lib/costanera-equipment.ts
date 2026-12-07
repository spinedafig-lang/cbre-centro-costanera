import { EquipmentItem } from "@/types/domain";

interface CatalogSeed {
  id: string;
  codigoQr: string;
  nombre: string;
  categoria: string;
  ubicacion: string;
  periodicidadDias: number;
  notas?: string;
}

const CATALOG_SEEDS: CatalogSeed[] = [
  // 4 Ascensores Torre A (A - D) — Mensual
  {
    id: "eq_ta_a",
    codigoQr: "CBRE-CC-ASCA-A",
    nombre: "Ascensor Torre A - A",
    categoria: "Ascensores",
    ubicacion: "Torre A",
    periodicidadDias: 30,
  },
  {
    id: "eq_ta_b",
    codigoQr: "CBRE-CC-ASCA-B",
    nombre: "Ascensor Torre A - B",
    categoria: "Ascensores",
    ubicacion: "Torre A",
    periodicidadDias: 30,
  },
  {
    id: "eq_ta_c",
    codigoQr: "CBRE-CC-ASCA-C",
    nombre: "Ascensor Torre A - C",
    categoria: "Ascensores",
    ubicacion: "Torre A",
    periodicidadDias: 30,
  },
  {
    id: "eq_ta_d",
    codigoQr: "CBRE-CC-ASCA-D",
    nombre: "Ascensor Torre A - D",
    categoria: "Ascensores",
    ubicacion: "Torre A",
    periodicidadDias: 30,
  },

  // 6 Ascensores Torre B (A - F) — Mensual
  {
    id: "eq_tb_a",
    codigoQr: "CBRE-CC-ASCB-A",
    nombre: "Ascensor Torre B - A",
    categoria: "Ascensores",
    ubicacion: "Torre B",
    periodicidadDias: 30,
  },
  {
    id: "eq_tb_b",
    codigoQr: "CBRE-CC-ASCB-B",
    nombre: "Ascensor Torre B - B",
    categoria: "Ascensores",
    ubicacion: "Torre B",
    periodicidadDias: 30,
  },
  {
    id: "eq_tb_c",
    codigoQr: "CBRE-CC-ASCB-C",
    nombre: "Ascensor Torre B - C",
    categoria: "Ascensores",
    ubicacion: "Torre B",
    periodicidadDias: 30,
  },
  {
    id: "eq_tb_d",
    codigoQr: "CBRE-CC-ASCB-D",
    nombre: "Ascensor Torre B - D",
    categoria: "Ascensores",
    ubicacion: "Torre B",
    periodicidadDias: 30,
  },
  {
    id: "eq_tb_e",
    codigoQr: "CBRE-CC-ASCB-E",
    nombre: "Ascensor Torre B - E",
    categoria: "Ascensores",
    ubicacion: "Torre B",
    periodicidadDias: 30,
  },
  {
    id: "eq_tb_f",
    codigoQr: "CBRE-CC-ASCB-F",
    nombre: "Ascensor Torre B - F",
    categoria: "Ascensores",
    ubicacion: "Torre B",
    periodicidadDias: 30,
  },

  // 5 Equipos Chiller numerados 1 al 5 — Mensual
  {
    id: "eq_ch_1",
    codigoQr: "CBRE-CC-CH01",
    nombre: "Chiller 1 (CH-01)",
    categoria: "Climatización / HVAC",
    ubicacion: "Sala de Bombas / Chiller",
    periodicidadDias: 30,
  },
  {
    id: "eq_ch_2",
    codigoQr: "CBRE-CC-CH02",
    nombre: "Chiller 2 (CH-02)",
    categoria: "Climatización / HVAC",
    ubicacion: "Sala de Bombas / Chiller",
    periodicidadDias: 30,
  },
  {
    id: "eq_ch_3",
    codigoQr: "CBRE-CC-CH03",
    nombre: "Chiller 3 (CH-03)",
    categoria: "Climatización / HVAC",
    ubicacion: "Sala de Bombas / Chiller",
    periodicidadDias: 30,
  },
  {
    id: "eq_ch_4",
    codigoQr: "CBRE-CC-CH04",
    nombre: "Chiller 4 (CH-04)",
    categoria: "Climatización / HVAC",
    ubicacion: "Sala de Bombas / Chiller",
    periodicidadDias: 30,
  },
  {
    id: "eq_ch_5",
    codigoQr: "CBRE-CC-CH05",
    nombre: "Chiller 5 (CH-05)",
    categoria: "Climatización / HVAC",
    ubicacion: "Sala de Bombas / Chiller",
    periodicidadDias: 30,
  },

  // 5 Bombas en Sala de Bombas
  {
    id: "eq_bomba_1",
    codigoQr: "CBRE-CC-BOM01",
    nombre: "Bomba 1 - Sala de Bombas",
    categoria: "Bombas y Estanques",
    ubicacion: "Sala de Bombas",
    periodicidadDias: 30,
  },
  {
    id: "eq_bomba_2",
    codigoQr: "CBRE-CC-BOM02",
    nombre: "Bomba 2 - Sala de Bombas",
    categoria: "Bombas y Estanques",
    ubicacion: "Sala de Bombas",
    periodicidadDias: 30,
  },
  {
    id: "eq_bomba_3",
    codigoQr: "CBRE-CC-BOM03",
    nombre: "Bomba 3 - Sala de Bombas",
    categoria: "Bombas y Estanques",
    ubicacion: "Sala de Bombas",
    periodicidadDias: 30,
  },
  {
    id: "eq_bomba_4",
    codigoQr: "CBRE-CC-BOM04",
    nombre: "Bomba 4 - Sala de Bombas",
    categoria: "Bombas y Estanques",
    ubicacion: "Sala de Bombas",
    periodicidadDias: 30,
  },
  {
    id: "eq_bomba_5",
    codigoQr: "CBRE-CC-BOM05",
    nombre: "Bomba 5 - Sala de Bombas",
    categoria: "Bombas y Estanques",
    ubicacion: "Sala de Bombas",
    periodicidadDias: 30,
  },

  // Salas Técnicas, Sistemas y Cuadro de Mantenciones (Frecuencias exactas)
  {
    id: "eq_sala_bombas",
    codigoQr: "CBRE-CC-BOMBAS",
    nombre: "Sala de Bombas",
    categoria: "Bombas y Estanques",
    ubicacion: "Subterráneo",
    periodicidadDias: 30,
  },
  {
    id: "eq_peas",
    codigoQr: "CBRE-CC-PEAS",
    nombre: "PEAS Aguas Servidas",
    categoria: "Bombas y Estanques",
    ubicacion: "Subterráneo / Planta Elevadora",
    periodicidadDias: 30, // Mensual
  },
  {
    id: "eq_peall",
    codigoQr: "CBRE-CC-PEALL",
    nombre: "PEALL Aguas Lluvias",
    categoria: "Bombas y Estanques",
    ubicacion: "Subterráneo / Planta Elevadora",
    periodicidadDias: 90, // Cada 3 meses
  },
  {
    id: "eq_incendio",
    codigoQr: "CBRE-CC-INC01",
    nombre: "Sistema de Incendio / Sensores de Humo",
    categoria: "Seguridad contra Incendio",
    ubicacion: "Torre A, Torre B y Subterráneos",
    periodicidadDias: 30, // Mensual
  },
  {
    id: "eq_hidropack",
    codigoQr: "CBRE-CC-HIDRO",
    nombre: "Hidropack",
    categoria: "Bombas y Estanques",
    ubicacion: "Sala de Bombas",
    periodicidadDias: 60, // Cada 2 meses
  },
  {
    id: "eq_cctv",
    codigoQr: "CBRE-CC-CCTV",
    nombre: "CCTV",
    categoria: "CCTV y Seguridad",
    ubicacion: "Conserjería / Áreas Comunes",
    periodicidadDias: 30, // Mensual
  },
  {
    id: "eq_limpieza_est",
    codigoQr: "CBRE-CC-LIMEST",
    nombre: "Limpieza de Estanques",
    categoria: "Bombas y Estanques",
    ubicacion: "Estanques Agua Potable",
    periodicidadDias: 180, // Cada 6 meses
  },
  {
    id: "eq_diesel",
    codigoQr: "CBRE-CC-DIESEL",
    nombre: "Carga de Diesel",
    categoria: "Generador Eléctrico",
    ubicacion: "Sala Grupo Electrógeno",
    periodicidadDias: 365, // Anual
  },
  {
    id: "eq_cert_asc",
    codigoQr: "CBRE-CC-CERTASC",
    nombre: "Certificación de Ascensores",
    categoria: "Ascensores",
    ubicacion: "Torre A y Torre B",
    periodicidadDias: 365, // Anual
  },
  {
    id: "eq_salas_elec",
    codigoQr: "CBRE-CC-ELEC",
    nombre: "Salas Eléctricas / Tableros Pisos",
    categoria: "Salas Eléctricas",
    ubicacion: "Torre A y Torre B (Pisos)",
    periodicidadDias: 30, // Mensual
  },
  {
    id: "eq_termografias",
    codigoQr: "CBRE-CC-TERMO",
    nombre: "Termografías",
    categoria: "Salas Eléctricas",
    ubicacion: "Salas Eléctricas y Tableros",
    periodicidadDias: 365, // Anual
  },
  {
    id: "eq_clim_ch",
    codigoQr: "CBRE-CC-CLIMCH",
    nombre: "Climatización (Chiller) (CH)",
    categoria: "Climatización / HVAC",
    ubicacion: "Central Térmica / Chillers",
    periodicidadDias: 30, // Mensual
  },
  {
    id: "eq_dab_basico",
    codigoQr: "CBRE-CC-DAB-BAS",
    nombre: "Bombas Centrífugas DAB (Básico-Estándar)",
    categoria: "Bombas y Estanques",
    ubicacion: "Sala de Bombas",
    periodicidadDias: 90, // Cada 3 meses
  },
  {
    id: "eq_vec_7a_3b",
    codigoQr: "CBRE-CC-VEC7A3B",
    nombre: "VEC Piso (7A; 3B) Terraza",
    categoria: "Climatización / Ventilación",
    ubicacion: "Piso 7 Torre A / Piso 3 Torre B Terraza",
    periodicidadDias: 90, // Cada 3 meses
  },
  {
    id: "eq_vin_4_16",
    codigoQr: "CBRE-CC-VIN416",
    nombre: "VIN Piso (4 al 16 TA)",
    categoria: "Climatización / Ventilación",
    ubicacion: "Pisos 4 al 16 Torre A",
    periodicidadDias: 90, // Cada 3 meses
  },
  {
    id: "eq_fancoil_gastro",
    codigoQr: "CBRE-CC-FANCOIL",
    nombre: "Fancoil Plaza Gastronómica",
    categoria: "Climatización / HVAC",
    ubicacion: "Plaza Gastronómica",
    periodicidadDias: 90, // Cada 3 meses
  },
  {
    id: "eq_vent_sub",
    codigoQr: "CBRE-CC-VENTSUB",
    nombre: "Ventiladores Subterráneos -1 al -4",
    categoria: "Climatización / Ventilación",
    ubicacion: "Subterráneos -1 al -4",
    periodicidadDias: 90, // Cada 3 meses
  },
  {
    id: "eq_vec_1_17",
    codigoQr: "CBRE-CC-VEC117",
    nombre: "VEC Piso (1 al 17 TA y TB)",
    categoria: "Climatización / Ventilación",
    ubicacion: "Pisos 1 al 17 Torre A y Torre B",
    periodicidadDias: 90, // Cada 3 meses
  },
  {
    id: "eq_vpc",
    codigoQr: "CBRE-CC-VPC",
    nombre: "Presurización Caja Escala (VPC)",
    categoria: "Seguridad contra Incendio",
    ubicacion: "Cajas de Escala Torre A y Torre B",
    periodicidadDias: 90, // Cada 3 meses
  },
  {
    id: "eq_sanit_est",
    codigoQr: "CBRE-CC-SANITEST",
    nombre: "Sanitización Estanques de Agua",
    categoria: "Bombas y Estanques",
    ubicacion: "Estanques Agua Potable",
    periodicidadDias: 180, // Cada 6 meses
  },
  {
    id: "eq_analisis_agua",
    codigoQr: "CBRE-CC-AGUA",
    nombre: "Análisis de Aguas",
    categoria: "Sanidad / Agua Potable",
    ubicacion: "Red Agua Potable Edificio",
    periodicidadDias: 180, // Semestral
  },
  {
    id: "eq_fumigacion",
    codigoQr: "CBRE-CC-FUMIG",
    nombre: "Fumigación",
    categoria: "Sanidad y Plagas",
    ubicacion: "Áreas Comunes y Subterráneos",
    periodicidadDias: 30, // Mensual
  },
  {
    id: "eq_plagas_sanit",
    codigoQr: "CBRE-CC-PLAGAS",
    nombre: "Control de Plagas y Sanitización",
    categoria: "Sanidad y Plagas",
    ubicacion: "Todo el Edificio",
    periodicidadDias: 30, // Mensual
  },
  {
    id: "eq_mant_asc",
    codigoQr: "CBRE-CC-MANTASC",
    nombre: "Mantención de Ascensores",
    categoria: "Ascensores",
    ubicacion: "Torre A y Torre B",
    periodicidadDias: 30, // Mensual
  },
  {
    id: "eq_extintores",
    codigoQr: "CBRE-CC-EXTINT",
    nombre: "Extintores",
    categoria: "Seguridad contra Incendio",
    ubicacion: "Todos los Pisos y Subterráneos",
    periodicidadDias: 365, // Anual
  },
  {
    id: "eq_fachada",
    codigoQr: "CBRE-CC-FACHADA",
    nombre: "Fachada (Vidrios)",
    categoria: "Infraestructura y Fachada",
    ubicacion: "Exterior Torre A y Torre B",
    periodicidadDias: 180, // Semestral
  },
  {
    id: "eq_generador",
    codigoQr: "CBRE-CC-GEN01",
    nombre: "Generador",
    categoria: "Generador Eléctrico",
    ubicacion: "Sala Grupo Electrógeno",
    periodicidadDias: 90, // Cada 3 meses
  },
  {
    id: "eq_cortinas",
    codigoQr: "CBRE-CC-CORTINAS",
    nombre: "Cortinas de Acceso y Salida",
    categoria: "Portones y Accesos",
    ubicacion: "Accesos Vehiculares",
    periodicidadDias: 180, // Semestral
  },
  {
    id: "eq_portales",
    codigoQr: "CBRE-CC-PORTALES",
    nombre: "Mantención de Portales Acceso",
    categoria: "Portones y Accesos",
    ubicacion: "Accesos Peatonales y Vehiculares",
    periodicidadDias: 365, // Cada 12 meses
  },
  {
    id: "eq_compactador",
    codigoQr: "CBRE-CC-COMPACT",
    nombre: "Compactador de Basura",
    categoria: "Sala de Basura",
    ubicacion: "Sala de Basura / Subterráneo",
    periodicidadDias: 365, // Anual
  },
  {
    id: "eq_dab_gral",
    codigoQr: "CBRE-CC-DAB",
    nombre: "Bombas Centrífugas DAB",
    categoria: "Bombas y Estanques",
    ubicacion: "Sala de Bombas",
    periodicidadDias: 365, // Anual
  },
  {
    id: "eq_sellos_ventanas",
    codigoQr: "CBRE-CC-SELLOS",
    nombre: "Sellos Ventanas Fachada",
    categoria: "Infraestructura y Fachada",
    ubicacion: "Fachada Torre A y Torre B",
    periodicidadDias: 180, // Semestral
  },
];

export function formatFrequencyLabel(days: number): string {
  if (days === 30) return "Mensual";
  if (days === 60) return "Cada 2 meses";
  if (days === 90) return "Cada 3 meses";
  if (days === 180) return "Semestral (6m)";
  if (days === 365) return "Anual (12m)";
  return `Cada ${days}d`;
}

export function createCostaneraEquipmentCatalog(): EquipmentItem[] {
  return CATALOG_SEEDS.map((seed) => ({
    id: seed.id,
    codigoQr: seed.codigoQr,
    nombre: seed.nombre,
    categoria: seed.categoria,
    ubicacion: seed.ubicacion,
    marca: "",
    modelo: "",
    numeroSerie: "",
    empresaMantenedora: "",
    telefonoMantenedor: "",
    periodicidadDias: seed.periodicidadDias,
    ultimaMantencionFecha: "",
    proximaMantencionFecha: "",
    estadoOperativo: "OPERATIVO",
    notas: seed.notas || "",
  }));
}

const DAILY_CRITICAL_IDS = new Set([
  "eq_ta_a",
  "eq_ta_b",
  "eq_ta_c",
  "eq_ta_d",
  "eq_tb_a",
  "eq_tb_b",
  "eq_tb_c",
  "eq_tb_d",
  "eq_tb_e",
  "eq_tb_f",
  "eq_ch_1",
  "eq_ch_2",
  "eq_ch_3",
  "eq_ch_4",
  "eq_ch_5",
  "eq_bomba_1",
  "eq_bomba_2",
  "eq_bomba_3",
  "eq_bomba_4",
  "eq_bomba_5",
  "eq_sala_bombas",
  "eq_hidropack",
  "eq_peas",
  "eq_generador",
  "eq_salas_elec",
  "eq_cctv",
  "eq_cortinas",
  "eq_portales",
  "eq_compactador",
]);

export function isDailyCriticalEquipment(eq: EquipmentItem): boolean {
  if (DAILY_CRITICAL_IDS.has(eq.id)) return true;
  const n = eq.nombre.toLowerCase();
  if (n.includes("termograf") || n.includes("sello") || n.includes("fachada") || n.includes("extintor") || n.includes("certificaci") || n.includes("limpieza") || n.includes("sanitizaci") || n.includes("análisis") || n.includes("fumigaci") || n.includes("plagas")) {
    return false;
  }
  return eq.periodicidadDias <= 60;
}
