export const demo = {
  warehouses: [{ id: 1, code: "WH-01", name: "Gudang Utama" }],
  items: [
    { id: 1, code: "POY-150D", name: "POY 150D", category: "POY", uom: "KG" },
    { id: 2, code: "DTY-150D", name: "DTY 150D", category: "DTY", uom: "KG" }
  ],
  ledger: [
    { movement_date: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10), ref_type: "GRN", ref_id: 1001, item_id: 1, location_id: 0, batch: "BATCH-POY-001", qty_in: 200, qty_out: 0 },
    { movement_date: new Date(Date.now() - 1 * 86400000).toISOString().slice(0, 10), ref_type: "ISSUE", ref_id: 2001, item_id: 1, location_id: 0, batch: "BATCH-POY-001", qty_in: 0, qty_out: 90 },
    { movement_date: new Date(Date.now() - 1 * 86400000).toISOString().slice(0, 10), ref_type: "OUTPUT", ref_id: 3001, item_id: 2, location_id: 0, batch: "BATCH-DTY-001", qty_in: 36, qty_out: 0 }
  ],
  stock: [
    {
      item_id: 1,
      item_code: "POY-150D",
      item_name: "POY 150D",
      category: "POY",
      uom: "KG",
      warehouse_id: 1,
      warehouse_code: "WH-01",
      warehouse_name: "Gudang Utama",
      batch: "BATCH-POY-001",
      location_id: 0,
      location_code: "-",
      location_name: null,
      qty: 110,
      min_qty: 120,
      low_stock: true,
      updated_at: new Date().toISOString()
    },
    {
      item_id: 2,
      item_code: "DTY-150D",
      item_name: "DTY 150D",
      category: "DTY",
      uom: "KG",
      warehouse_id: 1,
      warehouse_code: "WH-01",
      warehouse_name: "Gudang Utama",
      batch: "BATCH-DTY-001",
      location_id: 0,
      location_code: "-",
      location_name: null,
      qty: 36,
      min_qty: 0,
      low_stock: false,
      updated_at: new Date().toISOString()
    }
  ],
  audit: [
    {
      id: 1,
      at: new Date().toISOString(),
      user_id: 1,
      username: "admin",
      action: "login",
      entity_type: "auth",
      entity_id: 0,
      entity_no: null,
      detail_json: JSON.stringify({ note: "Contoh audit (demo fallback)" })
    }
  ]
};

export function loadManualLocations(warehouseId) {
  const key = `wms_manual_locations_${warehouseId || "ALL"}`;
  try {
    const raw = localStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveManualLocations(warehouseId, list) {
  const key = `wms_manual_locations_${warehouseId || "ALL"}`;
  localStorage.setItem(key, JSON.stringify(list || []));
}
