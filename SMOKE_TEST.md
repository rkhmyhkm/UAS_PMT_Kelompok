# Smoke Test (Manual) – WMS POY & DTY

## Login (seed)
- Admin: `admin` / `admin123`
- Warehouse: `warehouse` / `warehouse123`
- Production: `production` / `production123`
- Supervisor: `supervisor` / `supervisor123`
- Manager: `manager` / `manager123`

## Alur inti (cek cepat)
1) Admin
- Pastikan ada `Warehouse` dan `Item` (POY & DTY) di menu Master.
- Set `Min Stock` untuk 1 item POY (mis. 50).

2) Warehouse Staff
- Buat `GRN` untuk POY (wajib isi batch) → Save Draft → Submit.
- Buat `Issue` untuk POY (boleh batch kosong untuk auto-FIFO saat Posting) → Save Draft → Submit.

3) Supervisor
- Menu `Approval Inbox`:
  - Approve GRN & Issue yang status Submitted.
- Bagian `Ready to Post`:
  - Post GRN & Issue.
- Cek `Stock Overview` berubah (stok POY bertambah dari GRN, berkurang dari Issue).

4) Production Staff
- Buat `Production Output` DTY → Save Draft → Submit.

5) Supervisor
- Approve & Post `Production Output`.
- Cek `Reports`:
  - Stock report: stok DTY bertambah.
  - Mutation report: IN/OUT sesuai periode.
  - Yield report: mode `linked` jika Output di-link ke Issue; kalau tidak, mode `overall`.

6) Koreksi (Void/Reversal)
- Supervisor/Admin: buka detail dokumen Posted → `Void/Reversal` (wajib alasan).
- Cek stok kembali seperti sebelum dokumen tersebut diposting.

7) Audit
- Menu `Audit Log` → buka `Detail` untuk melihat `detail_json` (alasan reject/void/export dll).

