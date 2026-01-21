export const ROLE = {
  ADMIN: "ADMIN",
  WAREHOUSE: "WAREHOUSE",
  PRODUCTION: "PRODUCTION",
  SUPERVISOR: "SUPERVISOR",
  MANAGER: "MANAGER"
};

export function canExport(role) {
  return role === ROLE.ADMIN || role === ROLE.SUPERVISOR || role === ROLE.MANAGER;
}

export function canApprove(role) {
  return role === ROLE.ADMIN || role === ROLE.SUPERVISOR;
}

export function canPost(role) {
  return role === ROLE.ADMIN || role === ROLE.SUPERVISOR;
}

export function canVoid(role) {
  return role === ROLE.ADMIN || role === ROLE.SUPERVISOR;
}

export function canWriteMaster(role) {
  return role === ROLE.ADMIN;
}

export function canUserAdmin(role) {
  return role === ROLE.ADMIN;
}

export function menuForRole(role) {
  if (role === ROLE.ADMIN)
    return [
      { label: "Dashboard", to: "/" },
      { label: "Item", to: "/master/items" },
      { label: "Gudang", to: "/master/warehouses" },
      { label: "Lokasi (opsional)", to: "/master/locations" },
      { label: "Stok Minimum", to: "/master/min-stock" },
      { label: "GRN", to: "/tx/grn" },
      { label: "Issue", to: "/tx/issue" },
      { label: "Output Produksi", to: "/tx/output" },
      { label: "Ringkasan Stok", to: "/inventory/stock" },
      { label: "Stok Menipis", to: "/inventory/low-stock" },
      { label: "Kartu Stok", to: "/inventory/ledger" },
      { label: "Laporan", to: "/reports" },
      { label: "Pengguna", to: "/system/users" },
      { label: "Audit Log", to: "/system/audit" }
    ];

  if (role === ROLE.WAREHOUSE)
    return [
      { label: "Dashboard", to: "/" },
      { label: "GRN", to: "/tx/grn" },
      { label: "Issue POY", to: "/tx/issue" },
      { label: "Ringkasan Stok", to: "/inventory/stock" },
      { label: "Stok Menipis", to: "/inventory/low-stock" },
      { label: "Laporan", to: "/reports" }
    ];

  if (role === ROLE.PRODUCTION)
    return [
      { label: "Dashboard", to: "/" },
      { label: "Output Produksi", to: "/tx/output" },
      { label: "Lihat Stok", to: "/inventory/stock" },
      { label: "Stok Menipis", to: "/inventory/low-stock" },
      { label: "Ringkasan Yield", to: "/reports?tab=yield" }
    ];

  if (role === ROLE.SUPERVISOR)
    return [
      { label: "Dashboard", to: "/" },
      { label: "Kotak Persetujuan", to: "/approvals" },
      { label: "GRN (Lihat)", to: "/tx/grn" },
      { label: "Issue (Lihat)", to: "/tx/issue" },
      { label: "Output (Lihat)", to: "/tx/output" },
      { label: "Ringkasan Stok", to: "/inventory/stock" },
      { label: "Stok Menipis", to: "/inventory/low-stock" },
      { label: "Kartu Stok", to: "/inventory/ledger" },
      { label: "Laporan", to: "/reports" },
      { label: "Audit Log", to: "/system/audit" }
    ];

  if (role === ROLE.MANAGER)
    return [
      { label: "Dashboard Eksekutif", to: "/" },
      { label: "Ringkasan Stok", to: "/inventory/stock" },
      { label: "Stok Menipis", to: "/inventory/low-stock" },
      { label: "Laporan", to: "/reports" }
    ];

  return [{ label: "Dashboard", to: "/" }];
}
