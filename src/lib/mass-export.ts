import * as XLSX from "xlsx";
import { BankMovement, UnitRecord } from "@/types/domain";
import { formatDateCl } from "./format";

export interface MassExportRow {
  folio: string;
  propiedad: string;
  monto: number;
  fechaPago: string;
  medioPago: string;
  numeroDocumento: string;
  comentarios: string;
  movementId: string;
}

export function buildMassExportRows(
  movements: BankMovement[],
  units: UnitRecord[],
  startingFolio = 2001
): MassExportRow[] {
  const unitMap = new Map(units.map((u) => [u.id, u]));
  const rows: MassExportRow[] = [];
  let folio = startingFolio;

  for (const m of movements) {
    if (m.status !== "DIGITAR_PLATAFORMA" || m.exportedToMassFile || m.abono <= 0) {
      continue;
    }
    const unit = m.matchedUnitId ? unitMap.get(m.matchedUnitId) : undefined;
    const propiedad = unit?.codigo || m.matchedUnitCode || "POR_ASIGNAR";
    rows.push({
      folio: String(folio++),
      propiedad,
      monto: Math.round(m.abono),
      fechaPago: formatDateCl(m.fecha),
      medioPago: "Transferencia",
      numeroDocumento: m.documento || "",
      comentarios: `Cartola ${m.bancoOrigen || "Banco BICE"} - ${m.nombreDetectado || m.descripcion.slice(0, 45)}`,
      movementId: m.id,
    });
  }
  return rows;
}

export function downloadMassExportXlsx(rows: MassExportRow[], filename: string): void {
  const aoa = [
    [
      "Folio",
      "Propiedad",
      "Monto a pagar",
      "Fecha de pago",
      "Medio de pago",
      "Número documento de pago",
      "Comentarios del pago",
    ],
    ...rows.map((r) => [
      r.folio,
      r.propiedad,
      r.monto,
      r.fechaPago,
      r.medioPago,
      r.numeroDocumento,
      r.comentarios,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "CargaMasiva");
  XLSX.writeFile(wb, filename);
}
