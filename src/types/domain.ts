export type UnitStatus =
  | "AL_DIA"
  | "PARCIAL"
  | "PENDIENTE"
  | "MORA_1M"
  | "MORA_2M"
  | "CORTE";

export type BankMatchStatus =
  | "CONCILIADO"
  | "DIGITAR_PLATAFORMA"
  | "APROBAR_DICCIONARIO"
  | "HUERFANO"
  | "PASARELA"
  | "NO_GGCC"
  | "HISTORICO"
  | "DIVIDIDO";

export type EquipmentStatus =
  | "OPERATIVO"
  | "POR_VENCER"
  | "VENCIDA"
  | "POR_PROGRAMAR";

export type RoundItemStatus =
  | "PENDIENTE"
  | "CONFORME"
  | "OBSERVACION"
  | "URGENTE";

export type TicketStatus = "ABIERTO" | "EN_PROCESO" | "RESUELTO";
export type PriorityLevel = "BAJA" | "MEDIA" | "ALTA" | "URGENTE";

export interface CommitteeMember {
  id: string;
  nombre: string;
  cargo: string;
  unidad: string;
  telefono: string;
  email: string;
  vigenciaHasta: string;
}

export interface StaffShift {
  id: string;
  rol: string; // Conserjería, Seguridad, Aseo, Administración
  nombre: string;
  turno: string;
  telefono: string;
}

export interface EmergencyContact {
  id: string;
  servicio: string;
  telefono: string;
  nota: string;
}

export interface NonGgccRule {
  id: string;
  label: string;
  keywords: string[];
  category: string;
  active: boolean;
}

export interface BuildingProfile {
  nombre: string;
  administradora: string;
  rutComunidad: string;
  direccion: string;
  comuna: string;
  banco: string;
  cuentaCorriente: string;
  diaVencimientoGgcc: number;
  plataformaFinanciera: string;
  totalEstacionamientos: number;
  totalBodegas: number;
  fondoReservaSaldo: number;
  fondoReservaPorcentaje: number;
  responsableCbreNombre: string;
  responsableCbreCargo: string;
  responsableCbreEmail: string;
  responsableCbreTelefono: string;
  gatewayKeywords: string[];
  nonGgccRules: NonGgccRule[];
  comiteIntegrantes: CommitteeMember[];
  personalTurnos: StaffShift[];
  contactosEmergencia: EmergencyContact[];
}

export interface PaymentAgreement {
  id: string;
  fechaInicio: string;
  montoTotal: number;
  cuotaMensual: number;
  cuotasTotales: number;
  cuotasPagadas: number;
  estado: "VIGENTE" | "COMPLETADO" | "INCUMPLIDO";
  nota: string;
}

export interface UnitRecord {
  id: string;
  codigo: string; // ej. "OFICINA 1001 A", "B-432", "Local 7 -8 2do piso"
  codigoNormalizado: string;
  tipo: "OFICINA" | "LOCAL" | "BODEGA" | "ESTACIONAMIENTO" | "OTRO";
  torre: string;
  piso: string;
  factorProrrateo: number;
  propietarioNombre: string;
  propietarioRut: string;
  propietarioEmail: string;
  propietarioTelefono: string;
  arrendatarioNombre: string;
  arrendatarioRut: string;
  arrendatarioEmail: string;
  arrendatarioTelefono: string;
  esPropietarioMayoritario: boolean;
  electrodependienteLey21304: boolean;
  saldoAFavor: number;
  saldoAnterior: number;
  ggccMes: number;
  totalCobradoMes: number;
  pagadoMes: number;
  saldoPendiente: number;
  mesesMora: number;
  detalleMesesMora: { mes: string; monto: number }[];
  ultimoPagoFecha: string;
  ultimoPagoMonto: number;
  convenio: PaymentAgreement | null;
  notas: string;
}

export interface PaymentRecord {
  id: string;
  unitId: string;
  unitCode: string;
  nombrePagador: string;
  folio: string;
  formaPago: string;
  fechaPago: string; // YYYY-MM-DD
  periodo: string; // YYYY-MM
  gastoComun: number;
  multas: number;
  fondoOperaciones: number;
  fondoReserva: number;
  otrosFondos: number;
  totalPagado: number;
  source: "KASTOR_IMPORT" | "CONCILIACION_1CLIC" | "MANUAL";
}

export interface BankMovement {
  id: string;
  fecha: string; // YYYY-MM-DD
  periodo: string; // YYYY-MM
  documento: string;
  descripcion: string;
  cargo: number;
  abono: number;
  saldoContable: number;
  signatureKey: string; // fecha|monto|glosaNorm#fifoIdx
  rutDetectado: string;
  nombreDetectado: string;
  bancoOrigen: string;
  status: BankMatchStatus;
  matchedUnitId?: string;
  matchedUnitCode?: string;
  suggestedUnitIds?: string[];
  suggestionReason?: string;
  exportedToMassFile?: boolean;
  exportedAt?: string;
  splitParentId?: string;
  splitChildrenIds?: string[];
  nonGgccCategory?: string;
  nota?: string;
}

export interface ResolvedBankSignature {
  signatureKey: string;
  fecha: string;
  monto: number;
  glosaNorm: string;
  status: BankMatchStatus;
  matchedUnitIds: string[];
  matchedUnitCodes: string[];
  exportedToMassFile: boolean;
  resolvedAt: string;
  note?: string;
}

export interface PayerDictionaryEntry {
  id: string;
  rut: string;
  nombreTitular: string;
  aliasKeywords: string[];
  bancoOrigen: string;
  email: string;
  unitIds: string[];
  unitCodes: string[];
  matchesCount?: number;
  source?: "MANUAL" | "HISTORIAL";
  updatedAt: string;
}

export interface ReceiptDraft {
  id: string;
  rawText: string;
  fecha: string;
  monto: number;
  pagador: string;
  rut: string;
  detectedUnitCodes: string[];
  linkedMovementId?: string;
  processed: boolean;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  fecha: string;
  periodo: string; // YYYY-MM
  categoria: string;
  proveedor: string;
  rutProveedor: string;
  documentoNumero: string;
  descripcion: string;
  monto: number;
  revisada: boolean;
}

export interface MonthlyClosure {
  id: string;
  periodo: string; // YYYY-MM
  fechaCierre: string;
  totalEmitido: number;
  totalRecaudado: number;
  porcentajeRecaudacion: number;
  saldoCajaBanco: number;
  morosidadTotal: number;
  morosidadCopropietarios: number;
  morosidadInmobiliaria: number;
  unidadesAlDia: number;
  unidadesMorosas: number;
  unidadesCausalCorte: number;
  totalEgresos: number;
  fondoReservaSaldo: number;
  abonosPendientesConciliar: number;
  notasCierre: string;
}

export interface EquipmentItem {
  id: string;
  codigoQr: string;
  nombre: string;
  categoria: string;
  ubicacion: string;
  marca: string;
  modelo: string;
  numeroSerie: string;
  empresaMantenedora: string;
  telefonoMantenedor: string;
  periodicidadDias: number;
  ultimaMantencionFecha: string;
  proximaMantencionFecha: string;
  estadoOperativo: "OPERATIVO" | "OBSERVACION" | "FUERA_DE_SERVICIO";
  notas: string;
}

export interface MaintenanceRecord {
  id: string;
  equipmentId: string;
  equipmentName: string;
  fecha: string;
  tecnico: string;
  empresa: string;
  costoClp: number;
  estadoResultante: "OPERATIVO" | "OBSERVACION" | "FUERA_DE_SERVICIO";
  observaciones: string;
  archivoUrl?: string;
  archivoNombre?: string;
  workOrderId?: string;
}

export interface RoundItemResult {
  equipmentId: string;
  equipmentName: string;
  ubicacion: string;
  status: RoundItemStatus;
  observacion: string;
  fotos: string[];
  updatedAt: string;
}

export interface InspectionRound {
  id: string;
  fecha: string; // YYYY-MM-DD
  horaInicio: string;
  horaFin: string;
  inspector: string;
  estadoGeneral: "EN_CURSO" | "COMPLETADA";
  items: RoundItemResult[];
  resumen: string;
}

export interface TicketItem {
  id: string;
  titulo: string;
  descripcion: string;
  ubicacion: string;
  unitCode?: string;
  categoria: string;
  prioridad: PriorityLevel;
  estado: TicketStatus;
  fechaCreacion: string; // YYYY-MM-DD
  fechaResolucion?: string;
  solucion?: string;
  fotosAntes: string[];
  fotosDespues: string[];
}

export interface WorkOrderItem {
  id: string;
  titulo: string;
  descripcion: string;
  equipmentId?: string;
  equipmentName?: string;
  prioridad: PriorityLevel;
  estado: "ABIERTA" | "EN_PROGRESO" | "CERRADA";
  responsable: string;
  fechaCreacion: string;
  fechaLimite: string;
  fechaCierre?: string;
  origenRoundId?: string;
}

export interface QuoteItem {
  id: string;
  proveedor: string;
  descripcion: string;
  montoClp: number;
  fecha: string;
  estado: "PENDIENTE" | "APROBADA" | "RECHAZADA";
  archivoUrl?: string;
  archivoNombre?: string;
}

export interface InventoryItem {
  id: string;
  nombre: string;
  categoria: string;
  unidadMedida: string;
  stockActual: number;
  stockMinimo: number;
  ubicacion: string;
  ultimaActualizacion: string;
}

export interface DocumentItem {
  id: string;
  titulo: string;
  categoria:
    | "POLIZA_SEGURO"
    | "CERTIFICACION_SEC_ASCENSOR"
    | "REGLAMENTO_COPROPIEDAD"
    | "PLAN_EMERGENCIA"
    | "CONTRATO_MANTENCION"
    | "ACTA_COMITE_ASAMBLEA"
    | "OTRO";
  fechaEmision: string;
  fechaVencimiento: string; // "" si no vence
  emisor: string;
  numeroDocumento: string;
  archivoUrl: string;
  archivoNombre: string;
  notas: string;
}

export interface MinvuCompliance {
  seguroEspaciosComunesVence: string;
  seguroEspaciosComunesAseguradora: string;
  seguroEspaciosComunesPoliza: string;
  seguroVidaPersonalVence: string;
  seguroVidaPersonalAseguradora: string;
  seguroVidaPersonalPoliza: string;
  ultimaAsambleaFecha: string;
  planEmergenciaFecha: string;
  reglamentoAdaptadoLey21442: boolean;
  cuentaCorrienteExclusiva: boolean;
  hitosEditablesComite: string;
}

export interface CommitteeAgreement {
  id: string;
  fecha: string;
  titulo: string;
  detalle: string;
  estado: "PENDIENTE" | "EN_EJECUCION" | "CUMPLIDO";
  responsable: string;
}

export interface NoticeItem {
  id: string;
  fecha: string;
  titulo: string;
  contenido: string;
  prioridad: "NORMAL" | "IMPORTANTE";
  vigenteHasta: string;
}

export interface BuildingNote {
  id: string;
  fecha: string;
  categoria: "COMITE" | "CONSERJERIA" | "MANTENCION" | "FINANZAS" | "GENERAL";
  autor: string;
  contenido: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  modulo: string;
  accion: string;
  detalle: string;
}

export interface AppState {
  version: number;
  activePeriod: string; // YYYY-MM
  isDemoData: boolean;
  lastUpdatedAt: string;
  buildingProfile: BuildingProfile;
  units: UnitRecord[];
  payments: PaymentRecord[];
  bankMovements: BankMovement[];
  resolvedSignatures: Record<string, ResolvedBankSignature>;
  payerDictionary: PayerDictionaryEntry[];
  receiptDrafts: ReceiptDraft[];
  expenses: ExpenseRecord[];
  monthlyClosures: MonthlyClosure[];
  equipment: EquipmentItem[];
  maintenances: MaintenanceRecord[];
  rounds: InspectionRound[];
  tickets: TicketItem[];
  workOrders: WorkOrderItem[];
  quotes: QuoteItem[];
  inventory: InventoryItem[];
  documents: DocumentItem[];
  minvu: MinvuCompliance;
  agreements: CommitteeAgreement[];
  notices: NoticeItem[];
  notes: BuildingNote[];
  auditLog: AuditLogEntry[];
}
