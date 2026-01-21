const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function connectDb(dbFile) {
  ensureDir(dbFile);
  const db = new Database(dbFile);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  return db;
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('POY','DTY','SUPPORTING')),
      spec TEXT,
      uom TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS warehouses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      warehouse_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(warehouse_id, code),
      FOREIGN KEY(warehouse_id) REFERENCES warehouses(id)
    );

    CREATE TABLE IF NOT EXISTS min_stock (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      warehouse_id INTEGER,
      min_qty REAL NOT NULL DEFAULT 0,
      UNIQUE(item_id, warehouse_id),
      FOREIGN KEY(item_id) REFERENCES items(id),
      FOREIGN KEY(warehouse_id) REFERENCES warehouses(id)
    );

    CREATE TABLE IF NOT EXISTS grn (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_no TEXT NOT NULL UNIQUE,
      doc_date TEXT NOT NULL,
      source TEXT,
      warehouse_id INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Draft','Submitted','Approved','Posted','Voided')),
      reject_reason TEXT,
      void_reason TEXT,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      submitted_at TEXT,
      approved_by INTEGER,
      approved_at TEXT,
      posted_by INTEGER,
      posted_at TEXT,
      voided_by INTEGER,
      voided_at TEXT,
      FOREIGN KEY(warehouse_id) REFERENCES warehouses(id),
      FOREIGN KEY(created_by) REFERENCES users(id),
      FOREIGN KEY(approved_by) REFERENCES users(id),
      FOREIGN KEY(posted_by) REFERENCES users(id),
      FOREIGN KEY(voided_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS grn_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grn_id INTEGER NOT NULL,
      item_id INTEGER NOT NULL,
      batch TEXT,
      qty REAL NOT NULL,
      location_id INTEGER,
      FOREIGN KEY(grn_id) REFERENCES grn(id) ON DELETE CASCADE,
      FOREIGN KEY(item_id) REFERENCES items(id),
      FOREIGN KEY(location_id) REFERENCES locations(id)
    );

    CREATE TABLE IF NOT EXISTS issue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_no TEXT NOT NULL UNIQUE,
      doc_date TEXT NOT NULL,
      destination TEXT,
      warehouse_id INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Draft','Submitted','Approved','Posted','Voided')),
      reject_reason TEXT,
      void_reason TEXT,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      submitted_at TEXT,
      approved_by INTEGER,
      approved_at TEXT,
      posted_by INTEGER,
      posted_at TEXT,
      voided_by INTEGER,
      voided_at TEXT,
      FOREIGN KEY(warehouse_id) REFERENCES warehouses(id),
      FOREIGN KEY(created_by) REFERENCES users(id),
      FOREIGN KEY(approved_by) REFERENCES users(id),
      FOREIGN KEY(posted_by) REFERENCES users(id),
      FOREIGN KEY(voided_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS issue_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL,
      item_id INTEGER NOT NULL,
      batch TEXT,
      qty REAL NOT NULL,
      location_id INTEGER,
      FOREIGN KEY(issue_id) REFERENCES issue(id) ON DELETE CASCADE,
      FOREIGN KEY(item_id) REFERENCES items(id),
      FOREIGN KEY(location_id) REFERENCES locations(id)
    );

    CREATE TABLE IF NOT EXISTS production_output (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_no TEXT NOT NULL UNIQUE,
      doc_date TEXT NOT NULL,
      warehouse_id INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Draft','Submitted','Approved','Posted','Voided')),
      reject_reason TEXT,
      void_reason TEXT,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      submitted_at TEXT,
      approved_by INTEGER,
      approved_at TEXT,
      posted_by INTEGER,
      posted_at TEXT,
      voided_by INTEGER,
      voided_at TEXT,
      FOREIGN KEY(warehouse_id) REFERENCES warehouses(id),
      FOREIGN KEY(created_by) REFERENCES users(id),
      FOREIGN KEY(approved_by) REFERENCES users(id),
      FOREIGN KEY(posted_by) REFERENCES users(id),
      FOREIGN KEY(voided_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS production_output_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      output_id INTEGER NOT NULL,
      item_id INTEGER NOT NULL,
      batch TEXT,
      qty REAL NOT NULL,
      location_id INTEGER,
      FOREIGN KEY(output_id) REFERENCES production_output(id) ON DELETE CASCADE,
      FOREIGN KEY(item_id) REFERENCES items(id),
      FOREIGN KEY(location_id) REFERENCES locations(id)
    );

    CREATE TABLE IF NOT EXISTS output_issue_links (
      output_id INTEGER NOT NULL,
      issue_id INTEGER NOT NULL,
      PRIMARY KEY (output_id, issue_id),
      FOREIGN KEY(output_id) REFERENCES production_output(id) ON DELETE CASCADE,
      FOREIGN KEY(issue_id) REFERENCES issue(id)
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      movement_date TEXT NOT NULL,
      ref_type TEXT NOT NULL CHECK (ref_type IN ('GRN','ISSUE','OUTPUT','REVERSAL')),
      ref_id INTEGER NOT NULL,
      item_id INTEGER NOT NULL,
      warehouse_id INTEGER NOT NULL,
      batch TEXT,
      location_id INTEGER NOT NULL DEFAULT 0,
      qty_in REAL NOT NULL DEFAULT 0,
      qty_out REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY(item_id) REFERENCES items(id),
      FOREIGN KEY(warehouse_id) REFERENCES warehouses(id)
    );

    CREATE TABLE IF NOT EXISTS inventory_balance (
      item_id INTEGER NOT NULL,
      warehouse_id INTEGER NOT NULL,
      batch TEXT NOT NULL DEFAULT '',
      location_id INTEGER NOT NULL DEFAULT 0,
      qty REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (item_id, warehouse_id, batch, location_id),
      FOREIGN KEY(item_id) REFERENCES items(id),
      FOREIGN KEY(warehouse_id) REFERENCES warehouses(id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL DEFAULT (datetime('now')),
      user_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      entity_no TEXT,
      detail_json TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);

  // Migrate stock_movements schema (drop location FK, normalize nulls)
  try {
    const fk = db.prepare("PRAGMA foreign_key_list(stock_movements)").all();
    const hasLocationFk = fk.some((r) => String(r.table || "").toLowerCase() === "locations");
    if (hasLocationFk) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS stock_movements_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          movement_date TEXT NOT NULL,
          ref_type TEXT NOT NULL CHECK (ref_type IN ('GRN','ISSUE','OUTPUT','REVERSAL')),
          ref_id INTEGER NOT NULL,
          item_id INTEGER NOT NULL,
          warehouse_id INTEGER NOT NULL,
          batch TEXT NOT NULL DEFAULT '',
          location_id INTEGER NOT NULL DEFAULT 0,
          qty_in REAL NOT NULL DEFAULT 0,
          qty_out REAL NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY(item_id) REFERENCES items(id),
          FOREIGN KEY(warehouse_id) REFERENCES warehouses(id)
        );
        INSERT INTO stock_movements_new (id, movement_date, ref_type, ref_id, item_id, warehouse_id, batch, location_id, qty_in, qty_out, created_at)
        SELECT id, movement_date, ref_type, ref_id, item_id, warehouse_id,
               COALESCE(batch,''), COALESCE(location_id,0), qty_in, qty_out, created_at
        FROM stock_movements;
        DROP TABLE stock_movements;
        ALTER TABLE stock_movements_new RENAME TO stock_movements;
      `);
    }
  } catch {
    // ignore
  }

  // Normalize existing data (safe no-op for new DB)
  try {
    db.exec(`
      UPDATE inventory_balance SET batch='' WHERE batch IS NULL;
      UPDATE inventory_balance SET location_id=0 WHERE location_id IS NULL;
      UPDATE stock_movements SET batch='' WHERE batch IS NULL;
      UPDATE stock_movements SET location_id=0 WHERE location_id IS NULL;
    `);
  } catch {
    // ignore
  }
}

module.exports = { connectDb, migrate };
