const express = require("express");
const { z } = require("zod");
const { PERM, requirePerm } = require("../rbac");
const { asDocNo } = require("../utils");

function transactionsRouter({ db, audit }) {
  const r = express.Router();

  function requireTxRole(allowedRoles) {
    return (req, res, next) => {
      const role = req.user?.role;
      if (!role) return res.status(401).json({ error: "Unauthorized" });
      if (!allowedRoles.includes(role)) return res.status(403).json({ error: "Forbidden" });
      next();
    };
  }

  const allowGRN = requireTxRole(["ADMIN", "WAREHOUSE"]);
  const allowISSUE = requireTxRole(["ADMIN", "WAREHOUSE"]);
  const allowOUTPUT = requireTxRole(["ADMIN", "PRODUCTION"]);

  function normalizeBatch(batch) {
    return String(batch ?? "").trim();
  }

  function ensureWarehouseActive(warehouseId) {
    const w = db.prepare("SELECT id, active FROM warehouses WHERE id=?").get(warehouseId);
    if (!w) throw new Error("Warehouse not found");
    if (!w.active) throw new Error("Warehouse inactive");
  }

  function warehouseHasActiveLocations(warehouseId) {
    const row = db.prepare("SELECT 1 AS x FROM locations WHERE warehouse_id=? AND active=1 LIMIT 1").get(warehouseId);
    return !!row;
  }

  function validateLocationsForWarehouse(warehouseId, lines) {
    for (const line of lines) {
      const locId = line.location_id == null ? null : Number(line.location_id);
      // Location bersifat opsional: validasi hanya jika location_id diisi.
      if (locId) {
        const loc = db.prepare("SELECT id, warehouse_id, active FROM locations WHERE id=?").get(locId);
        if (!loc) throw new Error("Location not found");
        if (!loc.active) throw new Error("Location inactive");
        if (Number(loc.warehouse_id) !== Number(warehouseId)) throw new Error("Location tidak sesuai warehouse");
      }
    }
  }

  function getItemsByIds(ids) {
    const uniq = Array.from(new Set(ids.filter(Boolean).map(Number)));
    if (uniq.length === 0) return new Map();
    const placeholders = uniq.map(() => "?").join(",");
    const rows = db.prepare(`SELECT id, code, name, category, uom, active FROM items WHERE id IN (${placeholders})`).all(...uniq);
    return new Map(rows.map((r) => [r.id, r]));
  }

  function validateLineItems({ lines, allowedCategories, requireBatchForCategories = [] }) {
    if (!lines || lines.length === 0) throw new Error("Lines must be at least 1");
    const itemsMap = getItemsByIds(lines.map((l) => l.item_id));
    for (const line of lines) {
      const item = itemsMap.get(line.item_id);
      if (!item) throw new Error("Item not found");
      if (!item.active) throw new Error(`Item inactive: ${item.code}`);
      if (!allowedCategories.includes(item.category)) throw new Error(`Invalid item category: ${item.code} (${item.category})`);
      const batch = normalizeBatch(line.batch);
      if (requireBatchForCategories.includes(item.category) && !batch) throw new Error(`Batch/lot wajib untuk item: ${item.code}`);
      if (!(Number(line.qty) > 0)) throw new Error("Qty must be > 0");
    }
  }

  function getDoc(table, id) {
    return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
  }

  function getLines(table, idField, id) {
    return db.prepare(`SELECT * FROM ${table} WHERE ${idField} = ? ORDER BY id`).all(id);
  }

  function ensureStatus(doc, expected, res) {
    if (!doc) {
      res.status(404).json({ error: "Not found" });
      return false;
    }
    if (doc.status !== expected) {
      res.status(400).json({ error: `Invalid status (need ${expected})` });
      return false;
    }
    return true;
  }

  function upsertInventory(itemId, warehouseId, batch, locationId, deltaQty) {
    const key = { itemId, warehouseId, batch: batch ?? "", locationId: locationId ?? 0 };
    const row = db
      .prepare(
        "SELECT qty FROM inventory_balance WHERE item_id=@itemId AND warehouse_id=@warehouseId AND batch=@batch AND location_id=@locationId"
      )
      .get(key);
    if (!row) {
      db.prepare(
        "INSERT INTO inventory_balance (item_id, warehouse_id, batch, location_id, qty, updated_at) VALUES (@itemId,@warehouseId,@batch,@locationId,@qty,datetime('now'))"
      ).run({ ...key, qty: deltaQty });
    } else {
      const newQty = Number(row.qty) + Number(deltaQty);
      db.prepare(
        "UPDATE inventory_balance SET qty=@qty, updated_at=datetime('now') WHERE item_id=@itemId AND warehouse_id=@warehouseId AND batch=@batch AND location_id=@locationId"
      ).run({ ...key, qty: newQty });
    }
  }

  function insertMovement({ movementDate, refType, refId, itemId, warehouseId, batch, locationId, qtyIn, qtyOut }) {
    db.prepare(
      `INSERT INTO stock_movements
       (movement_date, ref_type, ref_id, item_id, warehouse_id, batch, location_id, qty_in, qty_out)
       VALUES (@movementDate,@refType,@refId,@itemId,@warehouseId,@batch,@locationId,@qtyIn,@qtyOut)`
    ).run({
      movementDate,
      refType,
      refId,
      itemId,
      warehouseId,
      batch: batch ?? "",
      locationId: locationId ?? 0,
      qtyIn: qtyIn ?? 0,
      qtyOut: qtyOut ?? 0
    });
  }

  function docList(table) {
    return db.prepare(`SELECT * FROM ${table} ORDER BY id DESC LIMIT 200`).all();
  }

  // ---------- GRN ----------
  r.get("/grn", requirePerm(PERM.TX_READ), (req, res) => res.json({ rows: docList("grn") }));

  r.get("/grn/:id", requirePerm(PERM.TX_READ), (req, res) => {
    const id = Number(req.params.id);
    res.json({ doc: getDoc("grn", id), lines: getLines("grn_lines", "grn_id", id) });
  });

  r.post("/grn", requirePerm(PERM.TX_CREATE), allowGRN, (req, res) => {
    const schema = z.object({
      doc_date: z.string().min(1),
      source: z.string().optional().nullable(),
      warehouse_id: z.number().int().positive(),
      lines: z
        .array(
          z.object({
            item_id: z.number().int().positive(),
            batch: z.string().optional().nullable(),
            qty: z.number().positive(),
            location_id: z.number().int().positive().optional().nullable()
          })
        )
        .min(1)
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const data = parsed.data;

    const tx = db.transaction(() => {
      const docNo = asDocNo("GRN");
      const info = db
        .prepare("INSERT INTO grn (doc_no, doc_date, source, warehouse_id, status, created_by) VALUES (?,?,?,?, 'Draft', ?)")
        .run(docNo, data.doc_date, data.source ?? null, data.warehouse_id, req.user.id);
      const id = info.lastInsertRowid;
      const stmt = db.prepare(
        "INSERT INTO grn_lines (grn_id, item_id, batch, qty, location_id) VALUES (@grn_id,@item_id,@batch,@qty,@location_id)"
      );
      for (const line of data.lines) {
        stmt.run({
          grn_id: id,
          item_id: line.item_id,
          batch: normalizeBatch(line.batch),
          qty: line.qty,
          location_id: line.location_id ?? null
        });
      }
      audit(req.user.id, "create", "grn", id, docNo, { status: "Draft" });
      res.status(201).json({ id, doc_no: docNo });
    });
    tx();
  });

  r.put("/grn/:id", requirePerm(PERM.TX_CREATE), allowGRN, (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("grn", id);
    if (!ensureStatus(doc, "Draft", res)) return;

    const schema = z.object({
      doc_date: z.string().min(1),
      source: z.string().optional().nullable(),
      warehouse_id: z.number().int().positive(),
      lines: z
        .array(
          z.object({
            item_id: z.number().int().positive(),
            batch: z.string().optional().nullable(),
            qty: z.number().positive(),
            location_id: z.number().int().positive().optional().nullable()
          })
        )
        .min(1)
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const data = parsed.data;

    const tx = db.transaction(() => {
      db.prepare("UPDATE grn SET doc_date=?, source=?, warehouse_id=? WHERE id=?").run(
        data.doc_date,
        data.source ?? null,
        data.warehouse_id,
        id
      );
      db.prepare("DELETE FROM grn_lines WHERE grn_id=?").run(id);
      const stmt = db.prepare(
        "INSERT INTO grn_lines (grn_id, item_id, batch, qty, location_id) VALUES (@grn_id,@item_id,@batch,@qty,@location_id)"
      );
      for (const line of data.lines) {
        stmt.run({
          grn_id: id,
          item_id: line.item_id,
          batch: normalizeBatch(line.batch),
          qty: line.qty,
          location_id: line.location_id ?? null
        });
      }
      audit(req.user.id, "update", "grn", id, doc.doc_no, { status: "Draft" });
      res.json({ ok: true });
    });
    tx();
  });

  r.post("/grn/:id/submit", requirePerm(PERM.TX_SUBMIT), allowGRN, (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("grn", id);
    if (!ensureStatus(doc, "Draft", res)) return;
    try {
      ensureWarehouseActive(doc.warehouse_id);
      const lines = getLines("grn_lines", "grn_id", id);
      validateLocationsForWarehouse(doc.warehouse_id, lines);
      validateLineItems({ lines, allowedCategories: ["POY", "DTY", "SUPPORTING"], requireBatchForCategories: ["POY"] });
    } catch (e) {
      return res.status(400).json({ error: e.message || "Validation failed" });
    }
    db.prepare("UPDATE grn SET status='Submitted', submitted_at=datetime('now'), reject_reason=NULL WHERE id=?").run(id);
    audit(req.user.id, "submit", "grn", id, doc.doc_no, { from: "Draft", to: "Submitted" });
    res.json({ ok: true });
  });

  r.post("/grn/:id/approve", requirePerm(PERM.TX_APPROVE), (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("grn", id);
    if (!ensureStatus(doc, "Submitted", res)) return;
    db.prepare("UPDATE grn SET status='Approved', approved_by=?, approved_at=datetime('now') WHERE id=?").run(req.user.id, id);
    audit(req.user.id, "approve", "grn", id, doc.doc_no, { from: "Submitted", to: "Approved" });
    res.json({ ok: true });
  });

  r.post("/grn/:id/reject", requirePerm(PERM.TX_APPROVE), (req, res) => {
    const schema = z.object({ reason: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const id = Number(req.params.id);
    const doc = getDoc("grn", id);
    if (!ensureStatus(doc, "Submitted", res)) return;
    db.prepare("UPDATE grn SET status='Draft', reject_reason=? WHERE id=?").run(parsed.data.reason, id);
    audit(req.user.id, "reject", "grn", id, doc.doc_no, { to: "Draft", reason: parsed.data.reason });
    res.json({ ok: true });
  });

  r.post("/grn/:id/post", requirePerm(PERM.TX_POST), (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("grn", id);
    if (!ensureStatus(doc, "Approved", res)) return;
    const lines = getLines("grn_lines", "grn_id", id);

    const tx = db.transaction(() => {
      ensureWarehouseActive(doc.warehouse_id);
      validateLocationsForWarehouse(doc.warehouse_id, lines);
      validateLineItems({ lines, allowedCategories: ["POY", "DTY", "SUPPORTING"], requireBatchForCategories: ["POY"] });
      for (const line of lines) {
        insertMovement({
          movementDate: doc.doc_date,
          refType: "GRN",
          refId: id,
          itemId: line.item_id,
          warehouseId: doc.warehouse_id,
          batch: normalizeBatch(line.batch),
          locationId: line.location_id ?? 0,
          qtyIn: line.qty,
          qtyOut: 0
        });
        upsertInventory(line.item_id, doc.warehouse_id, normalizeBatch(line.batch), line.location_id ?? 0, line.qty);
      }
      db.prepare("UPDATE grn SET status='Posted', posted_by=?, posted_at=datetime('now') WHERE id=?").run(req.user.id, id);
      audit(req.user.id, "post", "grn", id, doc.doc_no, { from: "Approved", to: "Posted" });
    });
    tx();
    res.json({ ok: true });
  });

  r.post("/grn/:id/void", requirePerm(PERM.TX_VOID), (req, res) => {
    const schema = z.object({ reason: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const id = Number(req.params.id);
    const doc = getDoc("grn", id);
    if (!ensureStatus(doc, "Posted", res)) return;
    const lines = getLines("grn_lines", "grn_id", id);

    const tx = db.transaction(() => {
      for (const line of lines) {
        insertMovement({
          movementDate: doc.doc_date,
          refType: "REVERSAL",
          refId: id,
          itemId: line.item_id,
          warehouseId: doc.warehouse_id,
          batch: normalizeBatch(line.batch),
          locationId: line.location_id ?? 0,
          qtyIn: 0,
          qtyOut: line.qty
        });
        upsertInventory(line.item_id, doc.warehouse_id, normalizeBatch(line.batch), line.location_id ?? 0, -line.qty);
      }
      db.prepare("UPDATE grn SET status='Voided', voided_by=?, voided_at=datetime('now'), void_reason=? WHERE id=?").run(
        req.user.id,
        parsed.data.reason,
        id
      );
      audit(req.user.id, "void", "grn", id, doc.doc_no, { from: "Posted", to: "Voided", reason: parsed.data.reason });
    });
    tx();
    res.json({ ok: true });
  });

  // ---------- ISSUE ----------
  r.get("/issue", requirePerm(PERM.TX_READ), (req, res) => res.json({ rows: docList("issue") }));

  r.get("/issue/:id", requirePerm(PERM.TX_READ), (req, res) => {
    const id = Number(req.params.id);
    res.json({ doc: getDoc("issue", id), lines: getLines("issue_lines", "issue_id", id) });
  });

  r.post("/issue", requirePerm(PERM.TX_CREATE), allowISSUE, (req, res) => {
    const schema = z.object({
      doc_date: z.string().min(1),
      destination: z.string().optional().nullable(),
      warehouse_id: z.number().int().positive(),
      lines: z
        .array(
          z.object({
            item_id: z.number().int().positive(),
            batch: z.string().optional().nullable(),
            qty: z.number().positive(),
            location_id: z.number().int().positive().optional().nullable()
          })
        )
        .min(1)
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const data = parsed.data;

    const tx = db.transaction(() => {
      const docNo = asDocNo("ISS");
      const info = db
        .prepare("INSERT INTO issue (doc_no, doc_date, destination, warehouse_id, status, created_by) VALUES (?,?,?,?, 'Draft', ?)")
        .run(docNo, data.doc_date, data.destination ?? null, data.warehouse_id, req.user.id);
      const id = info.lastInsertRowid;
      const stmt = db.prepare(
        "INSERT INTO issue_lines (issue_id, item_id, batch, qty, location_id) VALUES (@issue_id,@item_id,@batch,@qty,@location_id)"
      );
      for (const line of data.lines) {
        stmt.run({
          issue_id: id,
          item_id: line.item_id,
          batch: normalizeBatch(line.batch),
          qty: line.qty,
          location_id: line.location_id ?? null
        });
      }
      audit(req.user.id, "create", "issue", id, docNo, { status: "Draft" });
      res.status(201).json({ id, doc_no: docNo });
    });
    tx();
  });

  r.put("/issue/:id", requirePerm(PERM.TX_CREATE), allowISSUE, (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("issue", id);
    if (!ensureStatus(doc, "Draft", res)) return;

    const schema = z.object({
      doc_date: z.string().min(1),
      destination: z.string().optional().nullable(),
      warehouse_id: z.number().int().positive(),
      lines: z
        .array(
          z.object({
            item_id: z.number().int().positive(),
            batch: z.string().optional().nullable(),
            qty: z.number().positive(),
            location_id: z.number().int().positive().optional().nullable()
          })
        )
        .min(1)
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const data = parsed.data;

    const tx = db.transaction(() => {
      db.prepare("UPDATE issue SET doc_date=?, destination=?, warehouse_id=? WHERE id=?").run(
        data.doc_date,
        data.destination ?? null,
        data.warehouse_id,
        id
      );
      db.prepare("DELETE FROM issue_lines WHERE issue_id=?").run(id);
      const stmt = db.prepare(
        "INSERT INTO issue_lines (issue_id, item_id, batch, qty, location_id) VALUES (@issue_id,@item_id,@batch,@qty,@location_id)"
      );
      for (const line of data.lines) {
        stmt.run({
          issue_id: id,
          item_id: line.item_id,
          batch: normalizeBatch(line.batch),
          qty: line.qty,
          location_id: line.location_id ?? null
        });
      }
      audit(req.user.id, "update", "issue", id, doc.doc_no, { status: "Draft" });
      res.json({ ok: true });
    });
    tx();
  });

  r.post("/issue/:id/submit", requirePerm(PERM.TX_SUBMIT), allowISSUE, (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("issue", id);
    if (!ensureStatus(doc, "Draft", res)) return;
    try {
      ensureWarehouseActive(doc.warehouse_id);
      const lines = getLines("issue_lines", "issue_id", id);
      validateLocationsForWarehouse(doc.warehouse_id, lines);
      // batch boleh kosong (akan auto-FIFO saat posting), tapi item harus POY dan aktif
      validateLineItems({ lines, allowedCategories: ["POY"], requireBatchForCategories: [] });
    } catch (e) {
      return res.status(400).json({ error: e.message || "Validation failed" });
    }
    db.prepare("UPDATE issue SET status='Submitted', submitted_at=datetime('now'), reject_reason=NULL WHERE id=?").run(id);
    audit(req.user.id, "submit", "issue", id, doc.doc_no, { from: "Draft", to: "Submitted" });
    res.json({ ok: true });
  });

  r.post("/issue/:id/approve", requirePerm(PERM.TX_APPROVE), (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("issue", id);
    if (!ensureStatus(doc, "Submitted", res)) return;
    db.prepare("UPDATE issue SET status='Approved', approved_by=?, approved_at=datetime('now') WHERE id=?").run(req.user.id, id);
    audit(req.user.id, "approve", "issue", id, doc.doc_no, { from: "Submitted", to: "Approved" });
    res.json({ ok: true });
  });

  r.post("/issue/:id/reject", requirePerm(PERM.TX_APPROVE), (req, res) => {
    const schema = z.object({ reason: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const id = Number(req.params.id);
    const doc = getDoc("issue", id);
    if (!ensureStatus(doc, "Submitted", res)) return;
    db.prepare("UPDATE issue SET status='Draft', reject_reason=? WHERE id=?").run(parsed.data.reason, id);
    audit(req.user.id, "reject", "issue", id, doc.doc_no, { to: "Draft", reason: parsed.data.reason });
    res.json({ ok: true });
  });

  r.post("/issue/:id/post", requirePerm(PERM.TX_POST), (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("issue", id);
    if (!ensureStatus(doc, "Approved", res)) return;
    const lines = getLines("issue_lines", "issue_id", id);

    const tx = db.transaction(() => {
      ensureWarehouseActive(doc.warehouse_id);
      validateLocationsForWarehouse(doc.warehouse_id, lines);
      validateLineItems({ lines, allowedCategories: ["POY"], requireBatchForCategories: [] });

      const splitLines = [];
      for (const line of lines) {
        const requested = Number(line.qty);
        const batch = normalizeBatch(line.batch);
        if (batch) {
          const locId = line.location_id ?? 0;
          const bal = db
            .prepare("SELECT qty FROM inventory_balance WHERE item_id=? AND warehouse_id=? AND batch=? AND location_id=?")
            .get(line.item_id, doc.warehouse_id, batch, locId);
          const available = bal ? Number(bal.qty) : 0;
          if (available < requested) throw new Error("Insufficient stock for one or more lines");
          splitLines.push({ ...line, batch, qty: requested, location_id: line.location_id ?? null });
          continue;
        }

        // Auto FIFO split (by first GRN date) when batch not provided
        let remaining = requested;
        const locId = line.location_id ?? 0;
        const fifoBatches = db
          .prepare(
            `SELECT
                b.batch,
                SUM(b.qty) AS qty,
                MIN(CASE WHEN m.ref_type='GRN' THEN m.movement_date END) AS first_in
             FROM inventory_balance b
             LEFT JOIN stock_movements m
               ON m.item_id = b.item_id
              AND m.warehouse_id = b.warehouse_id
              AND COALESCE(m.batch,'') = COALESCE(b.batch,'')
             WHERE b.item_id = ?
               AND b.warehouse_id = ?
               AND b.location_id = ?
               AND b.qty > 0
               AND COALESCE(b.batch,'') <> ''
             GROUP BY b.batch
             ORDER BY date(COALESCE(first_in,'9999-12-31')) ASC, b.batch ASC`
          )
          .all(line.item_id, doc.warehouse_id, locId);

        for (const b of fifoBatches) {
          if (remaining <= 1e-9) break;
          const take = Math.min(remaining, Number(b.qty));
          if (take <= 1e-9) continue;
          splitLines.push({ ...line, batch: normalizeBatch(b.batch), qty: take, location_id: line.location_id ?? null });
          remaining -= take;
        }
        if (remaining > 1e-6) throw new Error("Insufficient stock for one or more lines");
      }

      // Persist split lines so void/reversal matches actual issued batches
      db.prepare("DELETE FROM issue_lines WHERE issue_id=?").run(id);
      const ins = db.prepare(
        "INSERT INTO issue_lines (issue_id, item_id, batch, qty, location_id) VALUES (@issue_id,@item_id,@batch,@qty,@location_id)"
      );
      for (const sl of splitLines) {
        ins.run({
          issue_id: id,
          item_id: sl.item_id,
          batch: normalizeBatch(sl.batch),
          qty: sl.qty,
          location_id: sl.location_id ?? null
        });
      }

      for (const line of splitLines) {
        insertMovement({
          movementDate: doc.doc_date,
          refType: "ISSUE",
          refId: id,
          itemId: line.item_id,
          warehouseId: doc.warehouse_id,
          batch: normalizeBatch(line.batch),
          locationId: line.location_id ?? 0,
          qtyIn: 0,
          qtyOut: line.qty
        });
        upsertInventory(line.item_id, doc.warehouse_id, normalizeBatch(line.batch), line.location_id ?? 0, -line.qty);
      }
      db.prepare("UPDATE issue SET status='Posted', posted_by=?, posted_at=datetime('now') WHERE id=?").run(req.user.id, id);
      audit(req.user.id, "post", "issue", id, doc.doc_no, { from: "Approved", to: "Posted" });
    });

    try {
      tx();
      res.json({ ok: true });
    } catch (e) {
      res.status(400).json({ error: e.message || "Failed to post" });
    }
  });

  r.post("/issue/:id/void", requirePerm(PERM.TX_VOID), (req, res) => {
    const schema = z.object({ reason: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const id = Number(req.params.id);
    const doc = getDoc("issue", id);
    if (!ensureStatus(doc, "Posted", res)) return;
    const lines = getLines("issue_lines", "issue_id", id);

    const tx = db.transaction(() => {
      for (const line of lines) {
        insertMovement({
          movementDate: doc.doc_date,
          refType: "REVERSAL",
          refId: id,
          itemId: line.item_id,
          warehouseId: doc.warehouse_id,
          batch: normalizeBatch(line.batch),
          locationId: line.location_id ?? 0,
          qtyIn: line.qty,
          qtyOut: 0
        });
        upsertInventory(line.item_id, doc.warehouse_id, normalizeBatch(line.batch), line.location_id ?? 0, line.qty);
      }
      db.prepare("UPDATE issue SET status='Voided', voided_by=?, voided_at=datetime('now'), void_reason=? WHERE id=?").run(
        req.user.id,
        parsed.data.reason,
        id
      );
      audit(req.user.id, "void", "issue", id, doc.doc_no, { from: "Posted", to: "Voided", reason: parsed.data.reason });
    });
    tx();
    res.json({ ok: true });
  });

  // ---------- OUTPUT ----------
  r.get("/output", requirePerm(PERM.TX_READ), (req, res) => res.json({ rows: docList("production_output") }));

  r.get("/output/:id", requirePerm(PERM.TX_READ), (req, res) => {
    const id = Number(req.params.id);
    const issueLinks = db.prepare("SELECT issue_id FROM output_issue_links WHERE output_id=?").all(id).map((x) => x.issue_id);
    res.json({
      doc: getDoc("production_output", id),
      lines: getLines("production_output_lines", "output_id", id),
      issue_links: issueLinks
    });
  });

  r.post("/output", requirePerm(PERM.TX_CREATE), allowOUTPUT, (req, res) => {
    const schema = z.object({
      doc_date: z.string().min(1),
      warehouse_id: z.number().int().positive(),
      lines: z
        .array(
          z.object({
            item_id: z.number().int().positive(),
            batch: z.string().optional().nullable(),
            qty: z.number().positive(),
            location_id: z.number().int().positive().optional().nullable()
          })
        )
        .min(1),
      issue_links: z.array(z.number().int().positive()).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const data = parsed.data;

    const tx = db.transaction(() => {
      const docNo = asDocNo("OUT");
      const info = db
        .prepare("INSERT INTO production_output (doc_no, doc_date, warehouse_id, status, created_by) VALUES (?,?,?, 'Draft', ?)")
        .run(docNo, data.doc_date, data.warehouse_id, req.user.id);
      const id = info.lastInsertRowid;
      const stmt = db.prepare(
        "INSERT INTO production_output_lines (output_id, item_id, batch, qty, location_id) VALUES (@output_id,@item_id,@batch,@qty,@location_id)"
      );
      for (const line of data.lines) {
        stmt.run({
          output_id: id,
          item_id: line.item_id,
          batch: normalizeBatch(line.batch),
          qty: line.qty,
          location_id: line.location_id ?? null
        });
      }
      if (data.issue_links?.length) {
        const linkStmt = db.prepare("INSERT OR IGNORE INTO output_issue_links (output_id, issue_id) VALUES (?,?)");
        for (const issueId of data.issue_links) linkStmt.run(id, issueId);
      }
      audit(req.user.id, "create", "output", id, docNo, { status: "Draft" });
      res.status(201).json({ id, doc_no: docNo });
    });
    tx();
  });

  r.put("/output/:id", requirePerm(PERM.TX_CREATE), allowOUTPUT, (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("production_output", id);
    if (!ensureStatus(doc, "Draft", res)) return;

    const schema = z.object({
      doc_date: z.string().min(1),
      warehouse_id: z.number().int().positive(),
      lines: z
        .array(
          z.object({
            item_id: z.number().int().positive(),
            batch: z.string().optional().nullable(),
            qty: z.number().positive(),
            location_id: z.number().int().positive().optional().nullable()
          })
        )
        .min(1),
      issue_links: z.array(z.number().int().positive()).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const data = parsed.data;

    const tx = db.transaction(() => {
      db.prepare("UPDATE production_output SET doc_date=?, warehouse_id=? WHERE id=?").run(data.doc_date, data.warehouse_id, id);
      db.prepare("DELETE FROM production_output_lines WHERE output_id=?").run(id);
      const stmt = db.prepare(
        "INSERT INTO production_output_lines (output_id, item_id, batch, qty, location_id) VALUES (@output_id,@item_id,@batch,@qty,@location_id)"
      );
      for (const line of data.lines) {
        stmt.run({
          output_id: id,
          item_id: line.item_id,
          batch: normalizeBatch(line.batch),
          qty: line.qty,
          location_id: line.location_id ?? null
        });
      }
      db.prepare("DELETE FROM output_issue_links WHERE output_id=?").run(id);
      if (data.issue_links?.length) {
        const linkStmt = db.prepare("INSERT OR IGNORE INTO output_issue_links (output_id, issue_id) VALUES (?,?)");
        for (const issueId of data.issue_links) linkStmt.run(id, issueId);
      }
      audit(req.user.id, "update", "output", id, doc.doc_no, { status: "Draft" });
      res.json({ ok: true });
    });
    tx();
  });

  r.post("/output/:id/submit", requirePerm(PERM.TX_SUBMIT), allowOUTPUT, (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("production_output", id);
    if (!ensureStatus(doc, "Draft", res)) return;
    try {
      ensureWarehouseActive(doc.warehouse_id);
      const lines = getLines("production_output_lines", "output_id", id);
      validateLocationsForWarehouse(doc.warehouse_id, lines);
      validateLineItems({ lines, allowedCategories: ["DTY"], requireBatchForCategories: [] });
    } catch (e) {
      return res.status(400).json({ error: e.message || "Validation failed" });
    }
    db.prepare("UPDATE production_output SET status='Submitted', submitted_at=datetime('now'), reject_reason=NULL WHERE id=?").run(id);
    audit(req.user.id, "submit", "output", id, doc.doc_no, { from: "Draft", to: "Submitted" });
    res.json({ ok: true });
  });

  r.post("/output/:id/approve", requirePerm(PERM.TX_APPROVE), (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("production_output", id);
    if (!ensureStatus(doc, "Submitted", res)) return;
    db.prepare("UPDATE production_output SET status='Approved', approved_by=?, approved_at=datetime('now') WHERE id=?").run(req.user.id, id);
    audit(req.user.id, "approve", "output", id, doc.doc_no, { from: "Submitted", to: "Approved" });
    res.json({ ok: true });
  });

  r.post("/output/:id/reject", requirePerm(PERM.TX_APPROVE), (req, res) => {
    const schema = z.object({ reason: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const id = Number(req.params.id);
    const doc = getDoc("production_output", id);
    if (!ensureStatus(doc, "Submitted", res)) return;
    db.prepare("UPDATE production_output SET status='Draft', reject_reason=? WHERE id=?").run(parsed.data.reason, id);
    audit(req.user.id, "reject", "output", id, doc.doc_no, { to: "Draft", reason: parsed.data.reason });
    res.json({ ok: true });
  });

  r.post("/output/:id/post", requirePerm(PERM.TX_POST), (req, res) => {
    const id = Number(req.params.id);
    const doc = getDoc("production_output", id);
    if (!ensureStatus(doc, "Approved", res)) return;
    const lines = getLines("production_output_lines", "output_id", id);

    const tx = db.transaction(() => {
      ensureWarehouseActive(doc.warehouse_id);
      validateLocationsForWarehouse(doc.warehouse_id, lines);
      validateLineItems({ lines, allowedCategories: ["DTY"], requireBatchForCategories: [] });
      for (const line of lines) {
        insertMovement({
          movementDate: doc.doc_date,
          refType: "OUTPUT",
          refId: id,
          itemId: line.item_id,
          warehouseId: doc.warehouse_id,
          batch: normalizeBatch(line.batch),
          locationId: line.location_id ?? 0,
          qtyIn: line.qty,
          qtyOut: 0
        });
        upsertInventory(line.item_id, doc.warehouse_id, normalizeBatch(line.batch), line.location_id ?? 0, line.qty);
      }
      db.prepare("UPDATE production_output SET status='Posted', posted_by=?, posted_at=datetime('now') WHERE id=?").run(req.user.id, id);
      audit(req.user.id, "post", "output", id, doc.doc_no, { from: "Approved", to: "Posted" });
    });
    tx();
    res.json({ ok: true });
  });

  r.post("/output/:id/void", requirePerm(PERM.TX_VOID), (req, res) => {
    const schema = z.object({ reason: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const id = Number(req.params.id);
    const doc = getDoc("production_output", id);
    if (!ensureStatus(doc, "Posted", res)) return;
    const lines = getLines("production_output_lines", "output_id", id);

    const tx = db.transaction(() => {
      for (const line of lines) {
        insertMovement({
          movementDate: doc.doc_date,
          refType: "REVERSAL",
          refId: id,
          itemId: line.item_id,
          warehouseId: doc.warehouse_id,
          batch: normalizeBatch(line.batch),
          locationId: line.location_id ?? 0,
          qtyIn: 0,
          qtyOut: line.qty
        });
        upsertInventory(line.item_id, doc.warehouse_id, normalizeBatch(line.batch), line.location_id ?? 0, -line.qty);
      }
      db.prepare(
        "UPDATE production_output SET status='Voided', voided_by=?, voided_at=datetime('now'), void_reason=? WHERE id=?"
      ).run(req.user.id, parsed.data.reason, id);
      audit(req.user.id, "void", "output", id, doc.doc_no, { from: "Posted", to: "Voided", reason: parsed.data.reason });
    });
    tx();
    res.json({ ok: true });
  });

  return r;
}

module.exports = { transactionsRouter };
