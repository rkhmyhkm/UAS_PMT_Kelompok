const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

function verifyPassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

function signToken(payload, secret) {
  return jwt.sign(payload, secret, { expiresIn: "12h" });
}

function authMiddleware(secret) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Unauthorized" });
    try {
      req.user = jwt.verify(token, secret);
      next();
    } catch {
      return res.status(401).json({ error: "Unauthorized" });
    }
  };
}

module.exports = { hashPassword, verifyPassword, signToken, authMiddleware };

