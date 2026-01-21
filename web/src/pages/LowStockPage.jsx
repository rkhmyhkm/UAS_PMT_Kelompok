import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";
import { demo } from "../demoData.js";

export default function LowStockPage() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState("");
  const [warning, setWarning] = useState(null);

  function refresh() {
    setLoading(true);
    setError(null);
    setWarning(null);
    api
      .stockOverview({})
      .then((r) => {
        setRows((r.stock || []).filter((x) => x.low_stock));
        if (r.warning) setWarning(r.warning);
      })
      .catch(() => {
        setRows(demo.stock.filter((x) => x.low_stock));
        setWarning("Mode demo: data stok menipis lokal ditampilkan karena server bermasalah.");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => refresh(), []);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return rows;
    return rows.filter((r) => (r.item_code || "").toLowerCase().includes(qq) || (r.item_name || "").toLowerCase().includes(qq));
  }, [rows, q]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState error={error} />;

  return (
    <div className="panel">
      <div className="panelHeader">
        <div style={{ fontWeight: 800 }}>Stok Menipis</div>
        <div className="row">
          <input className="input" placeholder="Cari item…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" onClick={refresh}>
            Muat Ulang
          </button>
        </div>
      </div>
      <div className="panelBody">
        {warning && (
          <div className="panel" style={{ background: "rgba(238,243,249,.9)", marginBottom: 12 }}>
            <div className="panelBody" style={{ color: "var(--muted)", fontSize: 13 }}>{warning}</div>
          </div>
        )}
        {filtered.length === 0 ? (
          <EmptyState title="Tidak ada low stock" />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Warehouse</th>
                <th>Loc</th>
                <th>Batch</th>
                <th>Qty</th>
                <th>Min</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, idx) => (
                <tr key={`${r.item_id}|${r.warehouse_id}|${r.batch}|${idx}`} style={{ background: "rgba(255,204,102,.10)" }}>
                  <td>
                    <div className="mono">{r.item_code}</div>
                    <div style={{ color: "var(--muted)", fontSize: 12 }}>
                      {r.item_name} • {r.category} • {r.uom}
                    </div>
                  </td>
                  <td className="mono">{r.warehouse_code}</td>
                  <td className="mono">{r.location_code || "-"}</td>
                  <td className="mono">{r.batch || "-"}</td>
                  <td className="mono">{Number(r.qty).toFixed(2)}</td>
                  <td className="mono">{Number(r.min_qty || 0).toFixed(2)}</td>
                  <td style={{ textAlign: "right" }}>
                    <button className="btn" onClick={() => nav(`/inventory/ledger?item_id=${r.item_id}`)}>
                      Kartu Stok
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
