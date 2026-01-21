import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import Modal from "../components/Modal.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";
import { canWriteMaster } from "../rbac.js";
import { useAuth } from "../auth.jsx";

function MinStockForm({ items, warehouses, onSave, saving }) {
  const [itemId, setItemId] = useState(items[0]?.id || "");
  const [warehouseId, setWarehouseId] = useState("");
  const [minQty, setMinQty] = useState(0);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          item_id: Number(itemId),
          warehouse_id: warehouseId ? Number(warehouseId) : null,
          min_qty: Number(minQty)
        });
      }}
      className="row"
      style={{ flexDirection: "column", alignItems: "stretch" }}
    >
      <div className="row">
        <label style={{ flex: 2 }}>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Item</div>
          <select className="select" value={itemId} onChange={(e) => setItemId(e.target.value)}>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.code} — {it.name}
              </option>
            ))}
          </select>
        </label>
        <label style={{ flex: 2 }}>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Warehouse (opsional)</div>
          <select className="select" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">ALL</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Min Qty</div>
          <input className="input" type="number" step="0.01" value={minQty} onChange={(e) => setMinQty(e.target.value)} />
        </label>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? "Menyimpan…" : "Simpan"}
        </button>
      </div>
    </form>
  );
}

export default function MinStockPage() {
  const { user } = useAuth();
  const writable = canWriteMaster(user?.role);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rows, setRows] = useState([]);
  const [items, setItems] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [q, setQ] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState(null);

  function refresh() {
    setLoading(true);
    setError(null);
    Promise.all([api.minStock(), api.items(), api.warehouses()])
      .then(([ms, it, wh]) => {
        setRows(ms.minStock);
        setItems(it.items);
        setWarehouses(wh.warehouses);
      })
      .catch(setError)
      .finally(() => setLoading(false));
  }

  useEffect(() => refresh(), []);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return rows;
    return rows.filter((r) => (r.item_code || "").toLowerCase().includes(qq) || (r.item_name || "").toLowerCase().includes(qq));
  }, [rows, q]);

  async function save(payload) {
    setSaving(true);
    setModalError(null);
    try {
      await api.upsertMinStock(payload);
      setModalOpen(false);
      refresh();
    } catch (e) {
      setModalError(e.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState error={error} />;

  return (
    <div className="panel">
      <div className="panelHeader">
        <div style={{ fontWeight: 800 }}>Stok Minimum</div>
        <div className="row">
          <input className="input" placeholder="Cari item…" value={q} onChange={(e) => setQ(e.target.value)} />
          {writable && (
            <button className="btn primary" onClick={() => setModalOpen(true)}>
              + Atur Stok Minimum
            </button>
          )}
        </div>
      </div>
      <div className="panelBody">
        {filtered.length === 0 ? (
          <EmptyState />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Warehouse</th>
                <th>Min Qty</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="mono">{r.item_code}</div>
                    <div style={{ color: "var(--muted)", fontSize: 12 }}>{r.item_name}</div>
                  </td>
                  <td>{r.warehouse_code ? `${r.warehouse_code} — ${r.warehouse_name}` : "ALL"}</td>
                  <td className="mono">{r.min_qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <Modal title="Atur Stok Minimum" onClose={() => setModalOpen(false)}>
          {modalError && (
            <div className="errorBox" style={{ marginBottom: 12 }}>
              {modalError}
            </div>
          )}
          <MinStockForm items={items} warehouses={warehouses} onSave={save} saving={saving} />
        </Modal>
      )}
    </div>
  );
}
