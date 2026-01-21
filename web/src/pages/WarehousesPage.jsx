import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import Modal from "../components/Modal.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";
import { canWriteMaster } from "../rbac.js";
import { useAuth } from "../auth.jsx";

function WarehouseForm({ initial, onSave, saving }) {
  const [code, setCode] = useState(initial?.code || "");
  const [name, setName] = useState(initial?.name || "");
  const [active, setActive] = useState(initial?.active ? true : false);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ code, name, active });
      }}
      className="row"
      style={{ flexDirection: "column", alignItems: "stretch" }}
    >
      <div className="row">
        <label style={{ flex: 1 }}>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Kode</div>
          <input className="input" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label style={{ flex: 2 }}>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Nama</div>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      </div>
      <label style={{ marginTop: 10 }}>
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Aktif
      </label>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? "Menyimpan…" : "Simpan"}
        </button>
      </div>
    </form>
  );
}

export default function WarehousesPage() {
  const { user } = useAuth();
  const writable = canWriteMaster(user?.role);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [q, setQ] = useState("");
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState(null);

  function refresh() {
    setLoading(true);
    setError(null);
    api
      .warehouses()
      .then((r) => setWarehouses(r.warehouses))
      .catch(setError)
      .finally(() => setLoading(false));
  }

  useEffect(() => refresh(), []);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return warehouses;
    return warehouses.filter((w) => (w.code || "").toLowerCase().includes(qq) || (w.name || "").toLowerCase().includes(qq));
  }, [warehouses, q]);

  async function save(payload) {
    setSaving(true);
    setModalError(null);
    try {
      if (modal.mode === "create") await api.createWarehouse(payload);
      else await api.updateWarehouse(modal.warehouse.id, payload);
      setModal(null);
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
        <div style={{ fontWeight: 800 }}>Gudang</div>
        <div className="row">
          <input className="input" placeholder="Cari kode/nama…" value={q} onChange={(e) => setQ(e.target.value)} />
          {writable && (
            <button className="btn primary" onClick={() => setModal({ mode: "create" })}>
              + Tambah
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
                <th>Kode</th>
                <th>Nama</th>
                <th>Aktif</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((w) => (
                <tr key={w.id}>
                  <td className="mono">{w.code}</td>
                  <td>{w.name}</td>
                  <td>{w.active ? "Yes" : "No"}</td>
                  <td style={{ textAlign: "right" }}>
                    {writable && (
                      <button className="btn" onClick={() => setModal({ mode: "edit", warehouse: w })}>
                        Ubah
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <Modal
          title={modal.mode === "create" ? "Tambah Gudang" : `Ubah Gudang: ${modal.warehouse.code}`}
          onClose={() => setModal(null)}
        >
          {modalError && (
            <div className="errorBox" style={{ marginBottom: 12 }}>
              {modalError}
            </div>
          )}
          <WarehouseForm initial={modal.warehouse} onSave={save} saving={saving} />
        </Modal>
      )}
    </div>
  );
}
