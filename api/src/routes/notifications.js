const express = require("express");
const { PERM, requirePerm } = require("../rbac");

function notificationsRouter({ db }) {
  const r = express.Router();

  r.get("/summary", requirePerm(PERM.INVENTORY_READ), (req, res) => {
    const lowStock = db
      .prepare(
        `SELECT COUNT(*) AS c
         FROM (
           SELECT b.item_id, b.warehouse_id, SUM(b.qty) AS qty
           FROM inventory_balance b
           GROUP BY b.item_id, b.warehouse_id
         ) s
         LEFT JOIN min_stock ms ON ms.item_id = s.item_id AND (ms.warehouse_id = s.warehouse_id OR ms.warehouse_id IS NULL)
         WHERE s.qty <= COALESCE(ms.min_qty, 0)`
      )
      .get();

    const pending = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM grn WHERE status='Submitted') +
           (SELECT COUNT(*) FROM issue WHERE status='Submitted') +
           (SELECT COUNT(*) FROM production_output WHERE status='Submitted')
           AS c`
      )
      .get();

    res.json({ lowStockCount: lowStock.c, pendingApprovalsCount: pending.c });
  });

  r.get("/pending-approvals", requirePerm(PERM.TX_APPROVE), (req, res) => {
    const grn = db.prepare("SELECT id, doc_no, doc_date, status, warehouse_id FROM grn WHERE status='Submitted' ORDER BY id DESC").all();
    const issue = db
      .prepare("SELECT id, doc_no, doc_date, status, warehouse_id FROM issue WHERE status='Submitted' ORDER BY id DESC")
      .all();
    const output = db
      .prepare("SELECT id, doc_no, doc_date, status, warehouse_id FROM production_output WHERE status='Submitted' ORDER BY id DESC")
      .all();
    res.json({ grn, issue, output });
  });

  r.get("/ready-to-post", requirePerm(PERM.TX_POST), (req, res) => {
    const grn = db.prepare("SELECT id, doc_no, doc_date, status, warehouse_id FROM grn WHERE status='Approved' ORDER BY id DESC").all();
    const issue = db.prepare("SELECT id, doc_no, doc_date, status, warehouse_id FROM issue WHERE status='Approved' ORDER BY id DESC").all();
    const output = db
      .prepare("SELECT id, doc_no, doc_date, status, warehouse_id FROM production_output WHERE status='Approved' ORDER BY id DESC")
      .all();
    res.json({ grn, issue, output });
  });

  return r;
}

module.exports = { notificationsRouter };
