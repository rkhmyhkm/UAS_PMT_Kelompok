import React from "react";

export default function StatusBadge({ status }) {
  const s = String(status || "");
  const cls =
    s === "Draft"
      ? "draft"
      : s === "Submitted"
        ? "submitted"
        : s === "Approved"
          ? "approved"
          : s === "Posted"
            ? "posted"
            : s === "Voided"
              ? "voided"
              : "draft";
  return <span className={`badge ${cls}`}>{s}</span>;
}

