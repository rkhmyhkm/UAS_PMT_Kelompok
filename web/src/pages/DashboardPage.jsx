import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { LoadingState } from "../components/States.jsx";
import { demo } from "../demoData.js";

export default function DashboardPage() {
  const nav = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({ lowStockCount: 0, pendingApprovalsCount: 0 });
  const [warning, setWarning] = useState(null);

  useEffect(() => {
    setLoading(true);
    setWarning(null);
    api
      .notificationsSummary()
      .then((r) => setSummary(r))
      .catch(() => {
        setSummary({
          lowStockCount: demo.stock.filter((x) => x.low_stock).length,
          pendingApprovalsCount: 0
        });
        setWarning("Mode demo: ringkasan dashboard ditampilkan karena server bermasalah.");
      })
      .finally(() => setLoading(false));
  }, []);

  const roleLabel = useMemo(() => user?.role || "-", [user]);

  if (loading) return <LoadingState />;

  return (
    <div>
      {warning && (
        <div className="panel" style={{ background: "rgba(238,243,249,.9)", marginBottom: 12 }}>
          <div className="panelBody" style={{ color: "var(--muted)", fontSize: 13 }}>{warning}</div>
        </div>
      )}
      <div className="cardGrid">
        <div className="card">
          <div className="kpi">{summary.lowStockCount}</div>
          <div className="label">Stok menipis</div>
          <div style={{ marginTop: 10 }}>
            <button className="btn" onClick={() => nav("/inventory/low-stock")}>
              Lihat
            </button>
          </div>
        </div>
        <div className="card">
          <div className="kpi">{summary.pendingApprovalsCount}</div>
          <div className="label">Menunggu persetujuan</div>
        </div>
        <div className="card">
          <div className="kpi" style={{ fontSize: 16, fontWeight: 800 }}>
            {roleLabel}
          </div>
          <div className="label">Role</div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panelHeader">
          <div style={{ fontWeight: 800 }}>Catatan</div>
        </div>
        <div className="panelBody" style={{ color: "var(--muted)", fontSize: 13, lineHeight: 1.55 }}>
          Sistem memakai status transaksi: <span className="mono">Draft → Submitted → Approved → Posted → Voided</span>. Edit hanya boleh saat
          Draft; koreksi setelah Posted dilakukan via Void/Reversal dengan alasan.
        </div>
      </div>
    </div>
  );
}
