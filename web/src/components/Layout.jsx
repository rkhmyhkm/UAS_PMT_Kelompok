import React from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { menuForRole } from "../rbac.js";

export default function Layout() {
  const { user, logout } = useAuth();
  const menu = menuForRole(user?.role);

  return (
    <div className="appShell hasSidebar">
      <aside className="sidebar">
        <div className="brand">
          <div className="title">WMS – POY & DTY</div>
        </div>
        <nav className="nav">
          {menu.map((m) => (
            <NavLink key={m.to} to={m.to} className={({ isActive }) => (isActive ? "active" : "")} end={m.to === "/"}>
              {m.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="main">
        <div className="topbar">
          <div>
            <div style={{ fontWeight: 700 }}>{user?.full_name}</div>
            <div className="who">{user?.role}</div>
          </div>
          <button className="btn" onClick={logout}>
            Keluar
          </button>
        </div>
        <div className="content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
