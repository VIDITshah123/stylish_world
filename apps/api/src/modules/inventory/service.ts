import { computeWeightedAverageCost } from "@stylish-world/shared";
import type { SqlExecutor } from "../../db/connection.js";
import { Errors } from "../../lib/errors.js";
import { newId } from "../../lib/ids.js";

export interface ReservationLine {
  variantId: string;
  qty: number;
}

export class InventoryService {
  constructor(private readonly sqlite: SqlExecutor) {}

  async reserveStockInTx(
    lines: readonly ReservationLine[],
    ownerType: "order" | "cart",
    ownerId: string,
    expiresAtIso: string,
    tx?: SqlExecutor,
  ): Promise<void> {
    const db = tx ?? this.sqlite;
    for (const line of lines) {
      const res = await db.run(
        `UPDATE inventory_levels
            SET reserved = reserved + ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE variant_id = ?
            AND on_hand - reserved >= ?`,
        line.qty,
        line.variantId,
        line.qty,
      );
      if (res.changes === 0) {
        const level = await db.get<{ on_hand: number; reserved: number }>(
          `SELECT on_hand, reserved FROM inventory_levels WHERE variant_id = ?`,
          line.variantId,
        );
        const avail = level ? Math.max(0, level.on_hand - level.reserved) : 0;
        throw Errors.outOfStock(
          line.variantId,
          avail === 0 ? "Just sold out" : `Only ${avail} available`,
        );
      }
      await db.run(
        `INSERT INTO stock_reservations (id, variant_id, owner_type, owner_id, qty, expires_at, status)
         VALUES (?, ?, ?, ?, ?, ?, 'active')`,
        newId(),
        line.variantId,
        ownerType,
        ownerId,
        line.qty,
        expiresAtIso,
      );
    }
  }

  async commitOrderReservationsInTx(
    orderId: string,
    actorId: string | null,
    tx?: SqlExecutor,
  ): Promise<void> {
    const db = tx ?? this.sqlite;
    const activeReservations = await db.all<{
      id: string;
      variant_id: string;
      qty: number;
    }>(
      `SELECT id, variant_id, qty
         FROM stock_reservations
        WHERE owner_type = 'order' AND owner_id = ? AND status = 'active'`,
      orderId,
    );

    for (const r of activeReservations) {
      await db.run(
        `UPDATE stock_reservations SET status = 'committed' WHERE id = ?`,
        r.id,
      );
      const upd = await db.run(
        `UPDATE inventory_levels
            SET on_hand = on_hand - ?,
                reserved = reserved - ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE variant_id = ? AND reserved >= ? AND on_hand >= ?`,
        r.qty,
        r.qty,
        r.variant_id,
        r.qty,
        r.qty,
      );
      if (upd.changes === 0) {
        throw Errors.conflict(
          `Failed to commit reservation for variant ${r.variant_id}`,
        );
      }
      const lvl = await db.get<{ avg_cost_paise: number }>(
        `SELECT avg_cost_paise FROM inventory_levels WHERE variant_id = ?`,
        r.variant_id,
      );
      const vRow = await db.get<{ cost_paise: number | null }>(
        `SELECT cost_paise FROM product_variants WHERE id = ?`,
        r.variant_id,
      );
      const costSnapshot =
        vRow?.cost_paise === null && (lvl?.avg_cost_paise ?? 0) === 0
          ? null
          : (lvl?.avg_cost_paise ?? vRow?.cost_paise ?? null);

      await db.run(
        `INSERT INTO inventory_movements (id, variant_id, type, qty_delta, unit_cost_paise, ref_type, ref_id, reason, actor_id)
         VALUES (?, ?, 'sale', ?, ?, 'order', ?, 'Order confirmed', ?)`,
        newId(),
        r.variant_id,
        -r.qty,
        costSnapshot,
        orderId,
        actorId,
      );
      await db.run(
        `UPDATE order_items SET unit_cost_paise = ? WHERE order_id = ? AND variant_id = ?`,
        costSnapshot,
        orderId,
        r.variant_id,
      );
    }
  }

  async releaseOrderReservationsInTx(
    orderId: string,
    targetStatus: "released" | "expired" = "released",
    tx?: SqlExecutor,
  ): Promise<number> {
    const db = tx ?? this.sqlite;
    const activeReservations = await db.all<{
      id: string;
      variant_id: string;
      qty: number;
    }>(
      `SELECT id, variant_id, qty
         FROM stock_reservations
        WHERE owner_type = 'order' AND owner_id = ? AND status = 'active'`,
      orderId,
    );

    for (const r of activeReservations) {
      const upd = await db.run(
        `UPDATE stock_reservations SET status = ? WHERE id = ? AND status = 'active'`,
        targetStatus,
        r.id,
      );
      if (upd.changes > 0) {
        await db.run(
          `UPDATE inventory_levels
              SET reserved = MAX(0, reserved - ?),
                  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE variant_id = ?`,
          r.qty,
          r.variant_id,
        );
      }
    }
    return activeReservations.length;
  }

  async restockInTx(
    params: {
      variantId: string;
      qty: number;
      unitCostPaise: number | null;
      movementType: "return_restock" | "correction";
      refType: string;
      refId: string;
      reason: string;
      actorId: string | null;
    },
    tx?: SqlExecutor,
  ): Promise<void> {
    const db = tx ?? this.sqlite;
    const level = await db.get<{ on_hand: number; avg_cost_paise: number }>(
      `SELECT on_hand, avg_cost_paise FROM inventory_levels WHERE variant_id = ?`,
      params.variantId,
    );
    if (!level) throw Errors.notFound("Inventory record not found");

    const newAvg =
      params.unitCostPaise !== null
        ? computeWeightedAverageCost(
            level.on_hand,
            level.avg_cost_paise,
            params.qty,
            params.unitCostPaise,
          )
        : level.avg_cost_paise;

    await db.run(
      `UPDATE inventory_levels
          SET on_hand = on_hand + ?,
              avg_cost_paise = ?,
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
        WHERE variant_id = ?`,
      params.qty,
      newAvg,
      params.variantId,
    );

    await db.run(
      `INSERT INTO inventory_movements (id, variant_id, type, qty_delta, unit_cost_paise, ref_type, ref_id, reason, actor_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(),
      params.variantId,
      params.movementType,
      params.qty,
      params.unitCostPaise,
      params.refType,
      params.refId,
      params.reason,
      params.actorId,
    );
  }

  async stockIn(params: {
    variantId: string;
    qty: number;
    unitCostPaise: number;
    reason?: string;
    refType?: string;
    refId?: string;
    actorId: string;
  }) {
    return this.sqlite.transaction(async (tx) => {
      const level = await tx.get<{ on_hand: number; avg_cost_paise: number }>(
        `SELECT on_hand, avg_cost_paise FROM inventory_levels WHERE variant_id = ?`,
        params.variantId,
      );
      if (!level) throw Errors.notFound("Variant inventory record not found");

      const newAvg = computeWeightedAverageCost(
        level.on_hand,
        level.avg_cost_paise,
        params.qty,
        params.unitCostPaise,
      );

      await tx.run(
        `UPDATE inventory_levels
            SET on_hand = on_hand + ?,
                avg_cost_paise = ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE variant_id = ?`,
        params.qty,
        newAvg,
        params.variantId,
      );

      await tx.run(
        `UPDATE product_variants
            SET cost_paise = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE id = ?`,
        params.unitCostPaise,
        params.variantId,
      );

      const moveId = newId();
      await tx.run(
        `INSERT INTO inventory_movements (id, variant_id, type, qty_delta, unit_cost_paise, ref_type, ref_id, reason, actor_id)
         VALUES (?, ?, 'stock_in', ?, ?, ?, ?, ?, ?)`,
        moveId,
        params.variantId,
        params.qty,
        params.unitCostPaise,
        params.refType ?? "manual_stock_in",
        params.refId ?? null,
        params.reason ?? "Stock received",
        params.actorId,
      );

      return {
        moveId,
        newOnHand: level.on_hand + params.qty,
        newAvgCostPaise: newAvg,
      };
    });
  }

  async adjustStock(params: {
    variantId: string;
    qtyDelta: number;
    type: "adjustment" | "write_off" | "correction";
    reason: string;
    actorId: string;
  }) {
    return this.sqlite.transaction(async (tx) => {
      const level = await tx.get<{
        on_hand: number;
        reserved: number;
        avg_cost_paise: number;
      }>(
        `SELECT on_hand, reserved, avg_cost_paise FROM inventory_levels WHERE variant_id = ?`,
        params.variantId,
      );
      if (!level) throw Errors.notFound("Variant inventory record not found");

      const nextOnHand = level.on_hand + params.qtyDelta;
      if (nextOnHand < level.reserved || nextOnHand < 0) {
        throw Errors.businessRule(
          `Adjustment would drop on-hand (${nextOnHand}) below reserved (${level.reserved})`,
        );
      }

      await tx.run(
        `UPDATE inventory_levels
            SET on_hand = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE variant_id = ?`,
        nextOnHand,
        params.variantId,
      );

      const moveId = newId();
      await tx.run(
        `INSERT INTO inventory_movements (id, variant_id, type, qty_delta, unit_cost_paise, ref_type, reason, actor_id)
         VALUES (?, ?, ?, ?, ?, 'manual_adjustment', ?, ?)`,
        moveId,
        params.variantId,
        params.type,
        params.qtyDelta,
        level.avg_cost_paise,
        params.reason,
        params.actorId,
      );

      return { moveId, newOnHand: nextOnHand };
    });
  }

  async expireStaleReservations(
    nowIso = new Date().toISOString(),
  ): Promise<number> {
    return this.sqlite.transaction(async (tx) => {
      const staleOrderIds = await tx.all<{ owner_id: string }>(
        `SELECT DISTINCT owner_id
           FROM stock_reservations
          WHERE status = 'active' AND owner_type = 'order' AND expires_at <= ?`,
        nowIso,
      );

      let releasedCount = 0;
      for (const { owner_id: orderId } of staleOrderIds) {
        const order = await tx.get<{ status: string }>(
          `SELECT status FROM orders WHERE id = ?`,
          orderId,
        );

        if (order && order.status === "pending_payment") {
          releasedCount += await this.releaseOrderReservationsInTx(
            orderId,
            "expired",
            tx,
          );
          await tx.run(
            `UPDATE orders
                SET status = 'cancelled',
                    cancelled_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
                    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
              WHERE id = ? AND status = 'pending_payment'`,
            orderId,
          );
          await tx.run(
            `UPDATE coupon_redemptions SET status = 'released' WHERE order_id = ?`,
            orderId,
          );
        } else {
          releasedCount += await this.releaseOrderReservationsInTx(
            orderId,
            "expired",
            tx,
          );
        }
      }
      return releasedCount;
    });
  }
}
