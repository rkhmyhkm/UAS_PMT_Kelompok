import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";

export default function LoginPage() {
  const { login, error } = useAuth();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState(null);
  const nav = useNavigate();
  const loc = useLocation();

  const from = loc.state?.from || "/";

  async function onSubmit(e) {
    e.preventDefault();
    setLocalError(null);
    setLoading(true);
    try {
      await login(username, password);
      nav(from, { replace: true });
    } catch (e2) {
      setLocalError(e2);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 18 }}>
      <div
        className="panel"
        style={{
          width: "min(980px, 100%)",
          overflow: "hidden",
          background:
            "linear-gradient(180deg, rgba(255,255,255,.96), rgba(255,255,255,.88))"
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1.05fr .95fr" }}>
          <div
            style={{
              padding: 18,
              borderRight: "1px solid var(--border)",
              background:
                "radial-gradient(800px 400px at 20% 0%, rgba(11,92,171,.16), transparent 60%), radial-gradient(700px 400px at 100% 20%, rgba(15,138,95,.10), transparent 55%)"
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
              <div style={{ fontWeight: 900, letterSpacing: 0.2 }}>WMS – POY &amp; DTY</div>
              <div className="mono" style={{ color: "var(--muted)", fontSize: 12 }}>
                Industrial • Ringkas
              </div>
            </div>
            <div style={{ color: "var(--muted)", marginTop: 10, lineHeight: 1.6, fontSize: 13 }}>
              Kontrol gudang dan produksi dengan alur status transaksi yang rapi dan mudah diaudit:
              <div className="mono" style={{ marginTop: 8 }}>
                Draft → Submitted → Approved → Posted → Voided
              </div>
            </div>

            <div className="panel" style={{ marginTop: 14, background: "rgba(255,255,255,.86)" }}>
              <div className="panelBody">
                <div style={{ fontWeight: 700, marginBottom: 8 }}>Fitur inti</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 13, color: "var(--muted)" }}>
                  <div className="badge draft" style={{ justifyContent: "center" }}>GRN</div>
                  <div className="badge draft" style={{ justifyContent: "center" }}>Issue POY</div>
                  <div className="badge draft" style={{ justifyContent: "center" }}>Output DTY</div>
                  <div className="badge draft" style={{ justifyContent: "center" }}>Stok & Stok Menipis</div>
                  <div className="badge draft" style={{ justifyContent: "center" }}>Approval & Post</div>
                  <div className="badge draft" style={{ justifyContent: "center" }}>Laporan & Yield</div>
                </div>
              </div>
            </div>
          </div>

          <div style={{ padding: 18 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>Masuk</div>
              <div style={{ color: "var(--muted)", fontSize: 12 }}>Gunakan akun yang diberikan admin</div>
            </div>
            {(localError || error) && (
              <div className="errorBox" style={{ marginBottom: 12 }}>
                {String((localError || error)?.message || "Login gagal")}
              </div>
            )}
            <form onSubmit={onSubmit} className="row" style={{ flexDirection: "column", alignItems: "stretch" }}>
              <label>
                <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Nama pengguna</div>
                <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} />
              </label>
              <label>
                <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6, marginTop: 10 }}>Kata sandi</div>
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              <div className="row" style={{ marginTop: 14 }}>
                <button className="btn primary" type="submit" disabled={loading}>
                  {loading ? "Memuat…" : "Masuk"}
                </button>
                <div className="spacer" />
                <div style={{ color: "var(--muted)", fontSize: 12 }}>Lupa password? Hubungi Admin</div>
              </div>
            </form>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 980px){
          .panel > div { grid-template-columns: 1fr !important; }
          .panel > div > div:first-child { border-right: none !important; border-bottom: 1px solid var(--border); }
        }
      `}</style>
    </div>
  );
}
