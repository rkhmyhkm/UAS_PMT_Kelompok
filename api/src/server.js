const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const dotenv = require("dotenv");

const { connectDb, migrate } = require("./db");
const { seed } = require("./seed");
const { authMiddleware } = require("./auth");

const { metaRouter } = require("./routes/meta");
const { authRouter } = require("./routes/auth");
const { masterRouter } = require("./routes/master");
const { transactionsRouter } = require("./routes/transactions");
const { inventoryRouter } = require("./routes/inventory");
const { notificationsRouter } = require("./routes/notifications");
const { reportsRouter } = require("./routes/reports");
const { systemRouter } = require("./routes/system");

dotenv.config();

const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const DB_FILE = process.env.DB_FILE || "./data/wms.sqlite";
const ALLOW_SEED = String(process.env.ALLOW_SEED || "true").toLowerCase() === "true";

const db = connectDb(DB_FILE);
migrate(db);
if (ALLOW_SEED) seed(db);

function audit(userId, action, entityType, entityId, entityNo, detail) {
  try {
    db.prepare(
      "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, entity_no, detail_json) VALUES (?,?,?,?,?,?)"
    ).run(userId, action, entityType, entityId, entityNo, detail ? JSON.stringify(detail) : null);
  } catch {
    // ignore audit failures
  }
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

// Public
app.use("/api", metaRouter());
app.use("/api/auth", authRouter({ db, jwtSecret: JWT_SECRET }));
app.get("/api/auth/me", authMiddleware(JWT_SECRET), (req, res) => res.json({ user: req.user }));

// Protected
app.use("/api", authMiddleware(JWT_SECRET));
app.use("/api/master", masterRouter({ db, audit }));
app.use("/api/tx", transactionsRouter({ db, audit }));
app.use("/api/inventory", inventoryRouter({ db }));
app.use("/api/notifications", notificationsRouter({ db }));
app.use("/api/reports", reportsRouter({ db, audit }));
app.use("/api/system", systemRouter({ db, audit }));

app.use((err, req, res, next) => {
  // eslint-disable-next-line no-console
  console.error(err);
  res.status(500).json({ error: "Server error" });
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`API listening on http://localhost:${PORT}`);
});
