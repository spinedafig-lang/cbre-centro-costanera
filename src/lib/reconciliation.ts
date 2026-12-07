import {
  AppState,
  BankMovement,
  PayerDictionaryEntry,
  PaymentRecord,
  ResolvedBankSignature,
  UnitRecord,
} from "@/types/domain";
import { cleanRut, formatRut, makeId, normalizeText, normalizeUnitCode, todayIso } from "./format";
import { ParsedWorkbookResult, inferUnitMeta } from "./excel-parser";

export interface ReconciliationSummary {
  preservedFromMemory: number;
  autoClosedFromPayments: number;
  newMovementsCount: number;
}

export interface HistoryTrainingResult {
  directCreditsAnalyzed: number;
  pairedExact1to1: number;
  pairedMulti2: number;
  pairedMulti3: number;
  totalPaired: number;
  uniqueRutsLearned: number;
  uniquePayersLearned: number;
  multiUnitPayersLearned: number;
  dictionaryTotalAfter: number;
  movementsNewlyIdentified: number;
}

const STOP_WORDS = new Set([
  "SPA",
  "LTDA",
  "LIMITADA",
  "EIRL",
  "S.A",
  "SA",
  "SERVICIOS",
  "INVERSIONES",
  "COMERCIAL",
  "SOCIEDAD",
  "CHILE",
  "DESDE",
  "ABONO",
  "TRANSFERENCIA",
  "BANCO",
  "B.CHILE",
  "BCHILE",
  "SANTANDER",
  "ITAU",
  "BICE",
  "SCOTIABANK",
  "ESTADO",
  "MEDICOS",
  "CLINICA",
  "CONCEPCION",
  "INGENIERIA",
  "CONSTRUCTORA",
  "INMOBILIARIA",
  "GESTION",
  "ASESORIAS",
  "CONSULTORES",
  "EMPRESA",
  "EMPRESAS",
  "CIA",
  "DEL",
  "LAS",
  "LOS",
  "POR",
  "PARA",
  "CON",
  "PROVEEDORES",
  "NOMINA",
  "LINEA",
  "GASTOCOMUN",
  "GASTO",
  "COMUN",
  "PAGO",
  "TERCEROS",
  "INTERNET",
  "CUENTA",
  "ORIGINADOR",
  "REF",
  "CCP",
  "OCT",
  "NOV",
  "DIC",
  "ENE",
  "FEB",
  "MAR",
  "ABR",
  "MAY",
  "JUN",
  "JUL",
  "AGO",
  "SEP",
  "PROVEEDOR",
]);

function significantTokens(name: string): string[] {
  return normalizeText(name)
    .replace(/[^A-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

function daysDiffIso(a: string, b: string): number {
  if (!a || !b) return 9999;
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return 9999;
  return Math.abs(ta - tb) / 86400000;
}

export function parseUnitsFromText(text: string, units: UnitRecord[]): UnitRecord[] {
  if (!text || units.length === 0) return [];
  // Strip timestamps, dates, RUTs, long numbers and banking noise words
  const stripped = normalizeText(text)
    .replace(/\b\d{1,2}\s*:\s*\d{2}(?:\s*:\s*\d{2})?\b/g, " ")
    .replace(/\b\d{1,2}\s*[-/]\s*\d{1,2}(?:\s*[-/]\s*\d{2,4})?\b/g, " ")
    .replace(/\b\d{1,2}\.?\d{3}\.?\d{3}\s*-\s*[\dK]\b/g, " ")
    .replace(/\b\d{7,}\b/g, " ")
    .replace(/\b(GASTOCOMUN|GASTO COMUN|PROVEEDORES|ABONO NOMINA EN LINEA)\b/g, " ");

  const compact = stripped.replace(/[^A-Z0-9]/g, "");
  const matched: UnitRecord[] = [];
  const seen = new Set<string>();

  // Build candidate keys per unit (e.g. "OFICINA 507 A" -> ["OFICINA507A", "OF507A", "507A"])
  for (const u of units) {
    const keys = new Set<string>();
    const rawCompact = normalizeText(u.codigo).replace(/[^A-Z0-9]/g, "");
    if (rawCompact.length >= 4) keys.add(rawCompact);
    if (u.codigoNormalizado.length >= 4) keys.add(u.codigoNormalizado);

    const shortCode = normalizeText(u.codigo)
      .replace(/\b(OFICINA|OF|LOCAL|LOC|BODEGA|BOD|ESTACIONAMIENTO|EST)\b/g, "")
      .replace(/[^A-Z0-9]/g, "");
    // Require both letters & digits for short codes (e.g. "507A", "B432", "E2113") to avoid bare numbers
    if (shortCode.length >= 4 && /[A-Z]/.test(shortCode) && /\d/.test(shortCode)) {
      keys.add(shortCode);
    }

    for (const key of keys) {
      if (compact.includes(key)) {
        if (!seen.has(u.id)) {
          seen.add(u.id);
          matched.push(u);
        }
        break;
      }
    }
  }

  return matched;
}

export function matchPayerInDictionary(
  mov: BankMovement,
  dictionary: PayerDictionaryEntry[]
): PayerDictionaryEntry | null {
  const rutClean = cleanRut(mov.rutDetectado);
  if (rutClean) {
    const byRut = dictionary.find((d) => cleanRut(d.rut) === rutClean);
    if (byRut) return byRut;
  }

  const descNorm = normalizeText(mov.descripcion);
  const movNameNorm = normalizeText(mov.nombreDetectado);
  const movTokens = significantTokens(mov.nombreDetectado || mov.descripcion);

  for (const entry of dictionary) {
    const entryRut = cleanRut(entry.rut);
    // Two distinct verified RUTs must never cross-match via name/keyword fallback
    if (rutClean && entryRut && rutClean !== entryRut) continue;

    // 1. Alias keyword or commercial name >= 5 chars with >= 1 significant token
    const entryNorm = normalizeText(entry.nombreTitular);
    const entryTokens = significantTokens(entry.nombreTitular);
    if (entryNorm.length >= 5 && entryTokens.length >= 1 && (descNorm.includes(entryNorm) || movNameNorm.includes(entryNorm))) {
      return entry;
    }
    for (const kw of entry.aliasKeywords || []) {
      const kwNorm = normalizeText(kw);
      if (kwNorm.length >= 5 && significantTokens(kwNorm).length >= 1 && descNorm.includes(kwNorm)) {
        return entry;
      }
    }
    // 2. >= 2 significant name tokens match
    const overlap = entryTokens.filter((t) => movTokens.includes(t));
    if (overlap.length >= 2) {
      return entry;
    }
  }
  return null;
}

export function classifyBankMovement(
  mov: BankMovement,
  state: AppState
): BankMovement {
  if (mov.abono <= 0) {
    return { ...mov, status: "NO_GGCC", nonGgccCategory: mov.nonGgccCategory || "Cargo bancario" };
  }

  // 0. Check 45-day rolling FIFO memory first
  const mem = state.resolvedSignatures[mov.signatureKey];
  if (mem) {
    return {
      ...mov,
      status: mem.status,
      matchedUnitId: mem.matchedUnitIds[0],
      matchedUnitCode: mem.matchedUnitCodes.join(" + "),
      suggestedUnitIds: mem.matchedUnitIds,
      exportedToMassFile: mem.exportedToMassFile,
      nota: mem.note || "Preservado por memoria de cartola (45 días)",
    };
  }

  const descNorm = normalizeText(mov.descripcion);

  // 1. Gateway check (OtrosPagos / Webpay / etc.)
  const isGateway = state.buildingProfile.gatewayKeywords.some((kw) => {
    const k = normalizeText(kw);
    return k && (descNorm.includes(k) || normalizeText(mov.rutDetectado).includes(k));
  });
  if (isGateway) {
    return {
      ...mov,
      status: "PASARELA",
      nota: "Pasarela automática / recaudador electrónico",
    };
  }

  // 2. Non-GGCC configurable rules
  for (const rule of state.buildingProfile.nonGgccRules) {
    if (!rule.active) continue;
    if (rule.keywords.some((kw) => kw && descNorm.includes(normalizeText(kw)))) {
      return {
        ...mov,
        status: "NO_GGCC",
        nonGgccCategory: rule.category,
        nota: `Regla: ${rule.label}`,
      };
    }
  }

  // 3. Check if already paid in platform payments for the same period & close amount (±$50)
  const matchingPayment = state.payments.find((p) => {
    if (Math.abs(p.totalPagado - mov.abono) > 50) return false;
    const dayDiff = Math.abs(
      Date.parse(`${p.fechaPago}T00:00:00Z`) - Date.parse(`${mov.fecha}T00:00:00Z`)
    );
    return dayDiff <= 5 * 86400000;
  });

  // 4. Dictionary match
  const dictMatch = matchPayerInDictionary(mov, state.payerDictionary);
  if (dictMatch && dictMatch.unitIds.length > 0) {
    const firstUnit = state.units.find((u) => u.id === dictMatch.unitIds[0]);
    // Check if historical payment already settled
    if (
      mov.periodo < state.activePeriod &&
      firstUnit &&
      firstUnit.saldoPendiente <= 50 &&
      firstUnit.ultimoPagoFecha >= mov.fecha
    ) {
      return {
        ...mov,
        status: "HISTORICO",
        matchedUnitId: firstUnit.id,
        matchedUnitCode: firstUnit.codigo,
        nota: "Ciclo previo ya saldado en plataforma",
      };
    }

    if (matchingPayment && dictMatch.unitIds.includes(matchingPayment.unitId)) {
      return {
        ...mov,
        status: "CONCILIADO",
        matchedUnitId: matchingPayment.unitId,
        matchedUnitCode: matchingPayment.unitCode,
        nota: "Conciliado automáticamente con pago registrado",
      };
    }

    return {
      ...mov,
      status: "APROBAR_DICCIONARIO",
      matchedUnitId: dictMatch.unitIds.length === 1 ? dictMatch.unitIds[0] : undefined,
      matchedUnitCode: dictMatch.unitIds.length === 1 ? dictMatch.unitCodes[0] : dictMatch.unitCodes.join(" + "),
      suggestedUnitIds: dictMatch.unitIds,
      suggestionReason:
        dictMatch.unitIds.length > 1
          ? `Multipropiedad en Diccionario${dictMatch.matchesCount ? ` (${dictMatch.matchesCount} pagos históricos)` : ""}: ${dictMatch.unitCodes.join(" + ")}`
          : `${dictMatch.source === "HISTORIAL" ? "RUT/Pagador histórico" : "Diccionario Maestro"}${dictMatch.matchesCount ? ` (${dictMatch.matchesCount} pagos)` : ""}: ${dictMatch.nombreTitular}`,
    };
  }

  // 5. Multi-unit or single-unit parsed from description
  const textUnits = parseUnitsFromText(mov.descripcion, state.units);
  if (textUnits.length > 1) {
    return {
      ...mov,
      status: "APROBAR_DICCIONARIO",
      suggestedUnitIds: textUnits.map((u) => u.id),
      suggestionReason: `Multipropiedad detectada en glosa: ${textUnits.map((u) => u.codigo).join(" + ")}`,
    };
  }
  if (textUnits.length === 1) {
    const u = textUnits[0];
    if (mov.periodo < state.activePeriod && u.saldoPendiente <= 50 && u.ultimoPagoFecha >= mov.fecha) {
      return {
        ...mov,
        status: "HISTORICO",
        matchedUnitId: u.id,
        matchedUnitCode: u.codigo,
        nota: "Ciclo previo ya saldado",
      };
    }
    return {
      ...mov,
      status: "APROBAR_DICCIONARIO",
      matchedUnitId: u.id,
      matchedUnitCode: u.codigo,
      suggestedUnitIds: [u.id],
      suggestionReason: `Unidad detectada en glosa: ${u.codigo}`,
    };
  }

  // 6. Check unit owner/tenant RUT or exact amount ±$50
  const rutClean = cleanRut(mov.rutDetectado);
  if (rutClean) {
    const rutUnit = state.units.find(
      (u) => cleanRut(u.propietarioRut) === rutClean || cleanRut(u.arrendatarioRut) === rutClean
    );
    if (rutUnit) {
      return {
        ...mov,
        status: "APROBAR_DICCIONARIO",
        matchedUnitId: rutUnit.id,
        matchedUnitCode: rutUnit.codigo,
        suggestedUnitIds: [rutUnit.id],
        suggestionReason: `RUT coincide con ficha de ${rutUnit.codigo}`,
      };
    }
  }

  if (matchingPayment) {
    const u = state.units.find((x) => x.id === matchingPayment.unitId);
    if (u && mov.periodo < state.activePeriod && u.saldoPendiente <= 50) {
      return {
        ...mov,
        status: "HISTORICO",
        matchedUnitId: u.id,
        matchedUnitCode: u.codigo,
        nota: "Abono histórico ya reflejado en Informe de Pagos",
      };
    }
    return {
      ...mov,
      status: "CONCILIADO",
      matchedUnitId: matchingPayment.unitId,
      matchedUnitCode: matchingPayment.unitCode,
      nota: `Conciliado por monto y fecha con folio ${matchingPayment.folio || "plataforma"}`,
    };
  }

  // 6b. Owner or tenant name token matching (>= 2 non-stopwords tokens)
  const pToks = significantTokens(mov.nombreDetectado || mov.descripcion);
  if (pToks.length >= 2) {
    let bestScore = 0;
    let bestUnits: UnitRecord[] = [];
    for (const u of state.units) {
      for (const candidateName of [u.propietarioNombre, u.arrendatarioNombre]) {
        if (!candidateName) continue;
        const uToks = significantTokens(candidateName);
        const overlap = pToks.filter((t) => uToks.includes(t)).length;
        if (overlap >= 2 && overlap >= bestScore) {
          if (overlap > bestScore) {
            bestScore = overlap;
            bestUnits = [u];
          } else if (!bestUnits.some((x) => x.id === u.id)) {
            bestUnits.push(u);
          }
        }
      }
    }
    if (bestUnits.length >= 1 && bestUnits.length <= 3) {
      return {
        ...mov,
        status: "APROBAR_DICCIONARIO",
        matchedUnitId: bestUnits.length === 1 ? bestUnits[0].id : undefined,
        matchedUnitCode: bestUnits.map((u) => u.codigo).join(" + "),
        suggestedUnitIds: bestUnits.map((u) => u.id),
        suggestionReason: `Nombre coincide con Propietario/Arrendatario: ${bestUnits.map((u) => u.codigo).join(" + ")}`,
      };
    }
  }

  // 7. Orphan with amount clues ±$50
  const amountMatches = state.units.filter(
    (u) =>
      (u.saldoPendiente > 0 && Math.abs(u.saldoPendiente - mov.abono) <= 50) ||
      (u.ggccMes > 0 && Math.abs(u.ggccMes - mov.abono) <= 50)
  );

  return {
    ...mov,
    status: "HUERFANO",
    suggestedUnitIds: amountMatches.map((u) => u.id),
    suggestionReason:
      amountMatches.length > 0
        ? `Pista de monto (±$50): ${amountMatches.map((u) => u.codigo).join(", ")}`
        : "",
  };
}

export function learnPayerInDictionary(
  dictionary: PayerDictionaryEntry[],
  mov: BankMovement,
  units: UnitRecord[]
): PayerDictionaryEntry[] {
  const rut = mov.rutDetectado ? formatRut(cleanRut(mov.rutDetectado)) : "";
  const nombre = mov.nombreDetectado || mov.descripcion.slice(0, 40);
  const unitIds = units.map((u) => u.id);
  const unitCodes = units.map((u) => u.codigo);

  const existingIdx = dictionary.findIndex(
    (d) =>
      (rut && cleanRut(d.rut) === cleanRut(rut)) ||
      (normalizeText(d.nombreTitular).length >= 5 &&
        normalizeText(d.nombreTitular) === normalizeText(nombre))
  );

  if (existingIdx >= 0) {
    const prev = dictionary[existingIdx];
    const mergedIds = Array.from(new Set([...prev.unitIds, ...unitIds]));
    const mergedCodes = Array.from(new Set([...prev.unitCodes, ...unitCodes]));
    const updated: PayerDictionaryEntry = {
      ...prev,
      rut: prev.rut || rut,
      bancoOrigen: prev.bancoOrigen || mov.bancoOrigen,
      unitIds: mergedIds,
      unitCodes: mergedCodes,
      updatedAt: todayIso(),
    };
    return dictionary.map((d, idx) => (idx === existingIdx ? updated : d));
  }

  const newEntry: PayerDictionaryEntry = {
    id: makeId("dict"),
    rut,
    nombreTitular: nombre,
    aliasKeywords: significantTokens(nombre).slice(0, 3),
    bancoOrigen: mov.bancoOrigen,
    email: units[0]?.propietarioEmail || units[0]?.arrendatarioEmail || "",
    unitIds,
    unitCodes,
    updatedAt: todayIso(),
  };

  return [newEntry, ...dictionary];
}

export function rememberResolvedSignature(
  resolved: Record<string, ResolvedBankSignature>,
  mov: BankMovement,
  status: BankMovement["status"],
  units: UnitRecord[],
  exportedToMassFile = false,
  note = ""
): Record<string, ResolvedBankSignature> {
  return {
    ...resolved,
    [mov.signatureKey]: {
      signatureKey: mov.signatureKey,
      fecha: mov.fecha,
      monto: mov.abono || mov.cargo,
      glosaNorm: normalizeText(mov.descripcion),
      status,
      matchedUnitIds: units.map((u) => u.id),
      matchedUnitCodes: units.map((u) => u.codigo),
      exportedToMassFile,
      resolvedAt: new Date().toISOString(),
      note,
    },
  };
}

export function applyParsedWorkbookToState(
  state: AppState,
  parsed: ParsedWorkbookResult
): { nextState: AppState; summary: ReconciliationSummary } {
  let units = [...state.units];
  let payments = [...state.payments];
  let bankMovements = [...state.bankMovements];
  let resolvedSignatures = { ...state.resolvedSignatures };
  let expenses = [...state.expenses];
  let activePeriod =
    parsed.detectedType === "CARTOLA_BANCARIA" &&
    state.activePeriod &&
    parsed.detectedPeriod &&
    parsed.detectedPeriod < state.activePeriod
      ? state.activePeriod
      : parsed.detectedPeriod || state.activePeriod;
  let preservedFromMemory = 0;
  let autoClosedFromPayments = 0;
  let newMovementsCount = 0;

  const findOrCreateUnit = (codigo: string, partial?: Partial<UnitRecord>): UnitRecord => {
    const norm = normalizeUnitCode(codigo);
    const idx = units.findIndex(
      (u) => u.codigoNormalizado === norm || normalizeText(u.codigo) === normalizeText(codigo)
    );
    if (idx >= 0) return units[idx];
    const meta = inferUnitMeta(codigo);
    const created: UnitRecord = {
      id: makeId("u"),
      codigo,
      codigoNormalizado: norm,
      tipo: partial?.tipo || meta.tipo,
      torre: partial?.torre || meta.torre,
      piso: partial?.piso || meta.piso,
      factorProrrateo: partial?.factorProrrateo || 0,
      propietarioNombre: partial?.propietarioNombre || "",
      propietarioRut: partial?.propietarioRut || "",
      propietarioEmail: partial?.propietarioEmail || "",
      propietarioTelefono: partial?.propietarioTelefono || "",
      arrendatarioNombre: partial?.arrendatarioNombre || "",
      arrendatarioRut: partial?.arrendatarioRut || "",
      arrendatarioEmail: partial?.arrendatarioEmail || "",
      arrendatarioTelefono: partial?.arrendatarioTelefono || "",
      esPropietarioMayoritario: false,
      electrodependienteLey21304: false,
      saldoAFavor: partial?.saldoAFavor || 0,
      saldoAnterior: partial?.saldoAnterior || 0,
      ggccMes: partial?.ggccMes || 0,
      totalCobradoMes: partial?.totalCobradoMes || 0,
      pagadoMes: partial?.pagadoMes || 0,
      saldoPendiente: partial?.saldoPendiente || 0,
      mesesMora: 0,
      detalleMesesMora: [],
      ultimoPagoFecha: partial?.ultimoPagoFecha || "",
      ultimoPagoMonto: partial?.ultimoPagoMonto || 0,
      convenio: null,
      notas: "",
    };
    units.push(created);
    return created;
  };

  if (parsed.detectedType === "COBRANZA_GGCC" && parsed.cobranzaUnits) {
    for (const cu of parsed.cobranzaUnits) {
      if (!cu.codigo) continue;
      const existing = findOrCreateUnit(cu.codigo, cu);
      units = units.map((u) =>
        u.id === existing.id
          ? {
              ...u,
              factorProrrateo: cu.factorProrrateo ?? u.factorProrrateo,
              propietarioNombre: u.propietarioNombre || cu.propietarioNombre || "",
              propietarioEmail: u.propietarioEmail || cu.propietarioEmail || "",
              saldoAFavor: cu.saldoAFavor ?? u.saldoAFavor,
              saldoAnterior: cu.saldoAnterior ?? u.saldoAnterior,
              ggccMes: cu.ggccMes ?? u.ggccMes,
              totalCobradoMes: cu.totalCobradoMes ?? u.totalCobradoMes,
              pagadoMes: cu.pagadoMes ?? u.pagadoMes,
              saldoPendiente: cu.saldoPendiente ?? u.saldoPendiente,
              ultimoPagoFecha: cu.ultimoPagoFecha || u.ultimoPagoFecha,
              ultimoPagoMonto: cu.ultimoPagoMonto || u.ultimoPagoMonto,
            }
          : u
      );
    }
  }

  if (parsed.detectedType === "INFORME_PAGOS" && parsed.payments) {
    const paymentByKey = new Map<string, PaymentRecord>();
    for (const oldP of payments) {
      const k = `${oldP.folio}|${normalizeUnitCode(oldP.unitCode)}|${oldP.fechaPago}`;
      paymentByKey.set(k, oldP);
    }
    for (const p of parsed.payments) {
      const unit = findOrCreateUnit(p.unitCode, { propietarioNombre: p.nombrePagador });
      const k = `${p.folio}|${normalizeUnitCode(unit.codigo)}|${p.fechaPago}`;
      paymentByKey.set(k, { ...p, unitId: unit.id, unitCode: unit.codigo });
    }
    payments = Array.from(paymentByKey.values()).sort((a, b) =>
      b.fechaPago.localeCompare(a.fechaPago)
    );

    // Recalculate unit last payment & period payments
    const targetPeriod = parsed.detectedPeriod || activePeriod;
    const paidByUnit = new Map<string, number>();
    const latestByUnit = new Map<string, PaymentRecord>();
    for (const p of payments) {
      if (p.periodo === targetPeriod) {
        paidByUnit.set(p.unitId, (paidByUnit.get(p.unitId) || 0) + p.totalPagado);
      }
      const prev = latestByUnit.get(p.unitId);
      if (!prev || p.fechaPago > prev.fechaPago) {
        latestByUnit.set(p.unitId, p);
      }
    }
    units = units.map((u) => {
      const pagado = paidByUnit.get(u.id);
      const latest = latestByUnit.get(u.id);
      const nextPagado = pagado !== undefined ? pagado : u.pagadoMes;
      return {
        ...u,
        pagadoMes: nextPagado,
        saldoPendiente: Math.max(0, u.totalCobradoMes - nextPagado),
        ultimoPagoFecha: latest?.fechaPago || u.ultimoPagoFecha,
        ultimoPagoMonto: latest?.totalPagado || u.ultimoPagoMonto,
      };
    });
  }

  if (parsed.detectedType === "MOROSIDAD" && parsed.morosity) {
    // Reset morosity counts only for units updated, or update matching units
    const moroMap = new Map(parsed.morosity.map((m) => [m.unitNormalized, m]));
    for (const m of parsed.morosity) {
      findOrCreateUnit(m.unitCode, { propietarioNombre: m.nombre });
    }
    units = units.map((u) => {
      const m = moroMap.get(u.codigoNormalizado);
      if (!m) return { ...u, mesesMora: 0, detalleMesesMora: [] };
      return {
        ...u,
        mesesMora: m.cantidadMeses,
        detalleMesesMora: m.detalleMeses,
        saldoAnterior: Math.max(u.saldoAnterior, m.montoTotalMora),
        saldoPendiente: Math.max(u.saldoPendiente, m.montoTotalMora),
      };
    });
  }

  if (parsed.detectedType === "DIRECTORIO" && parsed.directory) {
    for (const d of parsed.directory) {
      if (!d.unitCode || d.unitCode === "." || d.unitCode === "--") continue;
      const u = findOrCreateUnit(d.unitCode, d);
      units = units.map((item) =>
        item.id === u.id
          ? {
              ...item,
              propietarioNombre: d.propietarioNombre || item.propietarioNombre,
              propietarioRut: d.propietarioRut || item.propietarioRut,
              propietarioEmail: d.propietarioEmail || item.propietarioEmail,
              propietarioTelefono: d.propietarioTelefono || item.propietarioTelefono,
              arrendatarioNombre: d.arrendatarioNombre || item.arrendatarioNombre,
              arrendatarioRut: d.arrendatarioRut || item.arrendatarioRut,
              arrendatarioEmail: d.arrendatarioEmail || item.arrendatarioEmail,
              arrendatarioTelefono: d.arrendatarioTelefono || item.arrendatarioTelefono,
            }
          : item
      );
    }
  }

  if (parsed.detectedType === "EGRESOS" && parsed.expenses) {
    const existingExp = new Set(
      expenses.map((e) => `${e.fecha}|${e.documentoNumero}|${e.monto}|${e.proveedor}`)
    );
    const toAdd = parsed.expenses.filter(
      (e) => !existingExp.has(`${e.fecha}|${e.documentoNumero}|${e.monto}|${e.proveedor}`)
    );
    expenses = [...toAdd, ...expenses];
  }

  const intermediateState: AppState = {
    ...state,
    activePeriod,
    units,
    payments,
    expenses,
    resolvedSignatures,
  };

  if (parsed.detectedType === "CARTOLA_BANCARIA" && parsed.bankMovements) {
    // Keep any existing split children or movements from outside the new cartola range,
    // and merge new cartola movements preserving 45-day resolvedSignatures memory
    const existingBySig = new Map(bankMovements.map((m) => [m.signatureKey, m]));
    const classifiedIncoming: BankMovement[] = [];

    for (const rawMov of parsed.bankMovements) {
      const inMemory = resolvedSignatures[rawMov.signatureKey];
      const existing = existingBySig.get(rawMov.signatureKey);
      if (inMemory) {
        preservedFromMemory++;
      } else if (existing && existing.status !== "HUERFANO" && existing.status !== "APROBAR_DICCIONARIO") {
        preservedFromMemory++;
      }

      const classified = classifyBankMovement(rawMov, intermediateState);
      if (existing?.splitChildrenIds) {
        classified.splitChildrenIds = existing.splitChildrenIds;
        classified.status = "DIVIDIDO";
      }
      classifiedIncoming.push(classified);
      newMovementsCount++;
    }

    // Preserve split child rows whose parent is DIVIDIDO
    const splitChildren = bankMovements.filter((m) => Boolean(m.splitParentId));
    const incomingSigs = new Set(classifiedIncoming.map((m) => m.signatureKey));
    const olderMovements = bankMovements.filter(
      (m) => !m.splitParentId && !incomingSigs.has(m.signatureKey)
    );
    bankMovements = [...classifiedIncoming, ...splitChildren, ...olderMovements];
  }

  // Auto-close open DIGITAR_PLATAFORMA movements if unit now shows paid (saldoPendiente <= 50)
  if (parsed.detectedType === "COBRANZA_GGCC" || parsed.detectedType === "INFORME_PAGOS") {
    const unitMap = new Map(units.map((u) => [u.id, u]));
    bankMovements = bankMovements.map((m) => {
      if (m.status !== "DIGITAR_PLATAFORMA" || !m.matchedUnitId) return m;
      const u = unitMap.get(m.matchedUnitId);
      if (u && u.saldoPendiente <= 50 && u.pagadoMes > 0) {
        autoClosedFromPayments++;
        resolvedSignatures = rememberResolvedSignature(
          resolvedSignatures,
          m,
          "CONCILIADO",
          [u],
          true,
          "Cerrado automáticamente al importar Recaudación/Pagos"
        );
        return {
          ...m,
          status: "CONCILIADO",
          exportedToMassFile: true,
          nota: "Cerrado automáticamente tras importar pagos de Kastor",
        };
      }
      return m;
    });
  }

  const nextState: AppState = {
    ...intermediateState,
    bankMovements,
    resolvedSignatures,
    isDemoData: false,
    auditLog: [
      {
        id: makeId("aud"),
        timestamp: new Date().toISOString(),
        modulo: "Importador",
        accion: `Importación ${parsed.detectedType}`,
        detalle: `${parsed.fileName} (${parsed.rowCount} filas). Preservados 45d: ${preservedFromMemory}, cerrados auto: ${autoClosedFromPayments}.`,
      },
      ...state.auditLog,
    ],
  };

  return {
    nextState,
    summary: {
      preservedFromMemory,
      autoClosedFromPayments,
      newMovementsCount,
    },
  };
}

const GENERIC_PAYER_NAMES = new Set([
  "ABONO NOMINA EN LINEA",
  "NOMINA EN LINEA",
  "DEPOSITO",
  "DEPOSITOS CON DOCUMENTOS",
  "PAGO PROVEEDORES",
  "TRANSFERENCIA",
]);

export function trainDictionaryFromHistory(state: AppState): {
  nextState: AppState;
  stats: HistoryTrainingResult;
} {
  const unitById = new Map(state.units.map((u) => [u.id, u]));
  const unitByNorm = new Map(state.units.map((u) => [u.codigoNormalizado, u]));

  const resolvePaymentUnit = (p: PaymentRecord): UnitRecord | undefined => {
    if (p.unitId && unitById.has(p.unitId)) return unitById.get(p.unitId);
    const norm = normalizeUnitCode(p.unitCode);
    return norm ? unitByNorm.get(norm) : undefined;
  };

  const validPayments = state.payments
    .map((p) => {
      const unit = resolvePaymentUnit(p);
      return unit ? { ...p, unitId: unit.id, unitCode: unit.codigo } : null;
    })
    .filter((p): p is PaymentRecord => {
      if (!p || p.totalPagado <= 0 || !p.fechaPago) return false;
      if (/otros\s*pagos|webpay|khipu/i.test(p.formaPago || "")) return false;
      return true;
    });

  const directCredits = state.bankMovements.filter((m) => {
    if (m.abono <= 0 || m.splitParentId || !m.fecha) return false;
    if (m.status === "PASARELA" || m.status === "NO_GGCC") return false;
    const descNorm = normalizeText(m.descripcion);
    const isGw = state.buildingProfile.gatewayKeywords.some((kw) => {
      const k = normalizeText(kw);
      return k && (descNorm.includes(k) || normalizeText(m.rutDetectado).includes(k));
    });
    return !isGw;
  });

  type LearnedBucket = {
    rut: string;
    nombre: string;
    bancoOrigen: string;
    unitCounts: Map<string, number>;
    matchesCount: number;
  };

  const learnedByRut = new Map<string, LearnedBucket>();
  const learnedByName = new Map<string, LearnedBucket>();

  const recordMatch = (mov: BankMovement, matchedUnitIds: string[]) => {
    const rutClean = cleanRut(mov.rutDetectado);
    const formattedRut = rutClean ? formatRut(rutClean) : "";
    const rawName = (mov.nombreDetectado || "").replace(/\s+/g, " ").trim();
    const normName = normalizeText(rawName);
    const validName =
      normName.length >= 5 &&
      !GENERIC_PAYER_NAMES.has(normName) &&
      !/originador|nomina|gastocomun|proveedor|deposito|cheque|ref:/i.test(rawName) &&
      significantTokens(rawName).length >= 2;

    if (rutClean) {
      let bucket = learnedByRut.get(rutClean);
      if (!bucket) {
        bucket = {
          rut: formattedRut,
          nombre: rawName || formattedRut,
          bancoOrigen: mov.bancoOrigen || "",
          unitCounts: new Map(),
          matchesCount: 0,
        };
        learnedByRut.set(rutClean, bucket);
      }
      if (rawName && (!bucket.nombre || bucket.nombre === formattedRut)) {
        bucket.nombre = rawName;
      }
      if (mov.bancoOrigen && !bucket.bancoOrigen) bucket.bancoOrigen = mov.bancoOrigen;
      bucket.matchesCount += 1;
      for (const uid of matchedUnitIds) {
        bucket.unitCounts.set(uid, (bucket.unitCounts.get(uid) || 0) + 1);
      }
    } else if (validName) {
      let bucket = learnedByName.get(normName);
      if (!bucket) {
        bucket = {
          rut: "",
          nombre: rawName,
          bancoOrigen: mov.bancoOrigen || "",
          unitCounts: new Map(),
          matchesCount: 0,
        };
        learnedByName.set(normName, bucket);
      }
      if (mov.bancoOrigen && !bucket.bancoOrigen) bucket.bancoOrigen = mov.bancoOrigen;
      bucket.matchesCount += 1;
      for (const uid of matchedUnitIds) {
        bucket.unitCounts.set(uid, (bucket.unitCounts.get(uid) || 0) + 1);
      }
    }
  };

  let pairedExact1to1 = 0;
  let pairedMulti2 = 0;
  let pairedMulti3 = 0;

  for (const mov of directCredits) {
    const near = validPayments.filter((p) => daysDiffIso(p.fechaPago, mov.fecha) <= 10);
    if (near.length === 0) continue;

    // Pass 1: 1-to-1 exact (±$50) pointing unambiguously to 1 unit
    const exact1 = near.filter((p) => Math.abs(p.totalPagado - mov.abono) <= 50);
    if (exact1.length > 0) {
      const distinctUnits = Array.from(new Set(exact1.map((p) => p.unitId)));
      if (distinctUnits.length === 1) {
        pairedExact1to1 += 1;
        recordMatch(mov, distinctUnits);
        continue;
      }
    }

    // Pass 2: 2-unit multipropiedad sum (±$50, both payments within 2 days of each other)
    const pairs2: string[][] = [];
    for (let i = 0; i < near.length; i++) {
      for (let j = i + 1; j < near.length; j++) {
        if (near[i].unitId === near[j].unitId) continue;
        if (
          daysDiffIso(near[i].fechaPago, near[j].fechaPago) <= 2 &&
          Math.abs(near[i].totalPagado + near[j].totalPagado - mov.abono) <= 50
        ) {
          pairs2.push([near[i].unitId, near[j].unitId].sort());
        }
      }
    }
    if (pairs2.length > 0) {
      const uniquePairKeys = new Set(pairs2.map((pair) => pair.join("|")));
      if (uniquePairKeys.size === 1) {
        pairedMulti2 += 1;
        recordMatch(mov, pairs2[0]);
        continue;
      }
    }

    // Pass 3: 3-unit multipropiedad sum on the same payment date (within <= 7d of credit)
    const sameDayPool = near.filter((p) => daysDiffIso(p.fechaPago, mov.fecha) <= 7);
    const triples3: string[][] = [];
    for (let i = 0; i < sameDayPool.length; i++) {
      for (let j = i + 1; j < sameDayPool.length; j++) {
        if (sameDayPool[j].fechaPago !== sameDayPool[i].fechaPago) continue;
        for (let k = j + 1; k < sameDayPool.length; k++) {
          if (sameDayPool[k].fechaPago !== sameDayPool[i].fechaPago) continue;
          const uids = Array.from(
            new Set([sameDayPool[i].unitId, sameDayPool[j].unitId, sameDayPool[k].unitId])
          );
          if (uids.length < 3) continue;
          if (
            Math.abs(
              sameDayPool[i].totalPagado +
                sameDayPool[j].totalPagado +
                sameDayPool[k].totalPagado -
                mov.abono
            ) <= 50
          ) {
            triples3.push(uids.sort());
          }
        }
      }
    }
    if (triples3.length > 0) {
      const uniqueTripleKeys = new Set(triples3.map((tr) => tr.join("|")));
      if (uniqueTripleKeys.size === 1) {
        pairedMulti3 += 1;
        recordMatch(mov, triples3[0]);
      }
    }
  }

  // Merge learned buckets into payerDictionary
  let nextDict = [...state.payerDictionary];
  const upsertBucket = (bucket: LearnedBucket) => {
    const bucketUnitIds = Array.from(bucket.unitCounts.keys()).filter((id) => unitById.has(id));
    if (bucketUnitIds.length === 0) return;
    const bucketUnitCodes = bucketUnitIds
      .map((id) => unitById.get(id)?.codigo || "")
      .filter(Boolean);

    const rutClean = cleanRut(bucket.rut);
    const nameNorm = normalizeText(bucket.nombre);
    const idx = nextDict.findIndex(
      (d) =>
        (rutClean && cleanRut(d.rut) === rutClean) ||
        (nameNorm.length >= 5 && normalizeText(d.nombreTitular) === nameNorm)
    );

    if (idx >= 0) {
      const prev = nextDict[idx];
      const mergedIds = Array.from(new Set([...prev.unitIds, ...bucketUnitIds]));
      const mergedCodes = Array.from(new Set([...prev.unitCodes, ...bucketUnitCodes]));
      nextDict[idx] = {
        ...prev,
        rut: prev.rut || bucket.rut,
        nombreTitular:
          prev.nombreTitular && prev.nombreTitular !== prev.rut
            ? prev.nombreTitular
            : bucket.nombre,
        bancoOrigen: prev.bancoOrigen || bucket.bancoOrigen,
        unitIds: mergedIds,
        unitCodes: mergedCodes,
        matchesCount: Math.max(prev.matchesCount || 0, bucket.matchesCount),
        source: prev.source || "HISTORIAL",
        updatedAt: todayIso(),
      };
    } else {
      const firstUnit = unitById.get(bucketUnitIds[0]);
      nextDict.unshift({
        id: makeId("dict"),
        rut: bucket.rut,
        nombreTitular: bucket.nombre,
        aliasKeywords: significantTokens(bucket.nombre).slice(0, 3),
        bancoOrigen: bucket.bancoOrigen,
        email: firstUnit?.propietarioEmail || firstUnit?.arrendatarioEmail || "",
        unitIds: bucketUnitIds,
        unitCodes: bucketUnitCodes,
        matchesCount: bucket.matchesCount,
        source: "HISTORIAL",
        updatedAt: todayIso(),
      });
    }
  };

  for (const bucket of learnedByRut.values()) upsertBucket(bucket);
  for (const bucket of learnedByName.values()) upsertBucket(bucket);

  // Re-classify open movements (HUERFANO / APROBAR_DICCIONARIO) with enriched dictionary
  const enrichedState: AppState = {
    ...state,
    payerDictionary: nextDict,
  };

  let movementsNewlyIdentified = 0;
  const nextMovements = state.bankMovements.map((m) => {
    if (m.abono <= 0 || m.splitParentId) return m;
    if (m.status !== "HUERFANO" && m.status !== "APROBAR_DICCIONARIO") return m;

    const lockedMem = state.resolvedSignatures[m.signatureKey];
    if (
      lockedMem &&
      (lockedMem.status === "CONCILIADO" ||
        lockedMem.status === "DIGITAR_PLATAFORMA" ||
        lockedMem.status === "DIVIDIDO" ||
        lockedMem.status === "NO_GGCC")
    ) {
      return m;
    }

    const reclassified = classifyBankMovement(m, enrichedState);
    if (m.status === "HUERFANO" && reclassified.status !== "HUERFANO") {
      movementsNewlyIdentified += 1;
    }
    return reclassified;
  });

  const multiUnitPayersLearned =
    Array.from(learnedByRut.values()).filter((b) => b.unitCounts.size > 1).length +
    Array.from(learnedByName.values()).filter((b) => b.unitCounts.size > 1).length;

  const stats: HistoryTrainingResult = {
    directCreditsAnalyzed: directCredits.length,
    pairedExact1to1,
    pairedMulti2,
    pairedMulti3,
    totalPaired: pairedExact1to1 + pairedMulti2 + pairedMulti3,
    uniqueRutsLearned: learnedByRut.size,
    uniquePayersLearned: learnedByRut.size + learnedByName.size,
    multiUnitPayersLearned,
    dictionaryTotalAfter: nextDict.length,
    movementsNewlyIdentified,
  };

  const nextState: AppState = {
    ...enrichedState,
    bankMovements: nextMovements,
    auditLog: [
      {
        id: makeId("aud"),
        timestamp: new Date().toISOString(),
        modulo: "Conciliación",
        accion: "Auto-entrenamiento Histórico",
        detalle: `${stats.totalPaired}/${stats.directCreditsAnalyzed} transferencias emparejadas (${stats.uniqueRutsLearned} RUTs, ${stats.multiUnitPayersLearned} multipropiedad). Resueltos nuevos: ${stats.movementsNewlyIdentified}.`,
      },
      ...state.auditLog,
    ],
  };

  return { nextState, stats };
}
