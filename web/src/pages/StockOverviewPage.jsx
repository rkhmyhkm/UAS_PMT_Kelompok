import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";
import { demo } from "../demoData.js";

export default function StockOverviewPage() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stock, setStock] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [warning, setWarning] = useState(null);

  const [warehouseId, setWarehouseId] = useState("");
  const [q, setQ] = useState("");

  function refresh() {
    setLoading(true);
    setError(null);
    setWarning(null);
    Promise.all([api.warehouses(), api.stockOverview({ warehouse_id: warehouseId || undefined, q })])
      .then(([wh, st]) => {
        setWarehouses(wh.warehouses);
        setStock(st.stock);
        if (st.warning) setWarning(st.warning);
      })
      .catch(() => {
        setWarehouses(demo.warehouses);
        setStock(demo.stock);
        setWarning("Mode demo: data stok lokal ditampilkan karena server bermasalah.");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = useMemo(() => stock.filter((r) => Math.abs(Number(r.qty || 0)) > 1e-9), [stock]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState error={error} />;

  return (
    <div className="panel">
      <div className="panelHeader">
        <div style={{ fontWeight: 800 }}>Ringkasan Stok</div>
        <div className="row">
          <select className="select" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">Semua Gudang</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code}
              </option>
            ))}
          </select>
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
        {rows.length === 0 ? (
          <EmptyState />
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
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={`${r.item_id}|${r.warehouse_id}|${r.batch}|${idx}`} style={{ background: r.low_stock ? "rgba(255,204,102,.10)" : "transparent" }}>
                  <td>
                    <div className="mono">{r.item_code}</div>
                    <div style={{ color: "var(--muted)", fontSize: 12 }}>
                      {r.item_name} • {r.category} • {r.uom}
                    </div>
                  </td>
                  <td>{r.warehouse_code}</td>
                  <td className="mono">{r.location_code || "-"}</td>
                  <td className="mono">{r.batch || "-"}</td>
                  <td className="mono">{Number(r.qty).toFixed(2)}</td>
                  <td className="mono">{Number(r.min_qty || 0).toFixed(2)}</td>
                  <td>{r.low_stock ? "MENIPIS" : "AMAN"}</td>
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
