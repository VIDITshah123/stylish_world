import type { OrderStatus, ReturnStatus } from "../constants/index.js";

/**
 * Authoritative order state transitions (App_Flow §7.1 & TRD §6.2).
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ["confirmed", "cancelled"],
  awaiting_verification: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered", "rto"],
  delivered: ["partially_returned", "returned"],
  partially_returned: ["returned"],
  cancelled: [],
  rto: [],
  returned: [],
};

export function canTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function getAllowedOrderTransitions(
  from: OrderStatus,
): readonly OrderStatus[] {
  return ORDER_TRANSITIONS[from] ?? [];
}

/**
 * Authoritative return state transitions (App_Flow §7.3).
 */
export const RETURN_TRANSITIONS: Record<ReturnStatus, readonly ReturnStatus[]> =
  {
    requested: ["approved", "rejected"],
    approved: ["in_transit", "received"],
    rejected: ["closed"],
    in_transit: ["received"],
    received: ["qc_passed", "qc_failed"],
    qc_passed: ["refunded", "closed"],
    qc_failed: ["refunded", "closed"],
    refunded: ["closed"],
    closed: [],
  };

export function canTransitionReturn(
  from: ReturnStatus,
  to: ReturnStatus,
): boolean {
  return RETURN_TRANSITIONS[from]?.includes(to) ?? false;
}
