import React from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth.jsx";

import Layout from "./components/Layout.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import ItemsPage from "./pages/ItemsPage.jsx";
import WarehousesPage from "./pages/WarehousesPage.jsx";
import LocationsPage from "./pages/LocationsPage.jsx";
import MinStockPage from "./pages/MinStockPage.jsx";
import TransactionsPage from "./pages/TransactionsPage.jsx";
import ApprovalsPage from "./pages/ApprovalsPage.jsx";
import StockOverviewPage from "./pages/StockOverviewPage.jsx";
import StockLedgerPage from "./pages/StockLedgerPage.jsx";
import LowStockPage from "./pages/LowStockPage.jsx";
import ReportsPage from "./pages/ReportsPage.jsx";
import UsersPage from "./pages/UsersPage.jsx";
import AuditPage from "./pages/AuditPage.jsx";

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="center">Loading…</div>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/*"
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="master/items" element={<ItemsPage />} />
          <Route path="master/warehouses" element={<WarehousesPage />} />
          <Route path="master/locations" element={<LocationsPage />} />
          <Route path="master/min-stock" element={<MinStockPage />} />
          <Route path="tx/:type" element={<TransactionsPage />} />
          <Route path="approvals" element={<ApprovalsPage />} />
          <Route path="inventory/stock" element={<StockOverviewPage />} />
          <Route path="inventory/ledger" element={<StockLedgerPage />} />
          <Route path="inventory/low-stock" element={<LowStockPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="system/users" element={<UsersPage />} />
          <Route path="system/audit" element={<AuditPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
