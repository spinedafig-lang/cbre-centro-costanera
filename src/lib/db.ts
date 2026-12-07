import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AppState } from "@/types/domain";
import { createInitialState } from "./demo-data";
import { todayIso } from "./format";

const DATA_DIR = path.join(process.cwd(), "data");
const BACKUPS_DIR = path.join(DATA_DIR, "backups");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DB_PATH = path.join(DATA_DIR, "centro_costanera.db");

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  for (const sub of ["mantenciones", "tickets", "rondas", "cotizaciones", "documentos", "actas"]) {
    fs.mkdirSync(path.join(UPLOADS_DIR, sub), { recursive: true });
  }
}

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  ensureDirs();
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA synchronous = NORMAL;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS building_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY,
      codigo TEXT NOT NULL,
      torre TEXT NOT NULL,
      piso TEXT NOT NULL,
      saldo_pendiente REAL NOT NULL,
      meses_mora INTEGER NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      unit_id TEXT NOT NULL,
      fecha_pago TEXT NOT NULL,
      periodo TEXT NOT NULL,
      total_pagado REAL NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bank_movements (
      id TEXT PRIMARY KEY,
      fecha TEXT NOT NULL,
      periodo TEXT NOT NULL,
      signature_key TEXT NOT NULL,
      status TEXT NOT NULL,
      abono REAL NOT NULL,
      cargo REAL NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS resolved_signatures (
      signature_key TEXT PRIMARY KEY,
      fecha TEXT NOT NULL,
      monto REAL NOT NULL,
      status TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS payer_dictionary (
      id TEXT PRIMARY KEY,
      rut TEXT NOT NULL,
      nombre_titular TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      fecha TEXT NOT NULL,
      periodo TEXT NOT NULL,
      categoria TEXT NOT NULL,
      monto REAL NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS monthly_closures (
      id TEXT PRIMARY KEY,
      periodo TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS equipment (
      id TEXT PRIMARY KEY,
      codigo_qr TEXT NOT NULL,
      nombre TEXT NOT NULL,
      categoria TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS maintenances (
      id TEXT PRIMARY KEY,
      equipment_id TEXT NOT NULL,
      fecha TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rounds (
      id TEXT PRIMARY KEY,
      fecha TEXT NOT NULL,
      estado_general TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      estado TEXT NOT NULL,
      prioridad TEXT NOT NULL,
      fecha_creacion TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS work_orders (
      id TEXT PRIMARY KEY,
      estado TEXT NOT NULL,
      prioridad TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY,
      estado TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS inventory_items (
      id TEXT PRIMARY KEY,
      nombre TEXT NOT NULL,
      stock_actual REAL NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      categoria TEXT NOT NULL,
      fecha_vencimiento TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS minvu_compliance (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS committee_agreements (
      id TEXT PRIMARY KEY,
      fecha TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notices (
      id TEXT PRIMARY KEY,
      fecha TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notes_log (
      id TEXT PRIMARY KEY,
      fecha TEXT NOT NULL,
      categoria TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      data TEXT NOT NULL
    );
  `);

  dbInstance = db;
  return db;
}

function readJsonArray<T>(db: DatabaseSync, table: string, orderBy?: string): T[] {
  const sql = orderBy ? `SELECT data FROM ${table} ORDER BY ${orderBy}` : `SELECT data FROM ${table}`;
  const rows = db.prepare(sql).all();
  return rows.map((r) => JSON.parse(String(r.data)) as T);
}

function readMeta(db: DatabaseSync, key: string): string | null {
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(key);
  return row ? String(row.value) : null;
}

export function loadAppState(): AppState {
  const db = getDb();
  const profileRow = db.prepare("SELECT data FROM building_profile WHERE id = 1").get();
  if (!profileRow) {
    const initial = createInitialState();
    saveAppState(initial, false);
    return initial;
  }

  const base = createInitialState();
  const resolvedRows = db.prepare("SELECT signature_key, data FROM resolved_signatures").all();
  const resolvedSignatures: AppState["resolvedSignatures"] = {};
  for (const r of resolvedRows) {
    resolvedSignatures[String(r.signature_key)] = JSON.parse(String(r.data));
  }

  const receiptRow = db.prepare("SELECT data FROM settings WHERE key = 'receipt_drafts'").get();
  const minvuRow = db.prepare("SELECT data FROM minvu_compliance WHERE id = 1").get();

  return {
    version: Number(readMeta(db, "version") || base.version),
    activePeriod: readMeta(db, "activePeriod") || base.activePeriod,
    isDemoData: readMeta(db, "isDemoData") === "1",
    lastUpdatedAt: readMeta(db, "lastUpdatedAt") || base.lastUpdatedAt,
    buildingProfile: JSON.parse(String(profileRow.data)),
    units: readJsonArray(db, "units"),
    payments: readJsonArray(db, "payments"),
    bankMovements: readJsonArray(db, "bank_movements"),
    resolvedSignatures,
    payerDictionary: readJsonArray(db, "payer_dictionary"),
    receiptDrafts: receiptRow ? JSON.parse(String(receiptRow.data)) : [],
    expenses: readJsonArray(db, "expenses"),
    monthlyClosures: readJsonArray(db, "monthly_closures"),
    equipment: readJsonArray(db, "equipment"),
    maintenances: readJsonArray(db, "maintenances"),
    rounds: readJsonArray(db, "rounds"),
    tickets: readJsonArray(db, "tickets"),
    workOrders: readJsonArray(db, "work_orders"),
    quotes: readJsonArray(db, "quotes"),
    inventory: readJsonArray(db, "inventory_items"),
    documents: readJsonArray(db, "documents"),
    minvu: minvuRow ? JSON.parse(String(minvuRow.data)) : base.minvu,
    agreements: readJsonArray(db, "committee_agreements"),
    notices: readJsonArray(db, "notices"),
    notes: readJsonArray(db, "notes_log"),
    auditLog: readJsonArray(db, "audit_log"),
  };
}

export function saveAppState(state: AppState, runBackup = true): AppState {
  const db = getDb();
  const nextState: AppState = {
    ...state,
    lastUpdatedAt: new Date().toISOString(),
  };

  db.exec("BEGIN IMMEDIATE");
  try {
    const upsertMeta = db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)");
    upsertMeta.run("version", String(nextState.version ?? 1));
    upsertMeta.run("activePeriod", String(nextState.activePeriod));
    upsertMeta.run("isDemoData", nextState.isDemoData ? "1" : "0");
    upsertMeta.run("lastUpdatedAt", nextState.lastUpdatedAt);

    db.prepare("INSERT OR REPLACE INTO building_profile (id, data) VALUES (1, ?)").run(
      JSON.stringify(nextState.buildingProfile)
    );
    db.prepare("INSERT OR REPLACE INTO minvu_compliance (id, data) VALUES (1, ?)").run(
      JSON.stringify(nextState.minvu)
    );
    db.prepare("INSERT OR REPLACE INTO settings (key, data) VALUES ('receipt_drafts', ?)").run(
      JSON.stringify(nextState.receiptDrafts || [])
    );

    const replaceAll = (
      table: string,
      insertSql: string,
      rows: (string | number | bigint | null)[][]
    ) => {
      db.exec(`DELETE FROM ${table}`);
      const stmt = db.prepare(insertSql);
      for (const params of rows) {
        stmt.run(...params);
      }
    };

    replaceAll(
      "units",
      "INSERT INTO units (id, codigo, torre, piso, saldo_pendiente, meses_mora, data) VALUES (?, ?, ?, ?, ?, ?, ?)",
      nextState.units.map((u) => [u.id, u.codigo, u.torre, u.piso, u.saldoPendiente, u.mesesMora, JSON.stringify(u)])
    );

    replaceAll(
      "payments",
      "INSERT INTO payments (id, unit_id, fecha_pago, periodo, total_pagado, data) VALUES (?, ?, ?, ?, ?, ?)",
      nextState.payments.map((p) => [p.id, p.unitId, p.fechaPago, p.periodo, p.totalPagado, JSON.stringify(p)])
    );

    replaceAll(
      "bank_movements",
      "INSERT INTO bank_movements (id, fecha, periodo, signature_key, status, abono, cargo, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      nextState.bankMovements.map((m) => [m.id, m.fecha, m.periodo, m.signatureKey, m.status, m.abono, m.cargo, JSON.stringify(m)])
    );

    replaceAll(
      "resolved_signatures",
      "INSERT INTO resolved_signatures (signature_key, fecha, monto, status, data) VALUES (?, ?, ?, ?, ?)",
      Object.values(nextState.resolvedSignatures || {}).map((s) => [
        s.signatureKey,
        s.fecha,
        s.monto,
        s.status,
        JSON.stringify(s),
      ])
    );

    replaceAll(
      "payer_dictionary",
      "INSERT INTO payer_dictionary (id, rut, nombre_titular, data) VALUES (?, ?, ?, ?)",
      nextState.payerDictionary.map((d) => [d.id, d.rut, d.nombreTitular, JSON.stringify(d)])
    );

    replaceAll(
      "expenses",
      "INSERT INTO expenses (id, fecha, periodo, categoria, monto, data) VALUES (?, ?, ?, ?, ?, ?)",
      nextState.expenses.map((e) => [e.id, e.fecha, e.periodo, e.categoria, e.monto, JSON.stringify(e)])
    );

    replaceAll(
      "monthly_closures",
      "INSERT INTO monthly_closures (id, periodo, data) VALUES (?, ?, ?)",
      nextState.monthlyClosures.map((c) => [c.id, c.periodo, JSON.stringify(c)])
    );

    replaceAll(
      "equipment",
      "INSERT INTO equipment (id, codigo_qr, nombre, categoria, data) VALUES (?, ?, ?, ?, ?)",
      nextState.equipment.map((eq) => [eq.id, eq.codigoQr, eq.nombre, eq.categoria, JSON.stringify(eq)])
    );

    replaceAll(
      "maintenances",
      "INSERT INTO maintenances (id, equipment_id, fecha, data) VALUES (?, ?, ?, ?)",
      nextState.maintenances.map((m) => [m.id, m.equipmentId, m.fecha, JSON.stringify(m)])
    );

    replaceAll(
      "rounds",
      "INSERT INTO rounds (id, fecha, estado_general, data) VALUES (?, ?, ?, ?)",
      nextState.rounds.map((r) => [r.id, r.fecha, r.estadoGeneral, JSON.stringify(r)])
    );

    replaceAll(
      "tickets",
      "INSERT INTO tickets (id, estado, prioridad, fecha_creacion, data) VALUES (?, ?, ?, ?, ?)",
      nextState.tickets.map((t) => [t.id, t.estado, t.prioridad, t.fechaCreacion, JSON.stringify(t)])
    );

    replaceAll(
      "work_orders",
      "INSERT INTO work_orders (id, estado, prioridad, data) VALUES (?, ?, ?, ?)",
      nextState.workOrders.map((w) => [w.id, w.estado, w.prioridad, JSON.stringify(w)])
    );

    replaceAll(
      "quotes",
      "INSERT INTO quotes (id, estado, data) VALUES (?, ?, ?)",
      nextState.quotes.map((q) => [q.id, q.estado, JSON.stringify(q)])
    );

    replaceAll(
      "inventory_items",
      "INSERT INTO inventory_items (id, nombre, stock_actual, data) VALUES (?, ?, ?, ?)",
      nextState.inventory.map((i) => [i.id, i.nombre, i.stockActual, JSON.stringify(i)])
    );

    replaceAll(
      "documents",
      "INSERT INTO documents (id, categoria, fecha_vencimiento, data) VALUES (?, ?, ?, ?)",
      nextState.documents.map((d) => [d.id, d.categoria, d.fechaVencimiento, JSON.stringify(d)])
    );

    replaceAll(
      "committee_agreements",
      "INSERT INTO committee_agreements (id, fecha, data) VALUES (?, ?, ?)",
      nextState.agreements.map((a) => [a.id, a.fecha, JSON.stringify(a)])
    );

    replaceAll(
      "notices",
      "INSERT INTO notices (id, fecha, data) VALUES (?, ?, ?)",
      nextState.notices.map((n) => [n.id, n.fecha, JSON.stringify(n)])
    );

    replaceAll(
      "notes_log",
      "INSERT INTO notes_log (id, fecha, categoria, data) VALUES (?, ?, ?, ?)",
      nextState.notes.map((n) => [n.id, n.fecha, n.categoria, JSON.stringify(n)])
    );

    replaceAll(
      "audit_log",
      "INSERT INTO audit_log (id, timestamp, data) VALUES (?, ?, ?)",
      nextState.auditLog.slice(0, 500).map((a) => [a.id, a.timestamp, JSON.stringify(a)])
    );

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  if (runBackup) {
    writeDailyBackup(nextState);
  }

  return nextState;
}

export function writeDailyBackup(state: AppState): void {
  try {
    ensureDirs();
    const day = todayIso();
    const jsonPath = path.join(BACKUPS_DIR, `${day}.json`);
    const tmpJson = `${jsonPath}.tmp`;
    fs.writeFileSync(tmpJson, JSON.stringify(state, null, 2), "utf8");
    fs.renameSync(tmpJson, jsonPath);

    const dbBackupPath = path.join(BACKUPS_DIR, `centro_costanera-${day}.db`);
    if (!fs.existsSync(dbBackupPath) && fs.existsSync(DB_PATH)) {
      fs.copyFileSync(DB_PATH, dbBackupPath);
    }

    // Rotación: mantener últimos 30 días
    const files = fs.readdirSync(BACKUPS_DIR);
    const jsonFiles = files.filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    while (jsonFiles.length > 30) {
      const old = jsonFiles.shift();
      if (old) fs.unlinkSync(path.join(BACKUPS_DIR, old));
    }
    const dbFiles = files.filter((f) => /^centro_costanera-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
    while (dbFiles.length > 30) {
      const old = dbFiles.shift();
      if (old) fs.unlinkSync(path.join(BACKUPS_DIR, old));
    }
  } catch {
    // Non-blocking backup error
  }
}

export function getUploadsRoot(): string {
  ensureDirs();
  return UPLOADS_DIR;
}
