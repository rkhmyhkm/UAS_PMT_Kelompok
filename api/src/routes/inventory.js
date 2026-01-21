const express = require("express");
const { z } = require("zod");
const { PERM, requirePerm } = require("../rbac");

function inventoryRouter({ db }) {
  const r = express.Router();

  function toOptionalId(value) {
    if (value == null) return null;
    const s = String(value).trim();
    if (!s || s === "undefined" || s === "null") return null;
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  r.get("/stock-overview", requirePerm(PERM.INVENTORY_READ), (req, res) => {
    try {
      const schema = z.object({ warehouse_id: z.string().optional(), q: z.string().optional() });
      const parsed = schema.safeParse(req.query);
      if (!parsed.success) return res.status(400).json({ error: "Invalid input" });

      const warehouseId = toOptionalId(parsed.data.warehouse_id);
      const q = (parsed.data.q || "").trim().toLowerCase();

      const rows = db
        .prepare(
          `SELECT
              b.item_id, i.code AS item_code, i.name AS item_name, i.category, i.uom,
              b.warehouse_id, w.code AS warehouse_code, w.name AS warehouse_name,
              b.batch, b.location_id, l.code AS location_code, l.name AS location_name, b.qty, b.updated_at
           FROM inventory_balance b
           JOIN items i ON i.id = b.item_id
           JOIN warehouses w ON w.id = b.warehouse_id
           LEFT JOIN locations l ON l.id = b.location_id
           WHERE (?1 IS NULL OR b.warehouse_id = ?1)
             AND i.active = 1
           ORDER BY i.code, b.batch`
        )
        .all(warehouseId);

      const filtered = q
        ? rows.filter((r) => (r.item_code || "").toLowerCase().includes(q) || (r.item_name || "").toLowerCase().includes(q))
        : rows;

      const minRows = db.prepare("SELECT item_id, warehouse_id, min_qty FROM min_stock").all();
      const minMap = new Map(minRows.map((m) => [`${m.item_id}|${m.warehouse_id ?? "ALL"}`, m.min_qty]));

      const stock = filtered.map((row) => {
        const minSpecific = minMap.get(`${row.item_id}|${row.warehouse_id}`);
        const minAll = minMap.get(`${row.item_id}|ALL`);
        const minQty = minSpecific ?? minAll ?? 0;
        return { ...row, min_qty: minQty, low_stock: row.qty <= minQty };
      });

      res.json({ stock });
    } catch (e) {
      // Never crash the UI; return empty with a warning.
      res.json({ stock: [], warning: String(e?.message || "Gagal memuat stok") });
    }
  });

  r.get("/item-ledger/:itemId", requirePerm(PERM.INVENTORY_READ), (req, res) => {
    try {
      const itemId = Number(req.params.itemId);
      const ledger = db
        .prepare(
          `SELECT movement_date, ref_type, ref_id, batch, qty_in, qty_out, warehouse_id, location_id
           FROM stock_movements
           WHERE item_id = ?
           ORDER BY id DESC
           LIMIT 200`
        )
        .all(itemId);
      res.json({ ledger });
    } catch (e) {
      res.json({ ledger: [], warning: String(e?.message || "Gagal memuat kartu stok") });
    }
  });

  r.get("/fifo-suggestion", requirePerm(PERM.INVENTORY_READ), (req, res) => {
    const schema = z.object({ item_id: z.string().min(1), warehouse_id: z.string().min(1), location_id: z.string().optional() });
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const itemId = toOptionalId(parsed.data.item_id);
    const warehouseId = toOptionalId(parsed.data.warehouse_id);
    const locationId = toOptionalId(parsed.data.location_id) ?? 0;
    if (!itemId || !warehouseId) return res.status(400).json({ error: "Invalid input" });
    try {
      const suggestion = db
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
           ORDER BY date(COALESCE(first_in,'9999-12-31')) ASC, b.batch ASC
           LIMIT 1`
        )
        .get(itemId, warehouseId, locationId);
      res.json({ suggestion: suggestion || null });
    } catch (e) {
      res.json({ suggestion: null, warning: String(e?.message || "Gagal ambil saran FIFO") });
    }
  });

  return r;
}

module.exports = { inventoryRouter };
