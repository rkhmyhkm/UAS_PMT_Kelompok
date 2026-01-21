const express = require("express");
const { z } = require("zod");
const { PERM, requirePerm } = require("../rbac");

function masterRouter({ db, audit }) {
  const r = express.Router();

  function handleDbError(res, e) {
    const msg = String(e?.message || "Database error");
    if (String(e?.code || "").startsWith("SQLITE_CONSTRAINT")) return res.status(400).json({ error: msg });
    return res.status(500).json({ error: "Server error" });
  }

  function toOptionalId(value) {
    if (value == null) return null;
    const s = String(value).trim();
    if (!s || s === "undefined" || s === "null") return null;
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  r.get("/items", requirePerm(PERM.MASTER_READ), (req, res) => {
    const items = db.prepare("SELECT * FROM items ORDER BY code").all();
    res.json({ items });
  });

  r.post("/items", requirePerm(PERM.MASTER_WRITE), (req, res) => {
    const schema = z.object({
      code: z.string().min(1),
      name: z.string().min(1),
      category: z.enum(["POY", "DTY", "SUPPORTING"]),
      spec: z.string().optional().nullable(),
      uom: z.string().min(1),
      active: z.boolean().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const item = parsed.data;
    const info = db
      .prepare("INSERT INTO items (code, name, category, spec, uom, active) VALUES (@code,@name,@category,@spec,@uom,@active)")
      .run({ ...item, spec: item.spec ?? null, active: item.active === false ? 0 : 1 });
    audit(req.user.id, "create", "item", info.lastInsertRowid, item.code, { item });
    res.status(201).json({ id: info.lastInsertRowid });
  });

  r.put("/items/:id", requirePerm(PERM.MASTER_WRITE), (req, res) => {
    const schema = z.object({
      code: z.string().min(1),
      name: z.string().min(1),
      category: z.enum(["POY", "DTY", "SUPPORTING"]),
      spec: z.string().optional().nullable(),
      uom: z.string().min(1),
      active: z.boolean().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const item = parsed.data;
    const id = Number(req.params.id);
    const info = db
      .prepare(
        "UPDATE items SET code=@code, name=@name, category=@category, spec=@spec, uom=@uom, active=@active WHERE id=@id"
      )
      .run({ ...item, id, spec: item.spec ?? null, active: item.active === false ? 0 : 1 });
    if (info.changes === 0) return res.status(404).json({ error: "Not found" });
    audit(req.user.id, "update", "item", id, item.code, { item });
    res.json({ ok: true });
  });

  r.get("/warehouses", requirePerm(PERM.MASTER_READ), (req, res) => {
    const warehouses = db.prepare("SELECT * FROM warehouses ORDER BY code").all();
    res.json({ warehouses });
  });

  r.post("/warehouses", requirePerm(PERM.MASTER_WRITE), (req, res) => {
    const schema = z.object({ code: z.string().min(1), name: z.string().min(1), active: z.boolean().optional() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const w = parsed.data;
    const info = db.prepare("INSERT INTO warehouses (code,name,active) VALUES (@code,@name,@active)").run({
      ...w,
      active: w.active === false ? 0 : 1
    });
    audit(req.user.id, "create", "warehouse", info.lastInsertRowid, w.code, { warehouse: w });
    res.status(201).json({ id: info.lastInsertRowid });
  });

  r.put("/warehouses/:id", requirePerm(PERM.MASTER_WRITE), (req, res) => {
    const schema = z.object({ code: z.string().min(1), name: z.string().min(1), active: z.boolean().optional() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const w = parsed.data;
    const id = Number(req.params.id);
    const info = db.prepare("UPDATE warehouses SET code=@code, name=@name, active=@active WHERE id=@id").run({
      ...w,
      id,
      active: w.active === false ? 0 : 1
    });
    if (info.changes === 0) return res.status(404).json({ error: "Not found" });
    audit(req.user.id, "update", "warehouse", id, w.code, { warehouse: w });
    res.json({ ok: true });
  });

  r.get("/min-stock", requirePerm(PERM.MASTER_READ), (req, res) => {
    const rows = db
      .prepare(
        `SELECT ms.id, ms.min_qty, ms.item_id, ms.warehouse_id,
                i.code AS item_code, i.name AS item_name,
                w.code AS warehouse_code, w.name AS warehouse_name
         FROM min_stock ms
         JOIN items i ON i.id = ms.item_id
         LEFT JOIN warehouses w ON w.id = ms.warehouse_id
         ORDER BY i.code, w.code`
      )
      .all();
    res.json({ minStock: rows });
  });

  r.post("/min-stock", requirePerm(PERM.MASTER_WRITE), (req, res) => {
    const schema = z.object({
      item_id: z.number().int().positive(),
      warehouse_id: z.number().int().positive().optional().nullable(),
      min_qty: z.number().nonnegative()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const ms = parsed.data;
    db.prepare("INSERT OR REPLACE INTO min_stock (item_id, warehouse_id, min_qty) VALUES (@item_id,@warehouse_id,@min_qty)").run({
      ...ms,
      warehouse_id: ms.warehouse_id ?? null
    });
    audit(req.user.id, "upsert", "min_stock", 0, null, { minStock: ms });
    res.status(201).json({ ok: true });
  });

  // Locations (optional)
  r.get("/locations", requirePerm(PERM.MASTER_READ), (req, res) => {
    const schema = z.object({ warehouse_id: z.string().optional() });
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const warehouseId = toOptionalId(parsed.data.warehouse_id);
    try {
      const rows = db
        .prepare(
          `SELECT l.*, w.code AS warehouse_code, w.name AS warehouse_name
           FROM locations l
           JOIN warehouses w ON w.id = l.warehouse_id
           WHERE (?1 IS NULL OR l.warehouse_id = ?1)
           ORDER BY w.code, l.code`
        )
        .all(warehouseId);
      res.json({ locations: rows });
    } catch (e) {
      res.json({ locations: [], warning: String(e?.message || "Gagal memuat lokasi") });
    }
  });

  r.post("/locations", requirePerm(PERM.MASTER_WRITE), (req, res) => {
    const schema = z.object({
      warehouse_id: z.number().int().positive(),
      code: z.string().min(1),
      name: z.string().min(1),
      active: z.boolean().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    try {
      const l = parsed.data;
      const info = db
        .prepare("INSERT INTO locations (warehouse_id, code, name, active) VALUES (@warehouse_id,@code,@name,@active)")
        .run({ ...l, active: l.active === false ? 0 : 1 });
      audit(req.user.id, "create", "location", info.lastInsertRowid, l.code, { location: l });
      res.status(201).json({ id: info.lastInsertRowid });
    } catch (e) {
      return handleDbError(res, e);
    }
  });

  r.put("/locations/:id", requirePerm(PERM.MASTER_WRITE), (req, res) => {
    const schema = z.object({
      warehouse_id: z.number().int().positive(),
      code: z.string().min(1),
      name: z.string().min(1),
      active: z.boolean().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    try {
      const l = parsed.data;
      const id = Number(req.params.id);
      const info = db
        .prepare("UPDATE locations SET warehouse_id=@warehouse_id, code=@code, name=@name, active=@active WHERE id=@id")
        .run({ ...l, id, active: l.active === false ? 0 : 1 });
      if (info.changes === 0) return res.status(404).json({ error: "Not found" });
      audit(req.user.id, "update", "location", id, l.code, { location: l });
      res.json({ ok: true });
    } catch (e) {
      return handleDbError(res, e);
    }
  });

  return r;
}

module.exports = { masterRouter };
