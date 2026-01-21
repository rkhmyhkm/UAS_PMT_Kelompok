const { ROLE } = require("./rbac");
const { hashPassword } = require("./auth");

function seed(db) {
  const insertUser = db.prepare(
    "INSERT INTO users (username, password_hash, full_name, role, active) VALUES (@username, @password_hash, @full_name, @role, 1)"
  );

  // Users (idempotent)
  const seedUsers = [
    { username: "admin", password: "admin123", full_name: "Administrator", role: ROLE.ADMIN },
    { username: "warehouse", password: "warehouse123", full_name: "Warehouse Staff", role: ROLE.WAREHOUSE },
    { username: "production", password: "production123", full_name: "Production Staff", role: ROLE.PRODUCTION },
    { username: "supervisor", password: "supervisor123", full_name: "Supervisor", role: ROLE.SUPERVISOR },
    { username: "manager", password: "manager123", full_name: "Manager", role: ROLE.MANAGER }
  ];
  for (const u of seedUsers) {
    const exists = db.prepare("SELECT id FROM users WHERE username=?").get(u.username);
    if (exists) continue;
    insertUser.run({
      username: u.username,
      password_hash: hashPassword(u.password),
      full_name: u.full_name,
      role: u.role
    });
  }

  const anyWarehouse = db.prepare("SELECT id FROM warehouses LIMIT 1").get();
  if (!anyWarehouse) {
    db.prepare("INSERT INTO warehouses (code, name, active) VALUES ('WH-01', 'Main Warehouse', 1)").run();
  }
  const wh = db.prepare("SELECT id FROM warehouses ORDER BY id LIMIT 1").get();
  const anyLoc = db.prepare("SELECT id FROM locations LIMIT 1").get();
  if (!anyLoc && wh?.id) {
    db.prepare("INSERT INTO locations (warehouse_id, code, name, active) VALUES (?,?,?,1)").run(wh.id, "A1", "Zone A - Rack 1");
  }

  const anyItem = db.prepare("SELECT id FROM items LIMIT 1").get();
  if (!anyItem) {
    db.prepare(
      "INSERT INTO items (code, name, category, spec, uom, active) VALUES ('POY-150D', 'POY 150D', 'POY', '150D', 'KG', 1)"
    ).run();
    db.prepare(
      "INSERT INTO items (code, name, category, spec, uom, active) VALUES ('DTY-150D', 'DTY 150D', 'DTY', '150D', 'KG', 1)"
    ).run();
  }

  // Demo data (so dashboard/reports not empty) - only for fresh DB
  const anyMovement = db.prepare("SELECT id FROM stock_movements LIMIT 1").get();
  if (!anyMovement) {
    const wh = db.prepare("SELECT id FROM warehouses ORDER BY id LIMIT 1").get();
    const loc = db.prepare("SELECT id FROM locations WHERE warehouse_id=? AND active=1 ORDER BY id LIMIT 1").get(wh.id);
    const locationId = loc?.id ? Number(loc.id) : 0;
    const poy = db.prepare("SELECT id FROM items WHERE category='POY' ORDER BY id LIMIT 1").get();
    const dty = db.prepare("SELECT id FROM items WHERE category='DTY' ORDER BY id LIMIT 1").get();
    const admin = db.prepare("SELECT id FROM users WHERE username='admin'").get();

    const tx = db.transaction(() => {
      // Min stock so "stok menipis" has signal
      db.prepare("INSERT OR IGNORE INTO min_stock (item_id, warehouse_id, min_qty) VALUES (?,?,?)").run(poy.id, wh.id, 120);

      // GRN posted (POY 150)
      db.prepare(
        "INSERT INTO grn (doc_no, doc_date, source, warehouse_id, status, created_by, approved_by, posted_by, approved_at, posted_at) VALUES (?,?,?,?, 'Posted', ?, ?, ?, datetime('now'), datetime('now'))"
      ).run("GRN-DEMO-001", "2026-01-01", "Supplier Demo", wh.id, admin.id, admin.id, admin.id);
      const grnId = db.prepare("SELECT id FROM grn WHERE doc_no='GRN-DEMO-001'").get().id;
      db.prepare("INSERT INTO grn_lines (grn_id, item_id, batch, qty, location_id) VALUES (?,?,?,?,?)").run(
        grnId,
        poy.id,
        "BATCH-POY-001",
        150,
        locationId || null
      );
      db.prepare(
        "INSERT INTO stock_movements (movement_date, ref_type, ref_id, item_id, warehouse_id, batch, location_id, qty_in, qty_out) VALUES (?,?,?,?,?,?,?,?,?)"
      ).run("2026-01-01", "GRN", grnId, poy.id, wh.id, "BATCH-POY-001", locationId, 150, 0);
      db.prepare(
        "INSERT OR REPLACE INTO inventory_balance (item_id, warehouse_id, batch, location_id, qty, updated_at) VALUES (?,?,?,?,?,datetime('now'))"
      ).run(poy.id, wh.id, "BATCH-POY-001", locationId, 150);

      // Issue posted (POY 40)
      db.prepare(
        "INSERT INTO issue (doc_no, doc_date, destination, warehouse_id, status, created_by, approved_by, posted_by, approved_at, posted_at) VALUES (?,?,?,?, 'Posted', ?, ?, ?, datetime('now'), datetime('now'))"
      ).run("ISS-DEMO-001", "2026-01-02", "Line-1", wh.id, admin.id, admin.id, admin.id);
      const issueId = db.prepare("SELECT id FROM issue WHERE doc_no='ISS-DEMO-001'").get().id;
      db.prepare("INSERT INTO issue_lines (issue_id, item_id, batch, qty, location_id) VALUES (?,?,?,?,?)").run(
        issueId,
        poy.id,
        "BATCH-POY-001",
        40,
        locationId || null
      );
      db.prepare(
        "INSERT INTO stock_movements (movement_date, ref_type, ref_id, item_id, warehouse_id, batch, location_id, qty_in, qty_out) VALUES (?,?,?,?,?,?,?,?,?)"
      ).run("2026-01-02", "ISSUE", issueId, poy.id, wh.id, "BATCH-POY-001", locationId, 0, 40);
      db.prepare(
        "UPDATE inventory_balance SET qty=qty-?, updated_at=datetime('now') WHERE item_id=? AND warehouse_id=? AND batch=? AND location_id=?"
      ).run(40, poy.id, wh.id, "BATCH-POY-001", locationId);

      // Output posted (DTY 36)
      db.prepare(
        "INSERT INTO production_output (doc_no, doc_date, warehouse_id, status, created_by, approved_by, posted_by, approved_at, posted_at) VALUES (?,?,?, 'Posted', ?, ?, ?, datetime('now'), datetime('now'))"
      ).run("OUT-DEMO-001", "2026-01-02", wh.id, admin.id, admin.id, admin.id);
      const outId = db.prepare("SELECT id FROM production_output WHERE doc_no='OUT-DEMO-001'").get().id;
      db.prepare("INSERT INTO production_output_lines (output_id, item_id, batch, qty, location_id) VALUES (?,?,?,?,?)").run(
        outId,
        dty.id,
        "BATCH-DTY-001",
        36,
        locationId || null
      );
      db.prepare(
        "INSERT INTO stock_movements (movement_date, ref_type, ref_id, item_id, warehouse_id, batch, location_id, qty_in, qty_out) VALUES (?,?,?,?,?,?,?,?,?)"
      ).run("2026-01-02", "OUTPUT", outId, dty.id, wh.id, "BATCH-DTY-001", locationId, 36, 0);
      db.prepare(
        "INSERT OR REPLACE INTO inventory_balance (item_id, warehouse_id, batch, location_id, qty, updated_at) VALUES (?,?,?,?,?,datetime('now'))"
      ).run(dty.id, wh.id, "BATCH-DTY-001", locationId, 36);

      // Link for yield (linked mode)
      db.prepare("INSERT OR IGNORE INTO output_issue_links (output_id, issue_id) VALUES (?,?)").run(outId, issueId);
    });
    tx();
  }
  const anyAudit = db.prepare("SELECT id FROM audit_logs LIMIT 1").get();
  if (!anyAudit) {
    const admin = db.prepare("SELECT id FROM users WHERE username='admin'").get();
    const docIds = {
      grn: db.prepare("SELECT id FROM grn WHERE doc_no='GRN-DEMO-001'").get()?.id,
      issue: db.prepare("SELECT id FROM issue WHERE doc_no='ISS-DEMO-001'").get()?.id,
      production_output: db.prepare("SELECT id FROM production_output WHERE doc_no='OUT-DEMO-001'").get()?.id
    };
    const auditEntries = [
      { action: "login", entity_type: "auth", entity_id: 0, entity_no: null, detail: { note: "Seed login" } },
      { action: "create", entity_type: "grn", entity_id: docIds.grn || null, entity_no: "GRN-DEMO-001", detail: { status: "Posted" } },
      { action: "create", entity_type: "issue", entity_id: docIds.issue || null, entity_no: "ISS-DEMO-001", detail: { status: "Posted" } },
      {
        action: "create",
        entity_type: "production_output",
        entity_id: docIds.production_output || null,
        entity_no: "OUT-DEMO-001",
        detail: { status: "Posted" }
      }
    ];
    const stmt = db.prepare(
      "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, entity_no, detail_json) VALUES (?, ?, ?, ?, ?, ?)"
    );
    for (const entry of auditEntries) {
      stmt.run(
        admin?.id || null,
        entry.action,
        entry.entity_type,
        entry.entity_id,
        entry.entity_no,
        entry.detail ? JSON.stringify(entry.detail) : null
      );
    }
  }
}

module.exports = { seed };
