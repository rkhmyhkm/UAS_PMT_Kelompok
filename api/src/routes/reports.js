const express = require("express");
const { z } = require("zod");
const { PERM, requirePerm } = require("../rbac");

function toCsv(rows) {
  if (!rows || rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const lines = [headers.map(esc).join(",")];
  for (const r of rows) lines.push(headers.map((h) => esc(r[h])).join(","));
  return lines.join("\n");
}

function toOptionalId(value) {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function reportsRouter({ db, audit }) {
  const r = express.Router();

  r.get("/stock", requirePerm(PERM.REPORT_READ), (req, res) => {
    try {
      const schema = z.object({ warehouse_id: z.string().optional(), item_id: z.string().optional() });
      const parsed = schema.safeParse(req.query);
      if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
      const warehouseId = toOptionalId(parsed.data.warehouse_id);
      const itemId = toOptionalId(parsed.data.item_id);
      const rows = db
        .prepare(
          `SELECT i.code AS item_code, i.name AS item_name, i.category, i.uom,
                  w.code AS warehouse_code, w.name AS warehouse_name,
                  b.batch, SUM(b.qty) AS qty
           FROM inventory_balance b
           JOIN items i ON i.id = b.item_id
           JOIN warehouses w ON w.id = b.warehouse_id
           WHERE (?1 IS NULL OR b.warehouse_id = ?1)
             AND (?2 IS NULL OR b.item_id = ?2)
           GROUP BY b.item_id, b.warehouse_id, b.batch
           ORDER BY i.code, w.code, b.batch`
        )
        .all(warehouseId, itemId);
      res.json({ rows });
    } catch (e) {
      res.json({ rows: [], warning: String(e?.message || "Gagal memuat laporan stok") });
    }
  });

  r.get("/mutation", requirePerm(PERM.REPORT_READ), (req, res) => {
    try {
      const schema = z.object({
        from: z.string().min(1),
        to: z.string().min(1),
        warehouse_id: z.string().optional(),
        item_id: z.string().optional()
      });
      const parsed = schema.safeParse(req.query);
      if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
      const { from, to } = parsed.data;
      const warehouseId = toOptionalId(parsed.data.warehouse_id);
      const itemId = toOptionalId(parsed.data.item_id);

      const rows = db
        .prepare(
          `SELECT i.code AS item_code, i.name AS item_name, i.category, i.uom,
                  w.code AS warehouse_code,
                  SUM(m.qty_in) AS qty_in,
                  SUM(m.qty_out) AS qty_out
           FROM stock_movements m
           JOIN items i ON i.id = m.item_id
           JOIN warehouses w ON w.id = m.warehouse_id
           WHERE date(m.movement_date) BETWEEN date(?) AND date(?)
             AND (?3 IS NULL OR m.warehouse_id = ?3)
             AND (?4 IS NULL OR m.item_id = ?4)
           GROUP BY m.item_id, m.warehouse_id
           ORDER BY i.code, w.code`
        )
        .all(from, to, warehouseId, itemId);
      res.json({ rows });
    } catch (e) {
      res.json({ rows: [], warning: String(e?.message || "Gagal memuat laporan mutasi") });
    }
  });

  r.get("/yield", requirePerm(PERM.REPORT_READ), (req, res) => {
    try {
      const schema = z.object({ from: z.string().min(1), to: z.string().min(1), warehouse_id: z.string().optional() });
      const parsed = schema.safeParse(req.query);
      if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
      const { from, to } = parsed.data;
      const warehouseId = toOptionalId(parsed.data.warehouse_id);

    const outputIds = db
      .prepare(
        `SELECT id
         FROM production_output
         WHERE status='Posted'
           AND date(doc_date) BETWEEN date(?) AND date(?)
           AND (?3 IS NULL OR warehouse_id = ?3)`
      )
      .all(from, to, warehouseId)
      .map((r) => r.id);

    let linkedIssueIds = [];
    if (outputIds.length) {
      const placeholders = outputIds.map(() => "?").join(",");
      linkedIssueIds = db
        .prepare(`SELECT DISTINCT issue_id FROM output_issue_links WHERE output_id IN (${placeholders})`)
        .all(...outputIds)
        .map((r) => r.issue_id);
    }

    let linkedPoyUsed = 0;
    if (linkedIssueIds.length) {
      const placeholders = linkedIssueIds.map(() => "?").join(",");
      linkedPoyUsed = db
        .prepare(
          `SELECT COALESCE(SUM(il.qty),0) AS qty
           FROM issue_lines il
           JOIN issue iss ON iss.id = il.issue_id
           JOIN items i ON i.id = il.item_id
           WHERE iss.status='Posted'
             AND i.category='POY'
             AND il.issue_id IN (${placeholders})
             AND (? IS NULL OR iss.warehouse_id = ?)`
        )
        .get(...linkedIssueIds, warehouseId, warehouseId).qty;
    }

    let linkedDtyOut = 0;
    if (outputIds.length) {
      const placeholders = outputIds.map(() => "?").join(",");
      linkedDtyOut = db
        .prepare(
          `SELECT COALESCE(SUM(ol.qty),0) AS qty
           FROM production_output_lines ol
           JOIN production_output o ON o.id = ol.output_id
           JOIN items i ON i.id = ol.item_id
           WHERE o.status='Posted'
             AND i.category='DTY'
             AND ol.output_id IN (${placeholders})`
        )
        .get(...outputIds).qty;
    }

    // Fallback overall (period-based) if no links exist
    const overallPoyUsed = db
      .prepare(
        `SELECT COALESCE(SUM(il.qty),0) AS qty
         FROM issue_lines il
         JOIN issue iss ON iss.id = il.issue_id
         JOIN items i ON i.id = il.item_id
         WHERE iss.status='Posted'
           AND i.category='POY'
           AND date(iss.doc_date) BETWEEN date(?) AND date(?)
           AND (?3 IS NULL OR iss.warehouse_id = ?3)`
      )
      .get(from, to, warehouseId).qty;

    const overallDtyOut = db
      .prepare(
        `SELECT COALESCE(SUM(ol.qty),0) AS qty
         FROM production_output_lines ol
         JOIN production_output o ON o.id = ol.output_id
         JOIN items i ON i.id = ol.item_id
         WHERE o.status='Posted'
           AND i.category='DTY'
           AND date(o.doc_date) BETWEEN date(?) AND date(?)
           AND (?3 IS NULL OR o.warehouse_id = ?3)`
      )
      .get(from, to, warehouseId).qty;

    const useLinked = linkedIssueIds.length > 0;
    const poyUsed = useLinked ? linkedPoyUsed : overallPoyUsed;
    const dtyOut = useLinked ? linkedDtyOut : overallDtyOut;
    const yieldRatio = poyUsed > 0 ? dtyOut / poyUsed : null;

      res.json({
        from,
        to,
        mode: useLinked ? "linked" : "overall",
        outputsCount: outputIds.length,
        linkedIssuesCount: linkedIssueIds.length,
        poyUsed,
        dtyOut,
        yieldRatio,
        linked: { poyUsed: linkedPoyUsed, dtyOut: linkedDtyOut },
        overall: { poyUsed: overallPoyUsed, dtyOut: overallDtyOut }
      });
    } catch (e) {
      res.json({
        from: req.query?.from,
        to: req.query?.to,
        mode: "error",
        outputsCount: 0,
        linkedIssuesCount: 0,
        poyUsed: 0,
        dtyOut: 0,
        yieldRatio: null,
        warning: String(e?.message || "Gagal memuat laporan yield")
      });
    }
  });

  // Exports (CSV) with audit
  r.get("/export/stock.csv", requirePerm(PERM.REPORT_EXPORT), (req, res) => {
    const schema = z.object({ warehouse_id: z.string().optional(), item_id: z.string().optional() });
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) return res.status(400).send("Invalid input");
    const warehouseId = toOptionalId(parsed.data.warehouse_id);
    const itemId = toOptionalId(parsed.data.item_id);

    const rows = db
      .prepare(
        `SELECT i.code AS item_code, i.name AS item_name, i.category, i.uom,
                w.code AS warehouse_code, w.name AS warehouse_name,
                b.batch, SUM(b.qty) AS qty
         FROM inventory_balance b
         JOIN items i ON i.id = b.item_id
         JOIN warehouses w ON w.id = b.warehouse_id
         WHERE (?1 IS NULL OR b.warehouse_id = ?1)
           AND (?2 IS NULL OR b.item_id = ?2)
         GROUP BY b.item_id, b.warehouse_id, b.batch
         ORDER BY i.code, w.code, b.batch`
      )
      .all(warehouseId, itemId);

    audit?.(req.user.id, "export", "report_stock", 0, null, { warehouseId, itemId, rows: rows.length });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="report-stock.csv"`);
    return res.send(toCsv(rows));
  });

  r.get("/export/mutation.csv", requirePerm(PERM.REPORT_EXPORT), (req, res) => {
    const schema = z.object({
      from: z.string().min(1),
      to: z.string().min(1),
      warehouse_id: z.string().optional(),
      item_id: z.string().optional()
    });
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) return res.status(400).send("Invalid input");
    const { from, to } = parsed.data;
    const warehouseId = toOptionalId(parsed.data.warehouse_id);
    const itemId = toOptionalId(parsed.data.item_id);

    const rows = db
      .prepare(
        `SELECT i.code AS item_code, i.name AS item_name, i.category, i.uom,
                w.code AS warehouse_code,
                SUM(m.qty_in) AS qty_in,
                SUM(m.qty_out) AS qty_out
         FROM stock_movements m
         JOIN items i ON i.id = m.item_id
         JOIN warehouses w ON w.id = m.warehouse_id
         WHERE date(m.movement_date) BETWEEN date(?) AND date(?)
           AND (?3 IS NULL OR m.warehouse_id = ?3)
           AND (?4 IS NULL OR m.item_id = ?4)
         GROUP BY m.item_id, m.warehouse_id
         ORDER BY i.code, w.code`
      )
      .all(from, to, warehouseId, itemId);

    audit?.(req.user.id, "export", "report_mutation", 0, null, { from, to, warehouseId, itemId, rows: rows.length });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="report-mutation.csv"`);
    return res.send(toCsv(rows));
  });

  r.get("/export/yield.csv", requirePerm(PERM.REPORT_EXPORT), (req, res) => {
    const schema = z.object({ from: z.string().min(1), to: z.string().min(1), warehouse_id: z.string().optional() });
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) return res.status(400).send("Invalid input");
    const { from, to } = parsed.data;
    const warehouseId = toOptionalId(parsed.data.warehouse_id);

    // Reuse JSON computation by calling local logic: easiest is compute via queries again
    const r1 = db
      .prepare(
        `SELECT id
         FROM production_output
         WHERE status='Posted'
           AND date(doc_date) BETWEEN date(?) AND date(?)
           AND (?3 IS NULL OR warehouse_id = ?3)`
      )
      .all(from, to, warehouseId)
      .map((x) => x.id);

    let linkedIssueIds = [];
    if (r1.length) {
      const placeholders = r1.map(() => "?").join(",");
      linkedIssueIds = db.prepare(`SELECT DISTINCT issue_id FROM output_issue_links WHERE output_id IN (${placeholders})`).all(...r1).map((x) => x.issue_id);
    }

    let linkedPoyUsed = 0;
    if (linkedIssueIds.length) {
      const placeholders = linkedIssueIds.map(() => "?").join(",");
      linkedPoyUsed = db
        .prepare(
          `SELECT COALESCE(SUM(il.qty),0) AS qty
           FROM issue_lines il
           JOIN issue iss ON iss.id = il.issue_id
           JOIN items i ON i.id = il.item_id
           WHERE iss.status='Posted'
             AND i.category='POY'
             AND il.issue_id IN (${placeholders})
             AND (? IS NULL OR iss.warehouse_id = ?)`
        )
        .get(...linkedIssueIds, warehouseId, warehouseId).qty;
    }

    let linkedDtyOut = 0;
    if (r1.length) {
      const placeholders = r1.map(() => "?").join(",");
      linkedDtyOut = db
        .prepare(
          `SELECT COALESCE(SUM(ol.qty),0) AS qty
           FROM production_output_lines ol
           JOIN production_output o ON o.id = ol.output_id
           JOIN items i ON i.id = ol.item_id
           WHERE o.status='Posted' AND i.category='DTY' AND ol.output_id IN (${placeholders})`
        )
        .get(...r1).qty;
    }

    const overallPoyUsed = db
      .prepare(
        `SELECT COALESCE(SUM(il.qty),0) AS qty
         FROM issue_lines il
         JOIN issue iss ON iss.id = il.issue_id
         JOIN items i ON i.id = il.item_id
         WHERE iss.status='Posted'
           AND i.category='POY'
           AND date(iss.doc_date) BETWEEN date(?) AND date(?)`
      )
      .get(from, to).qty;

    const overallDtyOut = db
      .prepare(
        `SELECT COALESCE(SUM(ol.qty),0) AS qty
         FROM production_output_lines ol
         JOIN production_output o ON o.id = ol.output_id
         JOIN items i ON i.id = ol.item_id
         WHERE o.status='Posted'
           AND i.category='DTY'
           AND date(o.doc_date) BETWEEN date(?) AND date(?)
           AND (?3 IS NULL OR o.warehouse_id = ?3)`
      )
      .get(from, to, warehouseId).qty;

    const useLinked = linkedIssueIds.length > 0;
    const poyUsed = useLinked ? linkedPoyUsed : overallPoyUsed;
    const dtyOut = useLinked ? linkedDtyOut : overallDtyOut;
    const yieldRatio = poyUsed > 0 ? dtyOut / poyUsed : null;

    const rows = [
      {
        from,
        to,
        warehouseId: warehouseId ?? "",
        mode: useLinked ? "linked" : "overall",
        outputsCount: r1.length,
        linkedIssuesCount: linkedIssueIds.length,
        poyUsed,
        dtyOut,
        yieldRatio
      }
    ];

    audit?.(req.user.id, "export", "report_yield", 0, null, { from, to, warehouseId, mode: rows[0].mode });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="report-yield.csv"`);
    return res.send(toCsv(rows));
  });

  return r;
}

module.exports = { reportsRouter };
