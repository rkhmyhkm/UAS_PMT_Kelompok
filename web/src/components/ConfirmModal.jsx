import React from "react";
import Modal from "./Modal.jsx";

export default function ConfirmModal({ title, message, confirmText = "OK", danger, busy, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <div style={{ color: "var(--muted)", lineHeight: 1.6, marginBottom: 12 }}>{message}</div>
      <div className="row">
        <button className={`btn ${danger ? "danger" : "primary"}`} onClick={onConfirm} disabled={busy}>
          {busy ? "Loading…" : confirmText}
        </button>
        <button className="btn" onClick={onClose} disabled={busy}>
          Batal
        </button>
      </div>
    </Modal>
  );
}

