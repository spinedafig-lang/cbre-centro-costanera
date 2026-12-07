import {
  AppState,
  BankMovement,
  EquipmentItem,
  EquipmentStatus,
  UnitRecord,
  UnitStatus,
} from "@/types/domain";
import { daysBetween, todayIso } from "./format";

export type PaymentCrossStatus =
  | "PAGADO_KASTOR"
  | "PAGADO_BICE_FALTA_KASTOR"
  | "PAGO_PARCIAL"
  | "IMPAGO_CONFIRMADO";

export interface UnitCrossCheck {
  biceEnTransito: number;
  crossStatus: PaymentCrossStatus;
}

export function isCutEligible(unit: UnitRecord): boolean {
  if (unit.electrodependienteLey21304) return false;
  if (unit.convenio && unit.convenio.estado === "VIGENTE") return false;
  const baseGgcc = unit.ggccMes > 0 ? unit.ggccMes : 0;
  if (baseGgcc <= 0) return false;
  // Ley N° 21.442 Art. 20: deuda vencida >= 3 x GGCC mensual
  const capitalVencido = unit.saldoAnterior > 0 ? unit.saldoAnterior : unit.saldoPendiente;
  return capitalVencido >= 3 * baseGgcc || unit.mesesMora >= 3;
}

export function getUnitStatus(unit: UnitRecord): UnitStatus {
  if (unit.saldoPendiente <= 50) return "AL_DIA";
  if (isCutEligible(unit)) return "CORTE";
  if (unit.mesesMora >= 2) return "MORA_2M";
  if (unit.mesesMora === 1) return "MORA_1M";
  if (unit.pagadoMes > 0 && unit.saldoPendiente > 50) return "PARCIAL";
  return "PENDIENTE";
}

export function getEquipmentSemaphore(eq: EquipmentItem, today = todayIso()): {
  status: EquipmentStatus;
  daysUntilDue: number | null;
  label: string;
} {
  if (eq.estadoOperativo === "FUERA_DE_SERVICIO") {
    return { status: "VENCIDA", daysUntilDue: null, label: "Fuera de servicio" };
  }
  if (!eq.ultimaMantencionFecha && !eq.proximaMantencionFecha) {
    return { status: "POR_PROGRAMAR", daysUntilDue: null, label: "Por programar" };
  }
  if (!eq.proximaMantencionFecha) {
    return { status: "POR_PROGRAMAR", daysUntilDue: null, label: "Sin fecha próxima" };
  }
  const diff = daysBetween(today, eq.proximaMantencionFecha);
  if (diff < 0) {
    return { status: "VENCIDA", daysUntilDue: diff, label: `Vencida (${Math.abs(diff)}d)` };
  }
  // Semáforo adaptativo según periodicidad (5 / 15 / 30 días)
  const warnThreshold =
    eq.periodicidadDias <= 30 ? 5 : eq.periodicidadDias <= 90 ? 15 : 30;
  if (diff <= warnThreshold || eq.estadoOperativo === "OBSERVACION") {
    return {
      status: "POR_VENCER",
      daysUntilDue: diff,
      label: eq.estadoOperativo === "OBSERVACION" ? "En observación" : `Por vencer (${diff}d)`,
    };
  }
  return { status: "OPERATIVO", daysUntilDue: diff, label: `Operativo (${diff}d)` };
}

export function computeArt5Completeness(units: UnitRecord[]): {
  percentage: number;
  completeCount: number;
  totalCount: number;
} {
  if (units.length === 0) return { percentage: 0, completeCount: 0, totalCount: 0 };
  let completeCount = 0;
  for (const u of units) {
    const hasName = Boolean(u.propietarioNombre.trim());
    const hasRut = Boolean(u.propietarioRut.trim());
    const hasContact = Boolean(u.propietarioEmail.trim() || u.propietarioTelefono.trim());
    if (hasName && hasRut && hasContact) completeCount++;
  }
  return {
    percentage: Math.round((completeCount / units.length) * 100),
    completeCount,
    totalCount: units.length,
  };
}

export function computeUnitPaymentCrossCheck(
  units: UnitRecord[],
  bankMovements: BankMovement[]
): {
  byUnitId: Map<string, UnitCrossCheck>;
  enTransitoBiceTotal: number;
  pagadoKastorCount: number;
  enTransitoCount: number;
  parcialCount: number;
  impagoCount: number;
} {
  const biceByUnit = new Map<string, number>();

  for (const m of bankMovements) {
    if (m.abono <= 0 || m.status === "DIVIDIDO") continue;
    if (m.status !== "DIGITAR_PLATAFORMA" && m.status !== "APROBAR_DICCIONARIO") continue;
    if (m.exportedToMassFile) continue;

    const targetId =
      m.matchedUnitId ||
      (m.suggestedUnitIds && m.suggestedUnitIds.length === 1 ? m.suggestedUnitIds[0] : "");
    if (!targetId) continue;

    biceByUnit.set(targetId, (biceByUnit.get(targetId) || 0) + m.abono);
  }

  const byUnitId = new Map<string, UnitCrossCheck>();
  let enTransitoBiceTotal = 0;
  let pagadoKastorCount = 0;
  let enTransitoCount = 0;
  let parcialCount = 0;
  let impagoCount = 0;

  for (const u of units) {
    const biceEnTransito = biceByUnit.get(u.id) || 0;
    let crossStatus: PaymentCrossStatus;

    if (u.saldoPendiente <= 50) {
      crossStatus = "PAGADO_KASTOR";
      pagadoKastorCount++;
    } else if (biceEnTransito >= u.saldoPendiente - 50) {
      crossStatus = "PAGADO_BICE_FALTA_KASTOR";
      enTransitoCount++;
      enTransitoBiceTotal += biceEnTransito;
    } else if (u.pagadoMes > 0 || biceEnTransito > 0) {
      crossStatus = "PAGO_PARCIAL";
      parcialCount++;
      enTransitoBiceTotal += biceEnTransito;
    } else {
      crossStatus = "IMPAGO_CONFIRMADO";
      impagoCount++;
    }

    byUnitId.set(u.id, { biceEnTransito, crossStatus });
  }

  return {
    byUnitId,
    enTransitoBiceTotal,
    pagadoKastorCount,
    enTransitoCount,
    parcialCount,
    impagoCount,
  };
}

export function computeDashboardMetrics(state: AppState) {
  const period = state.activePeriod;
  const totalEmitido = state.units.reduce((s, u) => s + (u.totalCobradoMes || 0), 0);
  const totalPagadoUnidades = state.units.reduce((s, u) => s + (u.pagadoMes || 0), 0);
  const paymentsInPeriod = state.payments
    .filter((p) => p.periodo === period)
    .reduce((s, p) => s + p.totalPagado, 0);
  const totalRecaudado = Math.max(totalPagadoUnidades, paymentsInPeriod);
  const pctRecaudacion = totalEmitido > 0 ? Math.min(100, (totalRecaudado / totalEmitido) * 100) : 0;

  const cross = computeUnitPaymentCrossCheck(state.units, state.bankMovements);

  let morosidadCopropietarios = 0;
  let morosidadInmobiliaria = 0;
  let alDiaCount = 0;
  let morosasCount = 0;
  let corteCount = 0;

  for (const u of state.units) {
    const st = getUnitStatus(u);
    if (st === "AL_DIA") alDiaCount++;
    if (u.saldoPendiente > 50 && (u.mesesMora > 0 || u.saldoAnterior > 0)) {
      morosasCount++;
      const deuda = u.saldoAnterior > 0 ? u.saldoAnterior : u.saldoPendiente;
      if (u.esPropietarioMayoritario) morosidadInmobiliaria += deuda;
      else morosidadCopropietarios += deuda;
    }
    if (st === "CORTE") corteCount++;
  }

  const morosidadTotal = morosidadCopropietarios + morosidadInmobiliaria;
  const egresosPeriodo = state.expenses
    .filter((e) => e.periodo === period)
    .reduce((s, e) => s + e.monto, 0);
  const mesesCoberturaReserva =
    egresosPeriodo > 0 ? state.buildingProfile.fondoReservaSaldo / egresosPeriodo : 0;

  const latestBankBalance =
    state.bankMovements.find((m) => m.saldoContable > 0)?.saldoContable || 0;
  const pendientesCartola = state.bankMovements.filter(
    (m) =>
      !m.splitParentId &&
      m.abono > 0 &&
      (m.status === "HUERFANO" || m.status === "APROBAR_DICCIONARIO" || m.status === "DIGITAR_PLATAFORMA")
  ).length;

  return {
    totalEmitido,
    totalRecaudado,
    pctRecaudacion,
    alDiaCount,
    morosasCount,
    corteCount,
    morosidadTotal,
    morosidadCopropietarios,
    morosidadInmobiliaria,
    egresosPeriodo,
    mesesCoberturaReserva,
    latestBankBalance,
    pendientesCartola,
    enTransitoBiceTotal: cross.enTransitoBiceTotal,
    enTransitoCount: cross.enTransitoCount,
    parcialCount: cross.parcialCount,
    impagoCount: cross.impagoCount,
  };
}
