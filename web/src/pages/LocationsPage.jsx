import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth.jsx";
import Modal from "../components/Modal.jsx";
import { EmptyState } from "../components/States.jsx";
import { canWriteMaster } from "../rbac.js";
import { demo, loadManualLocations, saveManualLocations } from "../demoData.js";

function LocationForm({ warehouses, initial, onSave, saving }) {
  const [warehouseId, setWarehouseId] = useState(String(initial?.warehouse_id || warehouses[0]?.id || ""));
  const [code, setCode] = useState(initial?.code || "");
  const [name, setName] = useState(initial?.name || "");
  const [active, setActive] = useState(initial?.active ? true : false);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ warehouse_id: Number(warehouseId), code: code.trim(), name: name.trim(), active });
      }}
      className="row"
      style={{ flexDirection: "column", alignItems: "stretch" }}
    >
      <div className="row">
        <label style={{ flex: 1 }}>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Gudang</div>
          <select className="select" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </label>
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
        <button className="btn primary" type="submit" disabled={saving || !code.trim() || !name.trim()}>
          {saving ? "Menyimpan…" : "Simpan"}
        </button>
      </div>
    </form>
  );
}

export default function LocationsPage() {
  const { user } = useAuth();
  const writable = canWriteMaster(user?.role);

  const [warehouses] = useState(demo.warehouses);
  const [warehouseId, setWarehouseId] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [modal, setModal] = useState(null); // {mode, location}
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState(null);

  function refresh() {
    setRows(loadManualLocations(warehouseId || "ALL"));
  }

  useEffect(() => refresh(), []);
  useEffect(() => refresh(), [warehouseId]);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const list = rows.filter((r) => !warehouseId || String(r.warehouse_id) === String(warehouseId));
    if (!qq) return list;
    return list.filter((r) => (r.code || "").toLowerCase().includes(qq) || (r.name || "").toLowerCase().includes(qq));
  }, [rows, q, warehouseId]);

  async function save(payload) {
    setSaving(true);
    setModalError(null);
    try {
      const list = loadManualLocations(warehouseId || "ALL");
      if (modal.mode === "create") {
        if (list.some((x) => String(x.warehouse_id) === String(payload.warehouse_id) && String(x.code).toLowerCase() === payload.code.toLowerCase())) {
          throw new Error("Kode lokasi sudah ada untuk gudang ini.");
        }
        list.push(payload);
      } else {
        const idx = list.findIndex(
          (x) => String(x.warehouse_id) === String(modal.location.warehouse_id) && String(x.code).toLowerCase() === String(modal.location.code).toLowerCase()
        );
        if (idx === -1) throw new Error("Data tidak ditemukan.");
        list[idx] = payload;
      }
      saveManualLocations(warehouseId || "ALL", list);
      setModal(null);
      refresh();
    } catch (e) {
      setModalError(e.message);
    } finally {
      setSaving(false);
    }
  }

  if (!writable) return <div className="center">Tidak punya akses.</div>;

  return (
    <div className="panel">
      <div className="panelHeader">
        <div style={{ fontWeight: 800 }}>Lokasi (input manual)</div>
        <div className="row">
          <select className="select" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">Semua Gudang</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code}
              </option>
            ))}
          </select>
          <input className="input" placeholder="Cari kode/nama…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" onClick={refresh}>
            Muat Ulang
          </button>
          <button className="btn primary" onClick={() => setModal({ mode: "create" })}>
            + Tambah
          </button>
        </div>
      </div>

      <div className="panelBody">
        <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 10 }}>
          Halaman ini tidak menggunakan server (disimpan lokal di browser). Di transaksi, lokasi bisa diketik manual.
        </div>

        {filtered.length === 0 ? (
          <EmptyState />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Gudang</th>
                <th>Kode</th>
                <th>Nama</th>
                <th>Aktif</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, idx) => (
                <tr key={`${r.warehouse_id}|${r.code}|${idx}`}>
                  <td className="mono">{warehouses.find((w) => String(w.id) === String(r.warehouse_id))?.code || "-"}</td>
                  <td className="mono">{r.code}</td>
                  <td>{r.name}</td>
                  <td>{r.active ? "Ya" : "Tidak"}</td>
                  <td style={{ textAlign: "right" }}>
                    <button className="btn" onClick={() => setModal({ mode: "edit", location: r })}>
                      Ubah
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <Modal title={modal.mode === "create" ? "Tambah Lokasi" : `Ubah Lokasi: ${modal.location.code}`} onClose={() => setModal(null)}>
          {modalError && (
            <div className="errorBox" style={{ marginBottom: 12 }}>
              {modalError}
            </div>
          )}
          <LocationForm warehouses={warehouses} initial={modal.location} onSave={save} saving={saving} />
        </Modal>
      )}
    </div>
  );
}

