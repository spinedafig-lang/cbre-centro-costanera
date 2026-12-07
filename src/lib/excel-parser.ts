import * as XLSX from "xlsx";
import {
  BankMovement,
  ExpenseRecord,
  PaymentRecord,
  UnitRecord,
} from "@/types/domain";
import {
  cleanRut,
  extractRutFromText,
  formatRut,
  makeId,
  normalizeText,
  normalizeUnitCode,
  todayIso,
} from "./format";

export type DetectedSheetType =
  | "COBRANZA_GGCC"
  | "INFORME_PAGOS"
  | "MOROSIDAD"
  | "CARTOLA_BANCARIA"
  | "EGRESOS"
  | "DIRECTORIO"
  | "DESCONOCIDO";

export interface ParsedMorosityEntry {
  unitCode: string;
  unitNormalized: string;
  nombre: string;
  cantidadMeses: number;
  detalleMeses: { mes: string; monto: number }[];
  montoTotalMora: number;
}

export interface ParsedDirectoryEntry {
  unitCode: string;
  unitNormalized: string;
  propietarioNombre: string;
  propietarioRut: string;
  propietarioEmail: string;
  propietarioTelefono: string;
  arrendatarioNombre: string;
  arrendatarioRut: string;
  arrendatarioEmail: string;
  arrendatarioTelefono: string;
}

export interface ParsedWorkbookResult {
  fileName: string;
  sheetName: string;
  detectedType: DetectedSheetType;
  detectedPeriod: string;
  headers: string[];
  rowCount: number;
  warnings: string[];
  cobranzaUnits?: Partial<UnitRecord>[];
  payments?: PaymentRecord[];
  morosity?: ParsedMorosityEntry[];
  bankMovements?: BankMovement[];
  expenses?: ExpenseRecord[];
  directory?: ParsedDirectoryEntry[];
  previewRows: string[][];
}

const SPANISH_MONTHS: Record<string, string> = {
  enero: "01",
  febrero: "02",
  marzo: "03",
  abril: "04",
  mayo: "05",
  junio: "06",
  julio: "07",
  agosto: "08",
  septiembre: "09",
  setiembre: "09",
  octubre: "10",
  noviembre: "11",
  diciembre: "12",
};

export function parseClNumber(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? Math.round(val) : 0;
  const raw = String(val ?? "").trim();
  if (!raw || raw === "-" || raw === "—") return 0;
  // Handle Chilean thousands separator vs decimal comma (e.g. "16.498.724" or "128984" or "0,0000%")
  let s = raw.replace(/[$%\s]/g, "");
  if (/^\-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\-?\d+,\d+$/.test(s)) {
    s = s.replace(",", ".");
  } else {
    s = s.replace(/,/g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function parseClFloat(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  const raw = String(val ?? "").replace(/[%\s]/g, "").trim();
  if (!raw) return 0;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function parseSpanishDate(text: string): string | null {
  const clean = normalizeText(text).toLowerCase();
  const m = clean.match(/(\d{1,2})\s+de\s+([a-záéíóú]+)\s+(?:de\s+)?(\d{4})/i);
  if (m) {
    const day = m[1].padStart(2, "0");
    const month = SPANISH_MONTHS[m[2]] || "01";
    return `${m[3]}-${month}-${day}`;
  }
  return null;
}

export function parseAnyDate(val: unknown, fallbackYear?: number, rangeStart?: string | null, rangeEnd?: string | null): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, "0");
    const d = String(val.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(val ?? "").trim();
  if (!s || s === "-") return "";

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10);
  }
  // DD-MM-YYYY or DD/MM/YYYY
  const dmy4 = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy4) {
    return `${dmy4[3]}-${dmy4[2].padStart(2, "0")}-${dmy4[1].padStart(2, "0")}`;
  }
  // DD-MM or DD/MM (Banco BICE)
  const dm = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (dm) {
    const day = dm[1].padStart(2, "0");
    const month = dm[2].padStart(2, "0");
    let year = fallbackYear || new Date().getFullYear();
    if (rangeStart && rangeEnd) {
      const startY = Number(rangeStart.slice(0, 4));
      const startM = Number(rangeStart.slice(5, 7));
      const endY = Number(rangeEnd.slice(0, 4));
      const endM = Number(rangeEnd.slice(5, 7));
      const curM = Number(month);
      if (startY !== endY) {
        year = curM >= startM ? startY : endY;
      } else {
        year = endY || startY;
      }
      void endM;
    }
    return `${year}-${month}-${day}`;
  }
  return "";
}

export function inferUnitMeta(codigo: string): {
  tipo: UnitRecord["tipo"];
  torre: string;
  piso: string;
} {
  const norm = normalizeText(codigo);
  let tipo: UnitRecord["tipo"] = "OTRO";
  if (norm.includes("OFICINA") || norm.startsWith("OF")) tipo = "OFICINA";
  else if (norm.includes("LOCAL") || norm.startsWith("LOC")) tipo = "LOCAL";
  else if (norm.startsWith("B-") || norm.startsWith("B ") || norm.includes("BOD")) tipo = "BODEGA";
  else if (norm.startsWith("E-") || norm.startsWith("E ") || norm.includes("EST")) tipo = "ESTACIONAMIENTO";

  let torre = "General";
  if (/\bA\b/.test(norm) || /\d+A\b/.test(norm)) torre = "Torre A";
  else if (/\bB\b/.test(norm) || /\d+B\b/.test(norm)) torre = "Torre B";
  else if (tipo === "LOCAL") torre = "Placa Comercial";
  else if (tipo === "BODEGA" || tipo === "ESTACIONAMIENTO") torre = "Subterráneo";

  let piso = "1";
  const pisoMatch = norm.match(/(\d)\s*(?:DO|ER|TO|VO|NO)?\s*PISO/);
  if (pisoMatch) {
    piso = pisoMatch[1];
  } else {
    const numMatch = norm.match(/\b(\d{3,4})\b/);
    if (numMatch) {
      const n = numMatch[1];
      piso = n.length === 4 ? n.slice(0, 2) : n.slice(0, 1);
    } else if (tipo === "BODEGA" || tipo === "ESTACIONAMIENTO") {
      piso = "-1";
    }
  }

  return { tipo, torre, piso };
}

function cleanBiceDescription(desc: string): string {
  return String(desc || "")
    .replace(/#sharp;/gi, "Ñ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractBankOrigin(desc: string): string {
  const m = desc.match(/desde\s+([A-Za-zÀ-ÿ.\s]{2,24}?)\s+(?:el\s+\d|$)/i);
  if (m) return m[1].trim();
  const norm = normalizeText(desc);
  if (norm.includes("B.CHILE") || norm.includes("BANCO DE CHILE")) return "Banco de Chile";
  if (norm.includes("SANTANDER")) return "Santander";
  if (norm.includes("ITAU")) return "Itaú";
  if (norm.includes("BCI")) return "BCI";
  if (norm.includes("SCOTIABANK")) return "Scotiabank";
  if (norm.includes("ESTADO")) return "BancoEstado";
  if (norm.includes("B.BICE") || norm.includes("BICE")) return "Banco BICE";
  return "";
}

function extractPayerName(desc: string): string {
  const cleaned = cleanBiceDescription(desc);
  const m = cleaned.match(/transferencia\s+de\s+(.+?)\s+R\s*u\s*t/i);
  if (m) return m[1].replace(/\s+/g, " ").trim();
  const m2 = cleaned.match(/transferencia\s+de\s+(.+?)\s+desde/i);
  if (m2) return m2[1].replace(/\s+/g, " ").trim();
  const mCca = cleaned.match(
    /originador\s+r\s*u\s*t\s*:?\s*[\d.\s-]+[\dkK]\s+(?:nombre|raz[oó]n\s*social)\s*:?\s*([^(]+)/i
  );
  if (mCca) return mCca[1].replace(/\s+/g, " ").trim();
  return "";
}

export function buildBankSignature(
  fecha: string,
  monto: number,
  descripcion: string,
  fifoCounter: Map<string, number>
): string {
  const glosaNorm = normalizeText(descripcion);
  const base = `${fecha}|${Math.round(monto)}|${glosaNorm}`;
  const count = (fifoCounter.get(base) || 0) + 1;
  fifoCounter.set(base, count);
  return `${base}#${count}`;
}

export function parseWorkbookBuffer(buffer: ArrayBuffer, fileName: string): ParsedWorkbookResult {
  const wb = XLSX.read(buffer, { type: "array", cellDates: true });
  const sheetName = wb.SheetNames[0] || "Sheet1";
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });

  const normRow = (r: unknown[]) => r.map((c) => normalizeText(String(c ?? "")));
  const warnings: string[] = [];

  // 1) Detectar fila de cabecera y tipo de planilla
  let headerIdx = -1;
  let detectedType: DetectedSheetType = "DESCONOCIDO";
  let detectedPeriod = "";
  let rangeStart: string | null = null;
  let rangeEnd: string | null = null;

  for (let i = 0; i < Math.min(25, rows.length); i++) {
    const row = rows[i] || [];
    const nRow = normRow(row);
    const joined = nRow.join(" | ");

    // Buscar período en metadatos Kastor ("Ultimo Prorrateo : Noviembre-2026")
    const prorrMatch = joined.match(/PRORRATEO\s*:\s*([A-Z]+)-(\d{4})/);
    if (prorrMatch) {
      const mNum = SPANISH_MONTHS[prorrMatch[1].toLowerCase()];
      if (mNum) detectedPeriod = `${prorrMatch[2]}-${mNum}`;
    }

    // Buscar Desde / Hasta en cartola Banco BICE
    for (let c = 0; c < row.length; c++) {
      const cellStr = String(row[c] ?? "");
      if (normalizeText(cellStr) === "DESDE" && rows[i + 1]?.[c]) {
        rangeStart = parseSpanishDate(String(rows[i + 1][c]));
      }
      if (normalizeText(cellStr) === "HASTA" && rows[i + 1]?.[c]) {
        rangeEnd = parseSpanishDate(String(rows[i + 1][c]));
      }
    }

    // Detectar headers
    if (
      nRow.includes("UNIDAD") &&
      (nRow.includes("GASTOS DEL MES") || nRow.includes("MONTO PAGO"))
    ) {
      headerIdx = i;
      detectedType = "COBRANZA_GGCC";
      break;
    }
    if (
      (nRow.includes("UNIDADES") || nRow.includes("UNIDAD")) &&
      nRow.includes("FOLIO") &&
      nRow.includes("FECHA PAGO") &&
      nRow.includes("GASTO COMUN")
    ) {
      headerIdx = i;
      detectedType = "INFORME_PAGOS";
      break;
    }
    if (
      nRow.includes("UNIDAD") &&
      (nRow.includes("CANTIDAD DE MESES EN MORA") || nRow.includes("MONTO TOTAL MORA"))
    ) {
      headerIdx = i;
      detectedType = "MOROSIDAD";
      break;
    }
    if (
      nRow.some((h) => h === "FECHA" || h === "FECHA MOVIMIENTO") &&
      nRow.some((h) => h.includes("DESCRIPCION") || h.includes("GLOSA") || h.includes("DETALLE")) &&
      nRow.some((h) => h.includes("ABONO") || h.includes("CARGO") || h.includes("DEPOSITO"))
    ) {
      headerIdx = i;
      detectedType = "CARTOLA_BANCARIA";
      break;
    }
    if (
      nRow.some((h) => h.includes("PROVEEDOR")) &&
      nRow.some((h) => h.includes("MONTO") || h.includes("TOTAL"))
    ) {
      headerIdx = i;
      detectedType = "EGRESOS";
      break;
    }
    if (
      nRow.some((h) => h === "UNIDAD" || h === "UNIDADES" || h === "PROPIEDAD") &&
      nRow.some((h) => h.includes("PROPIETARIO") || h.includes("COPROPIETARIO") || h.includes("CORREO") || h.includes("EMAIL"))
    ) {
      headerIdx = i;
      detectedType = "DIRECTORIO";
      break;
    }
  }

  if (rangeEnd && !detectedPeriod) {
    detectedPeriod = rangeEnd.slice(0, 7);
  }

  if (headerIdx === -1) {
    warnings.push("No se reconoció automáticamente la fila de encabezados de la planilla.");
    return {
      fileName,
      sheetName,
      detectedType: "DESCONOCIDO",
      detectedPeriod: detectedPeriod || todayIso().slice(0, 7),
      headers: [],
      rowCount: rows.length,
      warnings,
      previewRows: rows.slice(0, 10).map((r) => (r || []).slice(0, 10).map((c) => String(c ?? ""))),
    };
  }

  const headers = (rows[headerIdx] || []).map((c) => String(c ?? "").trim());
  const headersNorm = headers.map((h) => normalizeText(h));
  const dataRows = rows.slice(headerIdx + 1);
  const previewRows = [
    headers.slice(0, 10),
    ...dataRows.slice(0, 8).map((r) => (r || []).slice(0, 10).map((c) => String(c ?? ""))),
  ];

  const colIdx = (...candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headersNorm.findIndex((h) => h === c || h.includes(c));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  if (detectedType === "COBRANZA_GGCC") {
    const iNombre = colIdx("NOMBRES Y APELLIDOS", "NOMBRE");
    const iUnidad = colIdx("UNIDAD");
    const iFactor = colIdx("FACTOR");
    const iSaldoFavor = colIdx("SALDO A FAVOR");
    const iSaldoAnt = colIdx("TOTAL SALDO ANTERIOR");
    const iGastosMes = colIdx("GASTOS DEL MES");
    const iTotal = colIdx("TOTAL");
    const iMontoPago = colIdx("MONTO PAGO");
    const iFechaPago = colIdx("FECHA PAGO");

    const cobranzaUnits: Partial<UnitRecord>[] = [];
    let skippedPlaceholders = 0;

    for (const row of dataRows) {
      if (!row) continue;
      const unidadRaw = String(row[iUnidad] ?? "").trim();
      const nombreRaw = String(row[iNombre] ?? "").replace(/\s*\.\s*$/, "").trim();
      if (!unidadRaw || normalizeText(unidadRaw) === "TOTALES") continue;

      const factor = parseClFloat(row[iFactor]);
      const saldoAFavor = parseClNumber(row[iSaldoFavor]);
      const saldoAnterior = parseClNumber(row[iSaldoAnt]);
      const ggccMes = parseClNumber(row[iGastosMes]);
      const totalCobrado = parseClNumber(row[iTotal]);
      const montoPago = parseClNumber(row[iMontoPago]);
      const fechaPago = parseAnyDate(row[iFechaPago]);

      // Kastor incluye filas de nombres sueltos con Unidad="." o igual al nombre y total 0
      const isPlaceholder =
        unidadRaw === "." ||
        (normalizeText(unidadRaw) === normalizeText(nombreRaw) && totalCobrado === 0 && ggccMes === 0 && saldoAnterior === 0);
      if (isPlaceholder) {
        skippedPlaceholders++;
        continue;
      }

      const meta = inferUnitMeta(unidadRaw);
      const saldoPendiente = Math.max(0, totalCobrado - montoPago);
      const possibleEmail = nombreRaw.includes("@") ? nombreRaw : "";

      cobranzaUnits.push({
        codigo: unidadRaw,
        codigoNormalizado: normalizeUnitCode(unidadRaw),
        tipo: meta.tipo,
        torre: meta.torre,
        piso: meta.piso,
        factorProrrateo: factor,
        propietarioNombre: possibleEmail ? "" : nombreRaw,
        propietarioEmail: possibleEmail,
        saldoAFavor,
        saldoAnterior,
        ggccMes,
        totalCobradoMes: totalCobrado,
        pagadoMes: montoPago,
        saldoPendiente,
        ultimoPagoFecha: fechaPago,
        ultimoPagoMonto: montoPago,
      });
    }

    if (skippedPlaceholders > 0) {
      warnings.push(`Se omitieron ${skippedPlaceholders} filas auxiliares sin código de unidad (".") de Kastor.`);
    }

    return {
      fileName,
      sheetName,
      detectedType,
      detectedPeriod: detectedPeriod || todayIso().slice(0, 7),
      headers,
      rowCount: cobranzaUnits.length,
      warnings,
      cobranzaUnits,
      previewRows,
    };
  }

  if (detectedType === "INFORME_PAGOS") {
    const iUnidad = colIdx("UNIDADES", "UNIDAD");
    const iNombre = colIdx("NOMBRE");
    const iFolio = colIdx("FOLIO");
    const iForma = colIdx("FORMA PAGO");
    const iFecha = colIdx("FECHA PAGO");
    const iGastoComun = colIdx("GASTO COMUN");
    const iMultas = colIdx("MULTAS");
    const iFondoOp = colIdx("FONDO DE OPERACIONES");
    const iFondoRes = colIdx("FONDO DE RESERVA");
    const iTotal = headersNorm.lastIndexOf("TOTAL");

    const payments: PaymentRecord[] = [];
    const periodCounts = new Map<string, number>();

    for (const row of dataRows) {
      if (!row) continue;
      const unidadRaw = String(row[iUnidad] ?? "").trim();
      const fechaCell = String(row[iFecha] ?? "").trim();
      if (!unidadRaw || normalizeText(fechaCell) === "TOTALES" || normalizeText(unidadRaw) === "TOTALES") {
        continue;
      }

      const fechaPago = parseAnyDate(row[iFecha]);
      const periodo = fechaPago ? fechaPago.slice(0, 7) : todayIso().slice(0, 7);
      periodCounts.set(periodo, (periodCounts.get(periodo) || 0) + 1);

      const gastoComun = iGastoComun >= 0 ? parseClNumber(row[iGastoComun]) : 0;
      const multas = iMultas >= 0 ? parseClNumber(row[iMultas]) : 0;
      const fondoOperaciones = iFondoOp >= 0 ? parseClNumber(row[iFondoOp]) : 0;
      const fondoReserva = iFondoRes >= 0 ? parseClNumber(row[iFondoRes]) : 0;

      // Sumar fondos adicionales estrictamente antes de la columna Total (evita duplicar Total)
      let otrosFondos = 0;
      const limitCol = iTotal >= 0 ? iTotal : headers.length;
      for (let c = Math.max(5, iGastoComun); c < limitCol; c++) {
        if (c === iGastoComun || c === iMultas || c === iFondoOp || c === iFondoRes || c === iTotal) continue;
        otrosFondos += parseClNumber(row[c]);
      }

      const rawTotalCol = iTotal >= 0 ? parseClNumber(row[iTotal]) : 0;
      const summed = gastoComun + multas + fondoOperaciones + fondoReserva + otrosFondos;
      const totalPagado = rawTotalCol > 0 ? rawTotalCol : summed;
      if (totalPagado <= 0) continue;

      payments.push({
        id: makeId("pay"),
        unitId: "",
        unitCode: unidadRaw,
        nombrePagador: String(row[iNombre] ?? "").replace(/\s*\.\s*$/, "").trim(),
        folio: String(row[iFolio] ?? "").trim(),
        formaPago: String(row[iForma] ?? "").trim() || "Transferencia",
        fechaPago,
        periodo,
        gastoComun,
        multas,
        fondoOperaciones,
        fondoReserva,
        otrosFondos,
        totalPagado,
        source: "KASTOR_IMPORT",
      });
    }

    // Período más frecuente en el informe (o el último)
    const latestPeriod = [...periodCounts.keys()].sort().pop() || todayIso().slice(0, 7);

    return {
      fileName,
      sheetName,
      detectedType,
      detectedPeriod: latestPeriod,
      headers,
      rowCount: payments.length,
      warnings,
      payments,
      previewRows,
    };
  }

  if (detectedType === "MOROSIDAD") {
    const iUnidad = colIdx("UNIDAD");
    const iNombre = colIdx("NOMBRE");
    const iPat = colIdx("APELLIDO PATERNO");
    const iMat = colIdx("APELLIDO MATERNO");
    const iCant = colIdx("CANTIDAD DE MESES EN MORA");
    const iMes = colIdx("MESES EN MORA");
    const iMontoMes = colIdx("MONTOS EN MORA MENSUAL");
    const iTotal = colIdx("MONTO TOTAL MORA");

    const morosity: ParsedMorosityEntry[] = [];
    let current: ParsedMorosityEntry | null = null;

    for (const row of dataRows) {
      if (!row) continue;
      const unidad = String(row[iUnidad] ?? "").trim();
      const mes = String(row[iMes] ?? "").trim();
      const montoMes = parseClNumber(row[iMontoMes]);
      const totalMora = parseClNumber(row[iTotal]);
      const isTotalFooter = normalizeText(String(row[iMontoMes] ?? "")) === "TOTAL";
      if (isTotalFooter) break;

      if (unidad) {
        const nombreParts = [row[iNombre], row[iPat], row[iMat]]
          .map((x) => String(x ?? "").replace(/^\.$/, "").trim())
          .filter(Boolean);
        current = {
          unitCode: unidad,
          unitNormalized: normalizeUnitCode(unidad),
          nombre: nombreParts.join(" "),
          cantidadMeses: parseClNumber(row[iCant]) || 1,
          detalleMeses: mes ? [{ mes, monto: montoMes }] : [],
          montoTotalMora: totalMora || montoMes,
        };
        morosity.push(current);
      } else if (current && mes) {
        current.detalleMeses.push({ mes, monto: montoMes });
        if (!current.montoTotalMora) {
          current.montoTotalMora = current.detalleMeses.reduce((s, d) => s + d.monto, 0);
        }
      }
    }

    return {
      fileName,
      sheetName,
      detectedType,
      detectedPeriod: detectedPeriod || todayIso().slice(0, 7),
      headers,
      rowCount: morosity.length,
      warnings,
      morosity,
      previewRows,
    };
  }

  if (detectedType === "CARTOLA_BANCARIA") {
    const iFecha = colIdx("FECHA", "FECHA MOVIMIENTO");
    const iDoc = colIdx("DOCUMENTO", "N° DOCTO", "OPERACION");
    const iDesc = colIdx("DESCRIPCION", "GLOSA", "DETALLE");
    const iCargos = colIdx("CARGOS", "CARGO", "GIROS");
    const iAbonos = colIdx("ABONOS", "ABONO", "DEPOSITOS");
    const iSaldo = colIdx("SALDO CONTABLE", "SALDO");

    const fallbackYear = rangeEnd
      ? Number(rangeEnd.slice(0, 4))
      : new Date().getFullYear();

    let lastValidDate = rangeStart || todayIso();
    const fifoCounter = new Map<string, number>();
    const movements: BankMovement[] = [];

    for (const row of dataRows) {
      if (!row) continue;
      const rawFecha = row[iFecha];
      const rawDesc = String(row[iDesc] ?? "").trim();
      const descNorm = normalizeText(rawDesc);

      if (
        descNorm.startsWith("PERIODO") ||
        descNorm.startsWith("RESUMEN DEL") ||
        descNorm.startsWith("TOTAL CARGOS") ||
        descNorm.startsWith("INFORMACION REFERENCIAL")
      ) {
        break;
      }

      const cargo = iCargos >= 0 ? parseClNumber(row[iCargos]) : 0;
      const abono = iAbonos >= 0 ? parseClNumber(row[iAbonos]) : 0;
      const saldo = iSaldo >= 0 ? parseClNumber(row[iSaldo]) : 0;

      const parsedDate = parseAnyDate(rawFecha, fallbackYear, rangeStart, rangeEnd);
      if (parsedDate) {
        lastValidDate = parsedDate;
      }

      if (descNorm === "SALDO INICIAL" && cargo === 0 && abono === 0) {
        continue;
      }
      if (!rawDesc && cargo === 0 && abono === 0) continue;

      const cleanedDesc = cleanBiceDescription(rawDesc);
      const fecha = parsedDate || lastValidDate;
      const montoFirma = abono > 0 ? abono : cargo;
      const signatureKey = buildBankSignature(fecha, montoFirma, cleanedDesc, fifoCounter);

      movements.push({
        id: makeId("bm"),
        fecha,
        periodo: fecha.slice(0, 7),
        documento: String(row[iDoc] ?? "").trim(),
        descripcion: cleanedDesc,
        cargo,
        abono,
        saldoContable: saldo,
        signatureKey,
        rutDetectado: extractRutFromText(cleanedDesc),
        nombreDetectado: extractPayerName(cleanedDesc),
        bancoOrigen: extractBankOrigin(cleanedDesc),
        status: abono > 0 ? "HUERFANO" : "NO_GGCC",
        exportedToMassFile: false,
      });
    }

    const latestPeriod =
      rangeEnd?.slice(0, 7) ||
      movements.map((m) => m.periodo).sort().pop() ||
      todayIso().slice(0, 7);

    return {
      fileName,
      sheetName,
      detectedType,
      detectedPeriod: latestPeriod,
      headers,
      rowCount: movements.length,
      warnings,
      bankMovements: movements,
      previewRows,
    };
  }

  if (detectedType === "EGRESOS") {
    const iFecha = colIdx("FECHA");
    const iCat = colIdx("CATEGORIA", "ITEM", "CUENTA");
    const iProv = colIdx("PROVEEDOR", "RAZON SOCIAL");
    const iRut = colIdx("RUT");
    const iDoc = colIdx("DOCUMENTO", "FACTURA", "FOLIO");
    const iDesc = colIdx("DESCRIPCION", "GLOSA", "DETALLE");
    const iMonto = colIdx("MONTO", "TOTAL");

    const expenses: ExpenseRecord[] = [];
    for (const row of dataRows) {
      if (!row) continue;
      const prov = String(row[iProv] ?? "").trim();
      const monto = parseClNumber(row[iMonto]);
      if (!prov || monto <= 0) continue;
      const fecha = (iFecha >= 0 && parseAnyDate(row[iFecha])) || todayIso();
      expenses.push({
        id: makeId("exp"),
        fecha,
        periodo: fecha.slice(0, 7),
        categoria: iCat >= 0 ? String(row[iCat] ?? "").trim() || "General" : "General",
        proveedor: prov,
        rutProveedor: iRut >= 0 ? formatRut(cleanRut(String(row[iRut] ?? ""))) : "",
        documentoNumero: iDoc >= 0 ? String(row[iDoc] ?? "").trim() : "",
        descripcion: iDesc >= 0 ? String(row[iDesc] ?? "").trim() : prov,
        monto,
        revisada: false,
      });
    }

    return {
      fileName,
      sheetName,
      detectedType,
      detectedPeriod: expenses[0]?.periodo || todayIso().slice(0, 7),
      headers,
      rowCount: expenses.length,
      warnings,
      expenses,
      previewRows,
    };
  }

  if (detectedType === "DIRECTORIO") {
    const iUnidad = colIdx("UNIDAD", "UNIDADES", "PROPIEDAD");
    const iRol = colIdx("ROL");
    const iPropNom = colIdx("PROPIETARIO", "COPROPIETARIO", "NOMBRE");
    const iPropRut = colIdx("RUT PROPIETARIO", "RUT");
    const iPropEmail = colIdx("EMAIL PROPIETARIO", "CORREO PROPIETARIO", "EMAIL", "CORREO");
    const iPropTel = colIdx("TELEFONO PROPIETARIO", "FONO", "TELEFONO", "CELULAR");
    const iArrNom = colIdx("ARRENDATARIO", "RESIDENTE", "OCUPANTE");
    const iArrRut = colIdx("RUT ARRENDATARIO");
    const iArrEmail = colIdx("EMAIL ARRENDATARIO", "CORREO ARRENDATARIO");
    const iArrTel = colIdx("TELEFONO ARRENDATARIO");

    const cleanCell = (v: unknown): string => {
      const s = String(v ?? "").trim();
      if (!s || s === "." || s === "-" || s === "--" || s.toUpperCase() === "N/A") return "";
      return s;
    };

    const directory: ParsedDirectoryEntry[] = [];
    for (const row of dataRows) {
      if (!row) continue;
      const unitCode = cleanCell(row[iUnidad]);
      if (!unitCode || normalizeText(unitCode) === "TOTALES") continue;

      const nom = iPropNom >= 0 ? cleanCell(row[iPropNom]) : "";
      const rut = iPropRut >= 0 ? formatRut(cleanRut(cleanCell(row[iPropRut]))) : "";
      const email = iPropEmail >= 0 ? cleanCell(row[iPropEmail]) : "";
      const tel = iPropTel >= 0 ? cleanCell(row[iPropTel]) : "";

      if (iRol >= 0) {
        const rolNorm = normalizeText(String(row[iRol] ?? ""));
        const isTenant =
          rolNorm.includes("ARRENDATARIO") ||
          rolNorm.includes("OCUPANTE") ||
          rolNorm.includes("RESIDENTE");
        directory.push({
          unitCode,
          unitNormalized: normalizeUnitCode(unitCode),
          propietarioNombre: isTenant ? "" : nom,
          propietarioRut: isTenant ? "" : rut,
          propietarioEmail: isTenant ? "" : email,
          propietarioTelefono: isTenant ? "" : tel,
          arrendatarioNombre: isTenant ? nom : "",
          arrendatarioRut: isTenant ? rut : "",
          arrendatarioEmail: isTenant ? email : "",
          arrendatarioTelefono: isTenant ? tel : "",
        });
      } else {
        directory.push({
          unitCode,
          unitNormalized: normalizeUnitCode(unitCode),
          propietarioNombre: nom,
          propietarioRut: rut,
          propietarioEmail: email,
          propietarioTelefono: tel,
          arrendatarioNombre: iArrNom >= 0 ? cleanCell(row[iArrNom]) : "",
          arrendatarioRut: iArrRut >= 0 ? formatRut(cleanRut(cleanCell(row[iArrRut]))) : "",
          arrendatarioEmail: iArrEmail >= 0 ? cleanCell(row[iArrEmail]) : "",
          arrendatarioTelefono: iArrTel >= 0 ? cleanCell(row[iArrTel]) : "",
        });
      }
    }

    return {
      fileName,
      sheetName,
      detectedType,
      detectedPeriod: todayIso().slice(0, 7),
      headers,
      rowCount: directory.length,
      warnings,
      directory,
      previewRows,
    };
  }

  return {
    fileName,
    sheetName,
    detectedType,
    detectedPeriod: detectedPeriod || todayIso().slice(0, 7),
    headers,
    rowCount: rows.length,
    warnings,
    previewRows,
  };
}
