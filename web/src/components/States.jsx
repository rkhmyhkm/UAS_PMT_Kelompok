import React from "react";

export function LoadingState() {
  return <div className="center">Memuat…</div>;
}

export function EmptyState({ title = "Data kosong" }) {
  return <div className="center">{title}</div>;
}

export function ErrorState({ error }) {
  return (
    <div className="errorBox">
      <div style={{ fontWeight: 700, marginBottom: 6 }}>Terjadi Kesalahan</div>
      <div className="mono">{String(error?.message || error || "Unknown error")}</div>
    </div>
  );
}
