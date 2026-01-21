import React, { useState } from "react";
import Modal from "./Modal.jsx";

export default function ReasonModal({ title, label = "Alasan", confirmText = "Submit", onConfirm, onClose, busy }) {
  const [reason, setReason] = useState("");

  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(reason);
        }}
        className="row"
        style={{ flexDirection: "column", alignItems: "stretch" }}
      >
        <label>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>{label}</div>
          <textarea className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Wajib diisi" />
        </label>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary" type="submit" disabled={busy || !reason.trim()}>
            {busy ? "Loading…" : confirmText}
          </button>
          <button className="btn" type="button" onClick={onClose} disabled={busy}>
            Batal
          </button>
        </div>
      </form>
    </Modal>
  );
}

