const ROLE = {
  ADMIN: "ADMIN",
  WAREHOUSE: "WAREHOUSE",
  PRODUCTION: "PRODUCTION",
  SUPERVISOR: "SUPERVISOR",
  MANAGER: "MANAGER"
};

const PERM = {
  MASTER_READ: "MASTER_READ",
  MASTER_WRITE: "MASTER_WRITE",
  USER_ADMIN: "USER_ADMIN",
  TX_READ: "TX_READ",
  TX_CREATE: "TX_CREATE",
  TX_SUBMIT: "TX_SUBMIT",
  TX_APPROVE: "TX_APPROVE",
  TX_POST: "TX_POST",
  TX_VOID: "TX_VOID",
  INVENTORY_READ: "INVENTORY_READ",
  REPORT_READ: "REPORT_READ",
  REPORT_EXPORT: "REPORT_EXPORT",
  AUDIT_READ: "AUDIT_READ"
};

const rolePermissions = {
  [ROLE.ADMIN]: Object.values(PERM),
  [ROLE.WAREHOUSE]: [PERM.MASTER_READ, PERM.TX_READ, PERM.TX_CREATE, PERM.TX_SUBMIT, PERM.INVENTORY_READ, PERM.REPORT_READ],
  [ROLE.PRODUCTION]: [PERM.MASTER_READ, PERM.TX_READ, PERM.TX_CREATE, PERM.TX_SUBMIT, PERM.INVENTORY_READ, PERM.REPORT_READ],
  [ROLE.SUPERVISOR]: [
    PERM.MASTER_READ,
    PERM.TX_READ,
    PERM.TX_APPROVE,
    PERM.TX_POST,
    PERM.TX_VOID,
    PERM.INVENTORY_READ,
    PERM.REPORT_READ,
    PERM.REPORT_EXPORT,
    PERM.AUDIT_READ
  ],
  [ROLE.MANAGER]: [PERM.INVENTORY_READ, PERM.REPORT_READ, PERM.REPORT_EXPORT]
};

function requirePerm(perm) {
  return (req, res, next) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const perms = rolePermissions[user.role] || [];
    if (!perms.includes(perm)) return res.status(403).json({ error: "Forbidden" });
    next();
  };
}

module.exports = { ROLE, PERM, requirePerm, rolePermissions };
