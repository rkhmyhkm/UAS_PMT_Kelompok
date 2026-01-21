import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import Modal from "../components/Modal.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";
import { canWriteMaster } from "../rbac.js";
import { useAuth } from "../auth.jsx";

function ItemForm({ initial, onSave, saving }) {
  const [code, setCode] = useState(initial?.code || "");
  const [name, setName] = useState(initial?.name || "");
  const [category, setCategory] = useState(initial?.category || "POY");
  const [spec, setSpec] = useState(initial?.spec || "");
  const [uom, setUom] = useState(initial?.uom || "KG");
  const [active, setActive] = useState(initial?.active ? true : false);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ code, name, category, spec: spec || null, uom, active });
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
      <div className="row" style={{ marginTop: 10 }}>
        <label>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Kategori</div>
          <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="POY">POY</option>
            <option value="DTY">DTY</option>
            <option value="SUPPORTING">Supporting</option>
          </select>
        </label>
        <label style={{ flex: 2 }}>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Spesifikasi</div>
          <input className="input" value={spec} onChange={(e) => setSpec(e.target.value)} />
        </label>
        <label>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Satuan</div>
          <input className="input" value={uom} onChange={(e) => setUom(e.target.value)} />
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

export default function ItemsPage() {
  const { user } = useAuth();
  const writable = canWriteMaster(user?.role);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");

  const [modal, setModal] = useState(null); // {mode:'create'|'edit', item}
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState(null);

  function refresh() {
    setLoading(true);
    setError(null);
    api
      .items()
      .then((r) => setItems(r.items))
      .catch(setError)
      .finally(() => setLoading(false));
  }

  useEffect(() => refresh(), []);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return items;
    return items.filter((it) => (it.code || "").toLowerCase().includes(qq) || (it.name || "").toLowerCase().includes(qq));
  }, [items, q]);

  async function save(payload) {
    setSaving(true);
    setModalError(null);
    try {
      if (modal.mode === "create") await api.createItem(payload);
      else await api.updateItem(modal.item.id, payload);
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
        <div style={{ fontWeight: 800 }}>Item</div>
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
                <th>Kategori</th>
                <th>Spec</th>
                <th>UOM</th>
                <th>Aktif</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => (
                <tr key={it.id}>
                  <td className="mono">{it.code}</td>
                  <td>{it.name}</td>
                  <td>{it.category}</td>
                  <td>{it.spec || "-"}</td>
                  <td>{it.uom}</td>
                  <td>{it.active ? "Yes" : "No"}</td>
                  <td style={{ textAlign: "right" }}>
                    {writable && (
                      <button className="btn" onClick={() => setModal({ mode: "edit", item: it })}>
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
        <Modal title={modal.mode === "create" ? "Tambah Item" : `Ubah Item: ${modal.item.code}`} onClose={() => setModal(null)}>
          {modalError && (
            <div className="errorBox" style={{ marginBottom: 12 }}>
              {modalError}
            </div>
          )}
          <ItemForm initial={modal.item} onSave={save} saving={saving} />
        </Modal>
      )}
    </div>
  );
}
