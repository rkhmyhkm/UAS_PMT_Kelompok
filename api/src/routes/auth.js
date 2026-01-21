const express = require("express");
const { z } = require("zod");
const { signToken, verifyPassword } = require("../auth");

function authRouter({ db, jwtSecret }) {
  const r = express.Router();

  r.post("/login", (req, res) => {
    const schema = z.object({ username: z.string().min(1), password: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const { username, password } = parsed.data;

    const user = db
      .prepare("SELECT id, username, password_hash, full_name, role, active FROM users WHERE username = ?")
      .get(username);
    if (!user || !user.active) return res.status(401).json({ error: "Invalid credentials" });
    if (!verifyPassword(password, user.password_hash)) return res.status(401).json({ error: "Invalid credentials" });

    const token = signToken({ id: user.id, username: user.username, full_name: user.full_name, role: user.role }, jwtSecret);
    return res.json({
      token,
      user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role }
    });
  });

  return r;
}

module.exports = { authRouter };

