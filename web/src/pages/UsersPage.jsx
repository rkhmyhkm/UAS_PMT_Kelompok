import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import Modal from "../components/Modal.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";
import { ROLE, canUserAdmin } from "../rbac.js";

function UserForm({ initial, onSave, saving }) {
  const [username, setUsername] = useState(initial?.username || "");
  const [fullName, setFullName] = useState(initial?.full_name || "");
  const [role, setRole] = useState(initial?.role || ROLE.WAREHOUSE);
  const [active, setActive] = useState(initial?.active ? true : false);
  const [password, setPassword] = useState("");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const payload = { full_name: fullName, role, active };
        if (!initial) payload.username = username;
        if (!initial) payload.password = password;
        if (initial && password) payload.password = password;
        onSave(payload);
      }}
      className="row"
      style={{ flexDirection: "column", alignItems: "stretch" }}
    >
      {!initial && (
        <label>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Nama pengguna</div>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
      )}
      <label style={{ marginTop: 10 }}>
        <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Nama</div>
        <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </label>
      <div className="row" style={{ marginTop: 10 }}>
        <label>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Role</div>
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
            {Object.values(ROLE).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label style={{ marginTop: 24 }}>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Aktif
        </label>
      </div>
      <label style={{ marginTop: 10 }}>
        <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>{initial ? "Reset kata sandi (opsional)" : "Kata sandi"}</div>
        <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? "Menyimpan…" : "Simpan"}
        </button>
      </div>
    </form>
  );
}

export default function UsersPage() {
  const { user } = useAuth();
  const allowed = canUserAdmin(user?.role);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rows, setRows] = useState([]);
  const [modal, setModal] = useState(null); // {mode, u}
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState(null);

  function refresh() {
    setLoading(true);
    setError(null);
    api
      .users()
      .then((r) => setRows(r.users))
      .catch(setError)
      .finally(() => setLoading(false));
  }

  useEffect(() => refresh(), []);

  async function save(payload) {
    setSaving(true);
    setModalError(null);
    try {
      if (modal.mode === "create") await api.createUser(payload);
      else await api.updateUser(modal.u.id, payload);
      setModal(null);
      refresh();
    } catch (e) {
      setModalError(e.message);
    } finally {
      setSaving(false);
    }
  }

  if (!allowed) return <div className="center">Tidak punya akses.</div>;
  if (loading) return <LoadingState />;
  if (error) return <ErrorState error={error} />;

  return (
    <div className="panel">
      <div className="panelHeader">
        <div style={{ fontWeight: 800 }}>Pengguna</div>
        <button className="btn primary" onClick={() => setModal({ mode: "create" })}>
          + Tambah
        </button>
      </div>
      <div className="panelBody">
        {rows.length === 0 ? (
          <EmptyState />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Nama pengguna</th>
                <th>Nama</th>
                <th>Role</th>
                <th>Aktif</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td className="mono">{u.username}</td>
                  <td>{u.full_name}</td>
                  <td>{u.role}</td>
                  <td>{u.active ? "Yes" : "No"}</td>
                  <td style={{ textAlign: "right" }}>
                    <button className="btn" onClick={() => setModal({ mode: "edit", u })}>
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
        <Modal title={modal.mode === "create" ? "Tambah Pengguna" : `Ubah Pengguna: ${modal.u.username}`} onClose={() => setModal(null)}>
          {modalError && (
            <div className="errorBox" style={{ marginBottom: 12 }}>
              {modalError}
            </div>
          )}
          <UserForm initial={modal.mode === "edit" ? modal.u : null} onSave={save} saving={saving} />
        </Modal>
      )}
    </div>
  );
}
