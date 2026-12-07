export function formatClp(value: number | null | undefined): string {
  const num = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  return `${sign}$${abs.toLocaleString("es-CL")}`;
}

export function formatNumber(value: number | null | undefined): string {
  const num = Number.isFinite(Number(value)) ? Number(value) : 0;
  return num.toLocaleString("es-CL");
}

export function normalizeText(input: string): string {
  return String(input || "")
    .replace(/#sharp;/gi, "Ñ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeUnitCode(raw: string): string {
  const cleaned = normalizeText(raw)
    .replace(/\bOFICINA\b/g, "OF")
    .replace(/\bLOCAL\b/g, "LOC")
    .replace(/\bBODEGA\b/g, "BOD")
    .replace(/\bESTACIONAMIENTO\b/g, "EST")
    .replace(/\b2DO PISO\b/g, "P2")
    .replace(/[^A-Z0-9]/g, "");
  return cleaned;
}

export function cleanRut(raw: string): string {
  const s = String(raw || "")
    .replace(/\s+/g, "")
    .replace(/\./g, "")
    .toUpperCase();
  const m = s.match(/^0*(\d{6,9})-?([\dK])$/);
  if (!m) return "";
  return `${m[1]}-${m[2]}`;
}

export function formatRut(raw: string): string {
  const c = cleanRut(raw);
  if (!c) return raw || "";
  const [body, dv] = c.split("-");
  const rev = body.split("").reverse();
  const chunks: string[] = [];
  for (let i = 0; i < rev.length; i += 3) {
    chunks.push(rev.slice(i, i + 3).reverse().join(""));
  }
  return `${chunks.reverse().join(".")}-${dv}`;
}

export function extractRutFromText(text: string): string {
  const fixed = String(text || "").replace(/#sharp;/gi, "Ñ");
  const m = fixed.match(/R\s*U\s*T\s*:?\s*([\d.\s]{6,15}-?\s*[\dkK])/i);
  if (m) {
    const cleaned = cleanRut(m[1]);
    if (cleaned) return formatRut(cleaned);
  }
  const fallback = fixed.match(/\b(\d{1,2}\.?\d{3}\.?\d{3}-[\dkK])\b/i);
  if (fallback) {
    const cleaned = cleanRut(fallback[1]);
    if (cleaned) return formatRut(cleaned);
  }
  return "";
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function currentPeriod(): string {
  return todayIso().slice(0, 7);
}

export function addDaysIso(isoDate: string, days: number): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function addYearsIso(isoDate: string, years = 1): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const t = todayIso();
    const [y, m, d] = t.split("-").map(Number);
    return `${y + years}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${y + years}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  if (!fromIso || !toIso) return 0;
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export function formatDateCl(iso: string): string {
  if (!iso) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-");
    return `${d}-${m}-${y}`;
  }
  return iso;
}

export function prevPeriod(period: string): string {
  const [y, m] = period.split("-").map(Number);
  if (!y || !m) return currentPeriod();
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function periodLabel(period: string): string {
  const months = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
  ];
  const [y, m] = period.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return period;
  return `${months[m - 1]} ${y}`;
}

export function makeId(prefix = "id"): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const s = String(val ?? "");
    if (/[",;\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [
    headers.map(escapeCell).join(";"),
    ...rows.map((r) => r.map(escapeCell).join(";")),
  ].join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
