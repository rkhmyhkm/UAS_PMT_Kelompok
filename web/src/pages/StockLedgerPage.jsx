import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { EmptyState, LoadingState } from "../components/States.jsx";
import { demo } from "../demoData.js";

export default function StockLedgerPage() {
  const [sp, setSp] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [warning, setWarning] = useState(null);

  const [items, setItems] = useState([]);
  const [selectedItemId, setSelectedItemId] = useState(sp.get("item_id") || "");
  const [ledger, setLedger] = useState([]);

  useEffect(() => {
    setLoading(true);
    setWarning(null);
    api
      .items()
      .then((r) => {
        setItems(r.items);
        if (!selectedItemId && r.items[0]?.id) setSelectedItemId(String(r.items[0].id));
      })
      .catch(() => {
        setItems(demo.items);
        if (!selectedItemId && demo.items[0]?.id) setSelectedItemId(String(demo.items[0].id));
        setWarning("Mode demo: kartu stok lokal ditampilkan karena server bermasalah.");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedItemId) return;
    setSp({ item_id: selectedItemId }, { replace: true });
    api
      .itemLedger(selectedItemId)
      .then((r) => setLedger(r.ledger))
      .catch(() => {
        setLedger(demo.ledger.filter((x) => String(x.item_id) === String(selectedItemId)));
        setWarning("Mode demo: kartu stok lokal ditampilkan karena server bermasalah.");
      });
  }, [selectedItemId, setSp]);

  const selectedItem = useMemo(() => items.find((i) => String(i.id) === String(selectedItemId)), [items, selectedItemId]);

  if (loading) return <LoadingState />;

  return (
    <div className="panel">
      <div className="panelHeader">
        <div style={{ fontWeight: 800 }}>Kartu Stok</div>
        <div className="row">
          <select className="select" value={selectedItemId} onChange={(e) => setSelectedItemId(e.target.value)}>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.code} — {it.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="panelBody">
        {warning && (
          <div className="panel" style={{ background: "rgba(238,243,249,.9)", marginBottom: 12 }}>
            <div className="panelBody" style={{ color: "var(--muted)", fontSize: 13 }}>{warning}</div>
          </div>
        )}
        {selectedItem && (
          <div style={{ color: "var(--muted)", fontSize: 13, marginBottom: 10 }}>
            Item: <span className="mono">{selectedItem.code}</span> • {selectedItem.category} • {selectedItem.uom}
          </div>
        )}

        {ledger.length === 0 ? (
          <EmptyState title="Belum ada pergerakan untuk item ini" />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Ref</th>
                <th>Loc</th>
                <th>Batch</th>
                <th>IN</th>
                <th>OUT</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((m, idx) => (
                <tr key={idx}>
                  <td className="mono">{m.movement_date}</td>
                  <td className="mono">
                    {m.ref_type}#{m.ref_id}
                  </td>
                  <td className="mono">{m.location_id || "-"}</td>
                  <td className="mono">{m.batch || "-"}</td>
                  <td className="mono">{Number(m.qty_in || 0).toFixed(2)}</td>
                  <td className="mono">{Number(m.qty_out || 0).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
