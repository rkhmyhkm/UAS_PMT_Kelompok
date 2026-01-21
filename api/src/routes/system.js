const express = require("express");
const { z } = require("zod");
const { PERM, requirePerm, ROLE } = require("../rbac");
const { hashPassword } = require("../auth");

function systemRouter({ db, audit }) {
  const r = express.Router();

  r.get("/users", requirePerm(PERM.USER_ADMIN), (req, res) => {
    const users = db.prepare("SELECT id, username, full_name, role, active, created_at FROM users ORDER BY username").all();
    res.json({ users });
  });

  r.post("/users", requirePerm(PERM.USER_ADMIN), (req, res) => {
    const schema = z.object({
      username: z.string().min(3),
      password: z.string().min(6),
      full_name: z.string().min(1),
      role: z.enum(Object.values(ROLE)),
      active: z.boolean().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const u = parsed.data;
    const info = db
      .prepare("INSERT INTO users (username,password_hash,full_name,role,active) VALUES (@username,@password_hash,@full_name,@role,@active)")
      .run({ ...u, password_hash: hashPassword(u.password), active: u.active === false ? 0 : 1 });
    audit(req.user.id, "create", "user", info.lastInsertRowid, u.username, { user: { ...u, password: undefined } });
    res.status(201).json({ id: info.lastInsertRowid });
  });

  r.put("/users/:id", requirePerm(PERM.USER_ADMIN), (req, res) => {
    const schema = z.object({
      full_name: z.string().min(1),
      role: z.enum(Object.values(ROLE)),
      active: z.boolean().optional(),
      password: z.string().min(6).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const u = parsed.data;
    const id = Number(req.params.id);
    const tx = db.transaction(() => {
      db.prepare("UPDATE users SET full_name=@full_name, role=@role, active=@active WHERE id=@id").run({
        id,
        full_name: u.full_name,
        role: u.role,
        active: u.active === false ? 0 : 1
      });
      if (u.password) {
        db.prepare("UPDATE users SET password_hash=@password_hash WHERE id=@id").run({ id, password_hash: hashPassword(u.password) });
      }
    });
    tx();
    audit(req.user.id, "update", "user", id, null, { user: { ...u, password: undefined } });
    res.json({ ok: true });
  });

  r.get("/audit", requirePerm(PERM.AUDIT_READ), (req, res) => {
    try {
      const auditRows = db
        .prepare(
          `SELECT a.*, u.username
           FROM audit_logs a
           JOIN users u ON u.id = a.user_id
           ORDER BY a.id DESC
           LIMIT 200`
        )
        .all();
      res.json({ audit: auditRows });
    } catch (e) {
      res.json({ audit: [], warning: String(e?.message || "Gagal memuat audit log") });
    }
  });

  return r;
}

module.exports = { systemRouter };
