import type { Role } from "../constants/index.js";

export const PERMISSIONS = [
  "catalog:read",
  "catalog:write",
  "inventory:read",
  "inventory:write",
  "cost:read",
  "orders:read",
  "orders:process",
  "refunds:approve",
  "returns:manage",
  "customers:read",
  "customers:write",
  "coupons:write",
  "cms:write",
  "expenses:write",
  "finance:read",
  "staff:manage",
  "settings:manage",
  "integrations:manage",
  "audit:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/**
 * Authoritative RBAC matrix from TRD §7.4 and PRD §3.2.
 * Deny by default: customer has zero admin permissions.
 */
export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  customer: new Set<Permission>(),
  owner: new Set<Permission>(PERMISSIONS),
  manager: new Set<Permission>([
    "catalog:read",
    "catalog:write",
    "inventory:read",
    "inventory:write",
    "cost:read",
    "orders:read",
    "orders:process",
    "refunds:approve",
    "returns:manage",
    "customers:read",
    "customers:write",
    "coupons:write",
    "cms:write",
    "expenses:write",
    "finance:read",
    "audit:read",
  ]),
  inventory: new Set<Permission>([
    "catalog:read",
    "catalog:write",
    "inventory:read",
    "inventory:write",
    "cost:read",
    "orders:read",
  ]),
  fulfilment: new Set<Permission>([
    "catalog:read",
    "inventory:read",
    "orders:read",
    "orders:process",
    "customers:read",
  ]),
  support: new Set<Permission>([
    "catalog:read",
    "orders:read",
    "orders:process",
    "returns:manage",
    "customers:read",
    "customers:write",
  ]),
  accountant: new Set<Permission>([
    "catalog:read",
    "inventory:read",
    "cost:read",
    "orders:read",
    "customers:read",
    "expenses:write",
    "finance:read",
    "audit:read",
  ]),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function hasAnyPermission(
  role: Role,
  permissions: readonly Permission[],
): boolean {
  return permissions.some((p) => hasPermission(role, p));
}

export function isStaffRole(role: Role): boolean {
  return role !== "customer";
}
