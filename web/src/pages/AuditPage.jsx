import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import Modal from "../components/Modal.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";
import { demo } from "../demoData.js";

export default function AuditPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [warning, setWarning] = useState(null);

  function refresh() {
    setLoading(true);
    setError(null);
    setWarning(null);
    api
      .audit()
      .then((r) => {
        setRows(r.audit);
        if (r.warning) setWarning(r.warning);
      })
      .catch(() => {
        setRows(demo.audit);
        setWarning("Mode demo: audit log lokal ditampilkan karena server bermasalah.");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => refresh(), []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState error={error} />;

  const pretty = useMemo(() => {
    if (!selected) return null;
    try {
      return selected.detail_json ? JSON.stringify(JSON.parse(selected.detail_json), null, 2) : null;
    } catch {
      return selected.detail_json || null;
    }
  }, [selected]);

  return (
    <div className="panel">
      <div className="panelHeader">
        <div style={{ fontWeight: 800 }}>Audit Log (200 terakhir)</div>
        <button className="btn" onClick={refresh}>
          Muat Ulang
        </button>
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
                <th>At</th>
                <th>User</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Doc</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="mono">{r.at}</td>
                  <td className="mono">{r.username}</td>
                  <td>{r.action}</td>
                  <td className="mono">
                    {r.entity_type}#{r.entity_id}
                  </td>
                  <td className="mono">{r.entity_no || "-"}</td>
                  <td style={{ textAlign: "right" }}>
                    <button className="btn" onClick={() => setSelected(r)}>
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <Modal title={`Audit Detail #${selected.id}`} onClose={() => setSelected(null)}>
          <div className="row" style={{ marginBottom: 10 }}>
            <div className="badge draft">{selected.action}</div>
            <div className="mono">{selected.entity_type}#{selected.entity_id}</div>
            <div className="spacer" />
            <div className="mono" style={{ color: "var(--muted)" }}>
              {selected.at}
            </div>
          </div>
          <div style={{ color: "var(--muted)", fontSize: 13, marginBottom: 10 }}>
            User: <span className="mono">{selected.username}</span> • Doc: <span className="mono">{selected.entity_no || "-"}</span>
          </div>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Detail (JSON)</div>
          <pre
            className="panel"
            style={{
              margin: 0,
              padding: 12,
              background: "rgba(238,243,249,.9)",
              overflow: "auto",
              maxHeight: 420,
              borderRadius: "var(--radius)"
            }}
          >
            <code className="mono">{pretty || "(kosong)"}</code>
          </pre>
        </Modal>
      )}
    </div>
  );
}
