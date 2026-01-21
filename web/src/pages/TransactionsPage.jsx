import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api.js";
import Modal from "../components/Modal.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";
import ReasonModal from "../components/ReasonModal.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import { canApprove, canPost, canVoid } from "../rbac.js";
import { useAuth } from "../auth.jsx";

function typeMeta(type) {
  if (type === "grn") return { title: "Penerimaan Barang (GRN)", prefix: "GRN", extraLabel: "Sumber", extraKey: "source" };
  if (type === "issue") return { title: "Pengeluaran Barang (Issue POY)", prefix: "ISS", extraLabel: "Tujuan", extraKey: "destination" };
  if (type === "output") return { title: "Output Produksi (DTY)", prefix: "OUT", extraLabel: null, extraKey: null };
  return { title: "Transaksi", prefix: "TX" };
}

function canCreateTx(role, type) {
  if (role === "ADMIN") return true;
  if (role === "WAREHOUSE") return type === "grn" || type === "issue";
  if (role === "PRODUCTION") return type === "output";
  return false;
}

function allowedItemCategories(type) {
  if (type === "issue") return ["POY"];
  if (type === "output") return ["DTY"];
  return ["POY", "DTY", "SUPPORTING"];
}

function TxForm({ type, meta, items, warehouses, issues, initial, onSave, saving, externalError }) {
  const [docDate, setDocDate] = useState(initial?.doc?.doc_date || new Date().toISOString().slice(0, 10));
  const [warehouseId, setWarehouseId] = useState(initial?.doc?.warehouse_id || warehouses[0]?.id || "");
  const [extra, setExtra] = useState(
    meta.extraKey ? (initial?.doc?.[meta.extraKey] || "") : ""
  );
  const [lines, setLines] = useState(
    initial?.lines?.length
      ? initial.lines.map((l) => ({ item_id: l.item_id, batch: l.batch || "", qty: l.qty, lokasi: "" }))
      : [{ item_id: items[0]?.id || "", batch: "", qty: 1, lokasi: "" }]
  );
  const [issueLinks, setIssueLinks] = useState(initial?.issue_links || []);
  const [formError, setFormError] = useState(null);

  const selectableItems = useMemo(() => {
    const cats = new Set(allowedItemCategories(type));
    return items.filter((it) => cats.has(it.category));
  }, [items, type]);

  useEffect(() => {
    if (!lines.length) return;
    if (!selectableItems.length) return;
    const allowed = new Set(selectableItems.map((x) => String(x.id)));
    const first = String(selectableItems[0].id);
    const needsFix = lines.some((l) => l.item_id && !allowed.has(String(l.item_id)));
    if (needsFix) {
      setLines((prev) => prev.map((l) => (l.item_id && !allowed.has(String(l.item_id)) ? { ...l, item_id: first } : l)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, selectableItems.length]);

  const itemById = useMemo(() => new Map(items.map((it) => [String(it.id), it])), [items]);

  function setLine(i, patch) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  async function applyFifo(i) {
    const line = lines[i];
    if (!line.item_id || !warehouseId) return;
    try {
      const r = await api.fifoSuggestion(line.item_id, warehouseId, null);
      if (r.suggestion?.batch) setLine(i, { batch: r.suggestion.batch });
      else setFormError("Tidak ada saran FIFO (stok batch tidak ditemukan).");
    } catch (e) {
      setFormError(e.message);
    }
  }

  function submit(e) {
    e.preventDefault();
    setFormError(null);

    if (!warehouseId) return setFormError("Warehouse wajib dipilih.");
    const normalizedLines = lines
      .filter((l) => l.item_id && Number(l.qty) > 0)
      .map((l) => ({
        item_id: String(l.item_id),
        batch: String(l.batch || "").trim(),
        qty: Number(l.qty),
        location_id: null
      }));
    if (normalizedLines.length === 0) return setFormError("Minimal 1 line dengan qty > 0.");
    if (type === "grn") {
      for (const l of normalizedLines) {
        const it = itemById.get(String(l.item_id));
        if (it?.category === "POY" && !l.batch) return setFormError(`Batch/lot wajib untuk item POY: ${it.code}`);
      }
    }
    if (type === "issue" || type === "output") {
      const allowed = new Set(allowedItemCategories(type));
      for (const l of normalizedLines) {
        const it = itemById.get(String(l.item_id));
        if (!it) return setFormError("Item tidak ditemukan.");
        if (!allowed.has(it.category)) return setFormError(`Item tidak sesuai transaksi ${type.toUpperCase()}: ${it.code}`);
      }
    }

    const payload = {
      doc_date: docDate,
      warehouse_id: Number(warehouseId),
      lines: normalizedLines.map((l) => ({ item_id: Number(l.item_id), batch: l.batch || null, qty: l.qty, location_id: l.location_id }))
    };
    if (meta.extraKey) payload[meta.extraKey] = extra || null;
    if (type === "output") payload.issue_links = issueLinks.map(Number);
    onSave(payload);
  }

  return (
    <form onSubmit={submit} className="row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      {externalError && (
        <div className="errorBox" style={{ marginBottom: 12 }}>
          {externalError}
        </div>
      )}
      {formError && (
        <div className="errorBox" style={{ marginBottom: 12 }}>
          {formError}
        </div>
      )}
      <div className="row">
        <label>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Tanggal</div>
          <input className="input" type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} />
        </label>
        <label style={{ flex: 1 }}>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Warehouse</div>
          <select className="select" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </label>
        {meta.extraKey && (
          <label style={{ flex: 2 }}>
            <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>{meta.extraLabel}</div>
            <input className="input" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="(opsional)" />
          </label>
        )}
      </div>

      {type === "output" && (
        <div style={{ marginTop: 12 }}>
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 6 }}>Link Issue untuk Yield (opsional)</div>
          <div className="panel" style={{ background: "rgba(238,243,249,.9)" }}>
            <div className="panelBody" style={{ maxHeight: 180, overflow: "auto" }}>
              {issues.length === 0 ? (
                <div className="center">Belum ada Issue</div>
              ) : (
                issues.map((iss) => (
                  <label key={iss.id} className="row" style={{ gap: 10, marginBottom: 6 }}>
                    <input
                      type="checkbox"
                      checked={issueLinks.includes(iss.id)}
                      onChange={(e) => {
                        setIssueLinks((prev) =>
                          e.target.checked ? Array.from(new Set([...prev, iss.id])) : prev.filter((x) => x !== iss.id)
                        );
                      }}
                    />
                    <span className="mono">{iss.doc_no}</span>
                    <span style={{ color: "var(--muted)" }}>{iss.doc_date}</span>
                    <span className="spacer" />
                    <span>{iss.status}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Lines</div>
        {type === "issue" && (
          <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 8 }}>
            Catatan: jika batch kosong, sistem akan auto-FIFO saat <span className="mono">Posting</span> (oleh Supervisor/Admin).
          </div>
        )}
        <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 8 }}>
          Lokasi bersifat catatan manual (tidak memengaruhi stok).
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Lokasi (manual)</th>
              <th>Batch/Lot</th>
              <th>Qty</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td>
                  <select className="select" value={l.item_id} onChange={(e) => setLine(i, { item_id: e.target.value })}>
                    {selectableItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.code} — {it.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    className="input"
                    value={l.lokasi || ""}
                    onChange={(e) => setLine(i, { lokasi: e.target.value })}
                    placeholder="contoh: A1 / Rack-01"
                  />
                </td>
                <td className="row" style={{ gap: 8 }}>
                  <input className="input" value={l.batch} onChange={(e) => setLine(i, { batch: e.target.value })} placeholder="(opsional)" />
                  {type === "issue" && (
                    <button type="button" className="btn" onClick={() => applyFifo(i)}>
                      Saran FIFO
                    </button>
                  )}
                </td>
                <td>
                  <input
                    className="input"
                    type="number"
                    step="0.01"
                    value={l.qty}
                    onChange={(e) => setLine(i, { qty: e.target.value })}
                    style={{ width: 120 }}
                  />
                </td>
                <td style={{ textAlign: "right" }}>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => setLines((prev) => prev.filter((_, idx) => idx !== i))}
                    disabled={lines.length === 1}
                  >
                    Hapus
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="row" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn"
            onClick={() =>
              setLines((prev) => [
                ...prev,
                { item_id: selectableItems[0]?.id || "", batch: "", qty: 1, lokasi: "" }
              ])
            }
          >
            + Tambah baris
          </button>
          <div className="spacer" />
          <button className="btn primary" type="submit" disabled={saving}>
            {saving ? "Menyimpan…" : "Simpan Draft"}
          </button>
        </div>
      </div>
    </form>
  );
}

export default function TransactionsPage() {
  const { type } = useParams();
  const meta = typeMeta(type);
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rows, setRows] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [selected, setSelected] = useState(null);

  const [items, setItems] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [issues, setIssues] = useState([]);

  const [q, setQ] = useState("");
  const [modal, setModal] = useState(null); // {mode, initial}
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [reasonModal, setReasonModal] = useState(null); // {action}
  const [confirmModal, setConfirmModal] = useState(null); // {action}
  const [modalError, setModalError] = useState(null);

  const canDoApprove = canApprove(user?.role);
  const canDoPost = canPost(user?.role);
  const canDoVoid = canVoid(user?.role);
  const canDoCreate = canCreateTx(user?.role, type);

  function refreshList() {
    return api.txList(type).then((r) => setRows(r.rows));
  }

  function refreshSelected(id) {
    return api.txGet(type, id).then((r) => setSelected(r));
  }

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([api.items(), api.warehouses(), api.txList(type), api.txList("issue")])
      .then(([it, wh, tx, iss]) => {
        setItems(it.items);
        setWarehouses(wh.warehouses);
        setRows(tx.rows);
        setIssues(iss.rows || []);
      })
      .catch(setError)
      .finally(() => setLoading(false));
  }, [type]);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return rows;
    return rows.filter((d) => (d.doc_no || "").toLowerCase().includes(qq) || (d.status || "").toLowerCase().includes(qq));
  }, [rows, q]);

  const itemById = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const issueById = useMemo(() => new Map(issues.map((it) => [it.id, it])), [issues]);

  async function openDetail(id) {
    setSelectedId(id);
    setSelected(null);
    try {
      const r = await api.txGet(type, id);
      setSelected(r);
    } catch (e) {
      setError(e);
    }
  }

  async function saveDraft(payload) {
    setSaving(true);
    setModalError(null);
    try {
      if (modal.mode === "create") {
        const r = await api.txCreate(type, payload);
        setModal(null);
        await refreshList();
        await openDetail(r.id);
      } else {
        await api.txUpdate(type, modal.initial.doc.id, payload);
        setModal(null);
        await refreshList();
        await openDetail(modal.initial.doc.id);
      }
    } catch (e) {
      setModalError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function action(actionName, payload) {
    if (!selected?.doc) return;
    setActing(true);
    setActionError(null);
    try {
      await api.txAction(type, selected.doc.id, actionName, payload);
      await refreshList();
      await refreshSelected(selected.doc.id);
    } catch (e) {
      setActionError(e);
    } finally {
      setActing(false);
    }
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState error={error} />;

  return (
    <div className="row" style={{ alignItems: "stretch" }}>
      <div className="panel" style={{ flex: 1, minWidth: 420 }}>
        <div className="panelHeader">
          <div style={{ fontWeight: 800 }}>{meta.title}</div>
          <div className="row">
            <input className="input" placeholder="Cari doc/status…" value={q} onChange={(e) => setQ(e.target.value)} />
            {canDoCreate && (
              <button className="btn primary" onClick={() => setModal({ mode: "create", initial: null })}>
                + Tambah
              </button>
            )}
          </div>
        </div>
        <div className="panelBody">
          {filtered.length === 0 ? (
            <EmptyState />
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
                {filtered.map((d) => (
                  <tr key={d.id} style={{ background: selectedId === d.id ? "rgba(106,168,255,.08)" : "transparent" }}>
                    <td className="mono">{d.doc_no}</td>
                    <td>{d.doc_date}</td>
                    <td>
                      <StatusBadge status={d.status} />
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button className="btn" onClick={() => openDetail(d.id)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="panel" style={{ flex: 1.2 }}>
        <div className="panelHeader">
          <div style={{ fontWeight: 800 }}>Detail</div>
          <div className="row">
            {canDoCreate && selected?.doc?.status === "Draft" && (
              <button className="btn" onClick={() => setModal({ mode: "edit", initial: selected })}>
                Ubah Draft
              </button>
            )}
          </div>
        </div>
        <div className="panelBody">
          {!selected?.doc ? (
            <EmptyState title="Pilih dokumen untuk lihat detail" />
          ) : (
            <div>
              {actionError && (
                <div style={{ marginBottom: 12 }}>
                  <ErrorState error={actionError} />
                </div>
              )}
              <div className="row" style={{ marginBottom: 10 }}>
                <div className="mono" style={{ fontWeight: 800 }}>
                  {selected.doc.doc_no}
                </div>
                <StatusBadge status={selected.doc.status} />
                <div className="spacer" />
                <div style={{ color: "var(--muted)", fontSize: 13 }}>{selected.doc.doc_date}</div>
              </div>

              {meta.extraKey && (
                <div style={{ color: "var(--muted)", fontSize: 13, marginBottom: 10 }}>
                  {meta.extraLabel}: <span className="mono">{selected.doc[meta.extraKey] || "-"}</span>
                </div>
              )}

              <div className="row" style={{ gap: 8, marginBottom: 12 }}>
                {canDoCreate && selected.doc.status === "Draft" && (
                  <button className="btn primary" onClick={() => action("submit")}>
                    Ajukan
                  </button>
                )}
                {selected.doc.status === "Submitted" && canDoApprove && (
                  <>
                    <button className="btn primary" onClick={() => action("approve")} disabled={acting}>
                      Setujui
                    </button>
                    <button className="btn danger" onClick={() => setReasonModal({ action: "reject" })} disabled={acting}>
                      Tolak
                    </button>
                  </>
                )}
                {selected.doc.status === "Approved" && canDoPost && (
                  <button className="btn primary" onClick={() => setConfirmModal({ action: "post" })} disabled={acting}>
                    Posting
                  </button>
                )}
                {selected.doc.status === "Posted" && canDoVoid && (
                  <button className="btn danger" onClick={() => setReasonModal({ action: "void" })} disabled={acting}>
                    Void/Reversal
                  </button>
                )}
              </div>

              <div style={{ fontWeight: 700, marginBottom: 8 }}>Lines</div>
              {selected.lines?.length ? (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Lokasi</th>
                      <th>Batch</th>
                      <th>Qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.lines.map((l) => (
                      <tr key={l.id}>
                        <td>
                          <div className="mono">{itemById.get(l.item_id)?.code || `#${l.item_id}`}</div>
                          <div style={{ color: "var(--muted)", fontSize: 12 }}>{itemById.get(l.item_id)?.name || ""}</div>
                        </td>
                        <td className="mono">{l.location_id ? `#${l.location_id}` : "-"}</td>
                        <td className="mono">{l.batch || "-"}</td>
                        <td className="mono">{l.qty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <EmptyState />
              )}

              {type === "issue" && selected.doc.status === "Posted" && selected.lines?.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>Ringkasan per Batch (hasil posting)</div>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Batch</th>
                        <th>Total Qty</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from(
                        selected.lines.reduce((acc, l) => {
                          const key = `${l.item_id}|${l.batch || ""}`;
                          const prev = acc.get(key) || { item_id: l.item_id, batch: l.batch || "", qty: 0 };
                          acc.set(key, { ...prev, qty: Number(prev.qty) + Number(l.qty) });
                          return acc;
                        }, new Map())
                      ).map(([, r]) => (
                        <tr key={`${r.item_id}|${r.batch}`}>
                          <td className="mono">{itemById.get(r.item_id)?.code || `#${r.item_id}`}</td>
                          <td className="mono">{r.batch || "-"}</td>
                          <td className="mono">{Number(r.qty).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div style={{ color: "var(--muted)", fontSize: 12, marginTop: 6 }}>
                    Catatan: jika batch kosong saat input, sistem auto-split FIFO ketika Posting.
                  </div>
                </div>
              )}

              {type === "output" && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>Issue Links (yield)</div>
                  {selected.issue_links?.length ? (
                    <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                      {selected.issue_links.map((id) => (
                        <span key={id} className="badge draft">
                          {issueById.get(id)?.doc_no || `Issue #${id}`}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="center">Tidak ada link</div>
                  )}
                </div>
              )}

              {(selected.doc.reject_reason || selected.doc.void_reason) && (
                <div style={{ marginTop: 12, color: "var(--muted)", fontSize: 13 }}>
                  {selected.doc.reject_reason && (
                    <div>
                      Alasan penolakan: <span className="mono">{selected.doc.reject_reason}</span>
                    </div>
                  )}
                  {selected.doc.void_reason && (
                    <div>
                      Void reason: <span className="mono">{selected.doc.void_reason}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {modal && (
        <Modal title={modal.mode === "create" ? `Tambah ${meta.prefix}` : `Ubah Draft ${modal.initial.doc.doc_no}`} onClose={() => setModal(null)}>
          <TxForm
            type={type}
            meta={meta}
            items={items}
            warehouses={warehouses}
            issues={issues.filter((x) => x.status === "Posted")}
            initial={modal.initial}
            onSave={saveDraft}
            saving={saving}
            externalError={modalError}
          />
        </Modal>
      )}

      {reasonModal?.action === "reject" && (
        <ReasonModal
          title="Tolak transaksi"
          confirmText="Tolak"
          busy={acting}
          onClose={() => setReasonModal(null)}
          onConfirm={(reason) => {
            setReasonModal(null);
            return action("reject", { reason });
          }}
        />
      )}
      {reasonModal?.action === "void" && (
        <ReasonModal
          title="Void/Reversal transaksi"
          confirmText="Void/Reversal"
          busy={acting}
          onClose={() => setReasonModal(null)}
          onConfirm={(reason) => {
            setReasonModal(null);
            return action("void", { reason });
          }}
        />
      )}

      {confirmModal?.action === "post" && (
        <ConfirmModal
          title="Konfirmasi Posting"
          message="Posting akan mengubah stok dan masuk laporan resmi. Lanjutkan?"
          confirmText="Posting"
          busy={acting}
          onClose={() => setConfirmModal(null)}
          onConfirm={() => {
            setConfirmModal(null);
            return action("post");
          }}
        />
      )}
    </div>
  );
}
