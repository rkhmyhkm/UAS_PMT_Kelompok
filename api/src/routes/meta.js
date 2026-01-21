const express = require("express");

function metaRouter() {
  const r = express.Router();
  r.get("/health", (req, res) => res.json({ ok: true }));
  return r;
}

module.exports = { metaRouter };

