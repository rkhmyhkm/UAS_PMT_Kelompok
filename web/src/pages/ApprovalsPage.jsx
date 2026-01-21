import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import StatusBadge from "../components/StatusBadge.jsx";
import { LoadingState } from "../components/States.jsx";
import ReasonModal from "../components/ReasonModal.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";

function ApprovalTable({ title, type, rows, onAction }) {
  return (
    <div className="panel" style={{ marginBottom: 12 }}>
      <div className="panelHeader">
        <div style={{ fontWeight: 800 }}>{title}</div>
        <div style={{ color: "var(--muted)", fontSize: 12 }}>{rows.length} dokumen</div>
      </div>
      <div className="panelBody">
        {rows.length === 0 ? (
          <div className="center">Tidak ada pending</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Doc</th>
                <th>Tanggal</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="mono">{r.doc_no}</td>
                  <td>{r.doc_date}</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <div className="row" style={{ justifyContent: "flex-end" }}>
                      <button className="btn primary" onClick={() => onAction(type, r.id, "approve")}>
                        Setujui
                      </button>
                      <button
                        className="btn danger"
                        onClick={() => onAction(type, r.id, "reject")}
                      >
                        Tolak
                      </button>
                    </div>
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

export default function ApprovalsPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ grn: [], issue: [], output: [] });
  const [ready, setReady] = useState({ grn: [], issue: [], output: [] });
  const [busy, setBusy] = useState(false);
  const [reasonModal, setReasonModal] = useState(null); // {type,id}
  const [confirmPost, setConfirmPost] = useState(null); // {type,id}
  const [warning, setWarning] = useState(null);
  const [noAccess, setNoAccess] = useState(false);
  const [actionError, setActionError] = useState(null);

  function refresh() {
    setLoading(true);
    setWarning(null);
    setNoAccess(false);
    Promise.all([api.pendingApprovals(), api.readyToPost()])
      .then(([p, r]) => {
        setData(p);
        setReady(r);
      })
      .catch((e) => {
        if (String(e?.message || "").toLowerCase().includes("forbidden")) {
          setNoAccess(true);
          return;
        }
        setWarning("Mode demo: data persetujuan kosong ditampilkan karena server bermasalah.");
        setData({ grn: [], issue: [], output: [] });
        setReady({ grn: [], issue: [], output: [] });
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => refresh(), []);

  async function onAction(type, id, action, payload) {
    setBusy(true);
    setActionError(null);
    try {
      await api.txAction(type, id, action, payload);
      await refresh();
    } catch (e) {
      setActionError(e);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState />;
  if (noAccess) return <div className="center">Tidak punya akses untuk halaman ini.</div>;

  return (
    <div>
      {warning && (
        <div className="panel" style={{ background: "rgba(238,243,249,.9)", marginBottom: 12 }}>
          <div className="panelBody" style={{ color: "var(--muted)", fontSize: 13 }}>{warning}</div>
        </div>
      )}
      {actionError && (
        <div className="errorBox" style={{ marginBottom: 12 }}>
          {String(actionError?.message || "Terjadi kesalahan")}
        </div>
      )}
      <ApprovalTable
        title="GRN"
        type="grn"
        rows={data.grn || []}
        onAction={(type, id, action) => {
          if (busy) return;
          if (action === "reject") return setReasonModal({ type, id });
          return onAction(type, id, action);
        }}
      />
      <ApprovalTable
        title="Issue"
        type="issue"
        rows={data.issue || []}
        onAction={(type, id, action) => {
          if (busy) return;
          if (action === "reject") return setReasonModal({ type, id });
          return onAction(type, id, action);
        }}
      />
      <ApprovalTable
        title="Output Produksi"
        type="output"
        rows={data.output || []}
        onAction={(type, id, action) => {
          if (busy) return;
          if (action === "reject") return setReasonModal({ type, id });
          return onAction(type, id, action);
        }}
      />

      <div className="panel" style={{ marginTop: 14 }}>
        <div className="panelHeader">
          <div style={{ fontWeight: 800 }}>Siap Diposting</div>
          <div style={{ color: "var(--muted)", fontSize: 12 }}>Dokumen Approved yang siap memengaruhi stok</div>
        </div>
        <div className="panelBody">
          {["grn", "issue", "output"].every((k) => (ready[k] || []).length === 0) ? (
            <div className="center">Tidak ada dokumen Approved</div>
          ) : (
            <>
              {(["grn", "issue", "output"]).map((k) => (
                <div key={k} style={{ marginBottom: 12 }}>
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>{k.toUpperCase()}</div>
                  {(ready[k] || []).length === 0 ? (
                    <div className="center">Kosong</div>
                  ) : (
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Doc</th>
                          <th>Tanggal</th>
                          <th>Status</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {ready[k].map((r) => (
                          <tr key={r.id}>
                            <td className="mono">{r.doc_no}</td>
                            <td>{r.doc_date}</td>
                            <td>
                              <StatusBadge status={r.status} />
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <button className="btn primary" onClick={() => setConfirmPost({ type: k, id: r.id })} disabled={busy}>
                                Posting
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {reasonModal && (
        <ReasonModal
          title="Tolak transaksi"
          confirmText="Tolak"
          busy={busy}
          onClose={() => setReasonModal(null)}
          onConfirm={(reason) => {
            const rm = reasonModal;
            setReasonModal(null);
            return onAction(rm.type, rm.id, "reject", { reason });
          }}
        />
      )}

      {confirmPost && (
        <ConfirmModal
          title="Konfirmasi Posting"
          message="Posting akan mengubah stok dan masuk laporan resmi. Lanjutkan?"
          confirmText="Posting"
          busy={busy}
          onClose={() => setConfirmPost(null)}
          onConfirm={() => {
            const cp = confirmPost;
            setConfirmPost(null);
            return onAction(cp.type, cp.id, "post");
          }}
        />
      )}
    </div>
  );
}
