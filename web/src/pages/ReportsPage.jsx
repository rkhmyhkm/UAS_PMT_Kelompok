import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { canExport } from "../rbac.js";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";
import { demo } from "../demoData.js";

function toCsv(rows) {
  if (!rows?.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const lines = [headers.map(esc).join(",")];
  for (const r of rows) lines.push(headers.map((h) => esc(r[h])).join(","));
  return lines.join("\n");
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function downloadFromApi(url, token, filename) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.target = "_blank";
  a.rel = "noreferrer";
  // Token-based download: use fetch then blob
  return fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.blob();
    })
    .then((blob) => {
      const blobUrl = URL.createObjectURL(blob);
      a.href = blobUrl;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    });
}

export default function ReportsPage() {
  const { user } = useAuth();
  const allowExport = canExport(user?.role);
  const [sp, setSp] = useSearchParams();

  const tab = sp.get("tab") || "stock";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stockRows, setStockRows] = useState([]);
  const [mutationRows, setMutationRows] = useState([]);
  const [yieldRow, setYieldRow] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [items, setItems] = useState([]);
  const [warning, setWarning] = useState(null);

  const [from, setFrom] = useState(new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [warehouseId, setWarehouseId] = useState("");
  const [itemId, setItemId] = useState("");
  const [exporting, setExporting] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    setWarning(null);
    try {
      if (tab === "stock") {
        const r = await api.reportStock({ warehouse_id: warehouseId || undefined, item_id: itemId || undefined });
        setStockRows(r.rows);
        if (r.warning) setWarning(r.warning);
      } else if (tab === "mutation") {
        const r = await api.reportMutation(from, to, { warehouse_id: warehouseId || undefined, item_id: itemId || undefined });
        setMutationRows(r.rows);
        if (r.warning) setWarning(r.warning);
      } else if (tab === "yield") {
        const r = await api.reportYield(from, to, { warehouse_id: warehouseId || undefined });
        setYieldRow(r);
        if (r.warning) setWarning(r.warning);
      }
    } catch (e) {
      // Fallback demo (no server)
      setWarning("Mode demo: laporan lokal ditampilkan karena server bermasalah.");
      const stock = demo.stock;
      if (tab === "stock") {
        setStockRows(
          stock.map((s) => ({
            item_code: s.item_code,
            item_name: s.item_name,
            category: s.category,
            uom: s.uom,
            warehouse_code: s.warehouse_code,
            warehouse_name: s.warehouse_name,
            batch: s.batch,
            qty: s.qty
          }))
        );
      } else if (tab === "mutation") {
        setMutationRows([]);
      } else if (tab === "yield") {
        const poyUsed = 40;
        const dtyOut = 36;
        setYieldRow({
          mode: "demo",
          outputsCount: 1,
          linkedIssuesCount: 1,
          poyUsed,
          dtyOut,
          yieldRatio: dtyOut / poyUsed
        });
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    Promise.all([api.warehouses(), api.items()])
      .then(([w, it]) => {
        setWarehouses(w.warehouses);
        setItems(it.items);
      })
      .catch(() => {
        setWarehouses(demo.warehouses);
        setItems(demo.items);
      });
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const tabs = useMemo(
    () => [
      { key: "stock", label: "Stok" },
      { key: "mutation", label: "Mutasi" },
      { key: "yield", label: "Yield" }
    ],
    []
  );

  if (loading) return <LoadingState />;
  if (error) return <ErrorState error={error} />;

  return (
    <div className="panel">
      <div className="panelHeader">
        <div style={{ fontWeight: 800 }}>Laporan</div>
        <div className="row">
          {tabs.map((t) => (
            <button key={t.key} className={`btn ${tab === t.key ? "primary" : ""}`} onClick={() => setSp({ tab: t.key })}>
              {t.label}
            </button>
          ))}
          <div className="spacer" />
          <select className="select" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">Semua Gudang</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code}
              </option>
            ))}
          </select>
          {tab !== "yield" && (
            <select className="select" value={itemId} onChange={(e) => setItemId(e.target.value)}>
              <option value="">Semua Item</option>
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.code}
                </option>
              ))}
            </select>
          )}
          {(tab === "mutation" || tab === "yield") && (
            <>
              <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </>
          )}
          <button className="btn" onClick={load}>
            Terapkan
          </button>
          {allowExport && (
            <button
              className="btn"
              onClick={async () => {
                try {
                  setExporting(true);
                  const token = localStorage.getItem("token");
                  const today = new Date().toISOString().slice(0, 10);
                  if (tab === "stock") {
                    const url = api.exportStockCsv({ warehouse_id: warehouseId || "", item_id: itemId || "" });
                    await downloadFromApi(url, token, `report-stock-${today}.csv`);
                  } else if (tab === "mutation") {
                    const url = api.exportMutationCsv({ from, to, warehouse_id: warehouseId || "", item_id: itemId || "" });
                    await downloadFromApi(url, token, `report-mutation-${from}-${to}.csv`);
                  } else if (tab === "yield") {
                    const url = api.exportYieldCsv({ from, to, warehouse_id: warehouseId || "" });
                    await downloadFromApi(url, token, `report-yield-${from}-${to}.csv`);
                  }
                } catch (e) {
                  // Fallback to frontend export for resilience
                  if (tab === "yield") {
                    downloadText(
                      `report-yield-${from}-${to}.csv`,
                      toCsv([
                        {
                          from,
                          to,
                          mode: yieldRow.mode,
                          outputsCount: yieldRow.outputsCount,
                          linkedIssuesCount: yieldRow.linkedIssuesCount,
                          poyUsed: yieldRow.poyUsed,
                          dtyOut: yieldRow.dtyOut,
                          yieldRatio: yieldRow.yieldRatio
                        }
                      ])
                    );
                  } else {
                    const rows = tab === "stock" ? stockRows : mutationRows;
                    downloadText(`report-${tab}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
                  }
                } finally {
                  setExporting(false);
                }
              }}
              disabled={exporting}
            >
              {exporting ? "Mengekspor…" : "Ekspor CSV"}
            </button>
          )}
        </div>
      </div>
      <div className="panelBody">
        {warning && (
          <div className="panel" style={{ background: "rgba(238,243,249,.9)", marginBottom: 12 }}>
            <div className="panelBody" style={{ color: "var(--muted)", fontSize: 13 }}>{warning}</div>
          </div>
        )}
        {tab === "stock" && (
          <>
            {stockRows.length === 0 ? (
              <EmptyState />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Gudang</th>
                    <th>Batch</th>
                    <th>Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {stockRows.map((r, idx) => (
                    <tr key={idx}>
                      <td>
                        <div className="mono">{r.item_code}</div>
                        <div style={{ color: "var(--muted)", fontSize: 12 }}>
                          {r.item_name} • {r.category} • {r.uom}
                        </div>
                      </td>
                      <td className="mono">{r.warehouse_code}</td>
                      <td className="mono">{r.batch || "-"}</td>
                      <td className="mono">{Number(r.qty).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {tab === "mutation" && (
          <>
            {mutationRows.length === 0 ? (
              <EmptyState />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Gudang</th>
                    <th>IN</th>
                    <th>OUT</th>
                  </tr>
                </thead>
                <tbody>
                  {mutationRows.map((r, idx) => (
                    <tr key={idx}>
                      <td>
                        <div className="mono">{r.item_code}</div>
                        <div style={{ color: "var(--muted)", fontSize: 12 }}>
                          {r.item_name} • {r.category} • {r.uom}
                        </div>
                      </td>
                      <td className="mono">{r.warehouse_code}</td>
                      <td className="mono">{Number(r.qty_in || 0).toFixed(2)}</td>
                      <td className="mono">{Number(r.qty_out || 0).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {tab === "yield" && (
          <div className="cardGrid" style={{ gridTemplateColumns: "repeat(3, minmax(0,1fr))" }}>
            <div className="card">
              <div className="kpi">{Number(yieldRow?.poyUsed || 0).toFixed(2)}</div>
              <div className="label">Pemakaian POY</div>
            </div>
            <div className="card">
              <div className="kpi">{Number(yieldRow?.dtyOut || 0).toFixed(2)}</div>
              <div className="label">Output DTY</div>
            </div>
            <div className="card">
              <div className="kpi">{yieldRow?.yieldRatio == null ? "-" : yieldRow.yieldRatio.toFixed(4)}</div>
              <div className="label">Rendemen (DTY / POY)</div>
            </div>
            <div className="panel" style={{ gridColumn: "1 / -1", background: "rgba(238,243,249,.9)" }}>
              <div className="panelBody" style={{ color: "var(--muted)", fontSize: 13, lineHeight: 1.6 }}>
                Mode: <span className="mono">{yieldRow?.mode || "-"}</span> • Output diposting:{" "}
                <span className="mono">{yieldRow?.outputsCount ?? "-"}</span> • Issue tertaut:{" "}
                <span className="mono">{yieldRow?.linkedIssuesCount ?? "-"}</span>
                {yieldRow?.mode === "overall" && (
                  <div style={{ marginTop: 6 }}>
                    Catatan: tidak ada link Output↔Issue pada periode ini, yield dihitung dari total per-periode.
                  </div>
                )}
              </div>
            </div>
            <div style={{ gridColumn: "1 / -1", color: "var(--muted)", fontSize: 12 }}>
              Export memakai endpoint backend (dan tercatat di audit) untuk role yang diizinkan.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
