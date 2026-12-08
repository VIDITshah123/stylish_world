import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import { seedDatabase } from "../db/seed/seed-data.js";
import {
  backupSqliteDatabase,
  restoreSqliteDatabase,
} from "../db/sqlite-specific/index.js";
import { createMockSignature } from "../integrations/razorpay/provider.js";
import { hmacSha256Hex } from "../lib/ids.js";
import { getTodayIst, addIstDays } from "../modules/finance/service.js";
import { InventoryService } from "../modules/inventory/service.js";
import { processOutboxBatch } from "../modules/notifications/outbox.js";

function parseCookies(
  setCookieHeader: string | string[] | undefined,
): Record<string, string> {
  const map: Record<string, string> = {};
  if (!setCookieHeader) return map;
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : [setCookieHeader];
  for (const raw of list) {
    const first = raw.split(";")[0] ?? "";
    const eq = first.indexOf("=");
    if (eq > 0) {
      map[first.slice(0, eq)] = decodeURIComponent(first.slice(eq + 1));
    }
  }
  return map;
}

describe("Stylish World API integration suite", () => {
  let tmpDir: string;
  let dbPath: string;
  let uploadDir: string;
  let backupDir: string;
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sw-test-"));
    dbPath = path.join(tmpDir, "test.db");
    uploadDir = path.join(tmpDir, "uploads");
    backupDir = path.join(tmpDir, "backups");

    app = await buildApp({
      envOverrides: {
        NODE_ENV: "test",
        DATABASE_PATH: dbPath,
        UPLOAD_DIR: uploadDir,
        BACKUP_DIR: backupDir,
        OWNER_EMAIL: "owner@stylishworld.in",
        ALLOW_DEV_AUTH: "true",
        RAZORPAY_KEY_SECRET: "rzp_test_secret_mock",
        RAZORPAY_WEBHOOK_SECRET: "rzp_webhook_secret_mock",
      },
    });
    await seedDatabase(app.ctx.sqlite, {
      ownerEmail: "owner@stylishworld.in",
      storeStateCode: "24",
    });
  });

  afterEach(async () => {
    await app.close();
    try {
      fs.rmSync(tmpDir, {
        recursive: true,
        force: true,
        maxRetries: 15,
        retryDelay: 80,
      });
    } catch {
      // Windows libsql native handle may linger briefly after client.close() in os.tmpdir()
    }
  });

  async function loginAs(email: string, name = "Test User", extraCookies = "") {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/auth/dev-login",
      headers: extraCookies ? { cookie: extraCookies } : undefined,
      payload: { email, name, emailVerified: true },
    });
    expect(res.statusCode).toBe(200);
    const cookies = parseCookies(res.headers["set-cookie"]);
    const meRes = await app.inject({
      method: "GET",
      url: "/api/v1/me",
      headers: { cookie: `sw_sid=${cookies.sw_sid}` },
    });
    const meJson = meRes.json() as {
      csrfToken: string;
      user: { id: string; role: string };
    };
    return {
      cookie: `sw_sid=${cookies.sw_sid}`,
      csrf: meJson.csrfToken,
      user: meJson.user,
    };
  }

  it("passes health checks and enforces append-only triggers", async () => {
    const h = await app.inject({ method: "GET", url: "/api/v1/healthz" });
    expect(h.statusCode).toBe(200);
    const r = await app.inject({ method: "GET", url: "/api/v1/readyz" });
    expect(r.statusCode).toBe(200);

    await app.ctx.auditRepo.insert({
      actorId: null,
      action: "test.seed",
      entityType: "system",
    });
    await expect(
      app.ctx.sqlite.run(`DELETE FROM inventory_movements`),
    ).rejects.toThrow(/append-only/);
    await expect(app.ctx.sqlite.run(`DELETE FROM audit_logs`)).rejects.toThrow(
      /append-only/,
    );
  });

  it("enforces RBAC, unverified email rejection, field-level cost hiding & staff invites", async () => {
    // Unverified Google account refused
    const badLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/dev-login",
      payload: { email: "unverified@example.com", emailVerified: false },
    });
    expect(badLogin.statusCode).toBe(403);

    // Customer cannot access admin routes
    const cust = await loginAs("shopper@example.com");
    const custAdmin = await app.inject({
      method: "GET",
      url: "/api/v1/admin/orders",
      headers: { cookie: cust.cookie },
    });
    expect(custAdmin.statusCode).toBe(403);

    // Owner invites fulfilment staff
    const owner = await loginAs("owner@stylishworld.in", "Vidit");
    expect(owner.user.role).toBe("owner");

    const invRes = await app.inject({
      method: "POST",
      url: "/api/v1/admin/staff/invite",
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
      payload: { email: "packer@stylishworld.in", role: "fulfilment" },
    });
    expect(invRes.statusCode).toBe(201);

    // Fulfilment signs in -> gets fulfilment role, can read inventory, NEVER sees cost_paise
    const packer = await loginAs("packer@stylishworld.in", "Packer");
    expect(packer.user.role).toBe("fulfilment");

    const invList = await app.inject({
      method: "GET",
      url: "/api/v1/admin/inventory",
      headers: { cookie: packer.cookie },
    });
    expect(invList.statusCode).toBe(200);
    const firstVar = invList.json().items[0] as Record<string, unknown>;
    expect(firstVar.cost_paise).toBeUndefined();
    expect(firstVar.avg_cost_paise).toBeUndefined();

    // Fulfilment denied finance P&L
    const finRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/finance/pnl",
      headers: { cookie: packer.cookie },
    });
    expect(finRes.statusCode).toBe(403);

    // Audit log recorded staff invite & acceptance
    const audits = await app.inject({
      method: "GET",
      url: "/api/v1/admin/audit-logs",
      headers: { cookie: owner.cookie },
    });
    expect(audits.statusCode).toBe(200);
    const actions = (audits.json().items as Array<{ action: string }>).map(
      (a) => a.action,
    );
    expect(actions).toContain("staff.invited");
    expect(actions).toContain("staff.invite_accepted");
  });

  it("prevents overselling on simultaneous last-unit checkout and validates FTS5 search", async () => {
    const searchRes = await app.inject({
      method: "GET",
      url: "/api/v1/catalog/search?q=derby",
    });
    expect(searchRes.statusCode).toBe(200);
    expect(searchRes.json().items[0].slug).toBe("wholecut-calfskin-derby");

    // SW-SHOE-BLK-9 has exact qty = 1 in seed data
    const shoeVar = (await app.ctx.sqlite.get<{ id: string }>(
      `SELECT id FROM product_variants WHERE sku = 'SW-SHOE-BLK-9'`,
    ))!;

    const invSvc = new InventoryService(app.ctx.sqlite);
    const expires = new Date(Date.now() + 60_000).toISOString();

    const results = await Promise.allSettled([
      app.ctx.sqlite.transaction((tx) =>
        invSvc.reserveStockInTx(
          [{ variantId: shoeVar.id, qty: 1 }],
          "order",
          "ord-1",
          expires,
          tx,
        ),
      ),
      app.ctx.sqlite.transaction((tx) =>
        invSvc.reserveStockInTx(
          [{ variantId: shoeVar.id, qty: 1 }],
          "order",
          "ord-2",
          expires,
          tx,
        ),
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const lvl = (await app.ctx.sqlite.get<{
      on_hand: number;
      reserved: number;
    }>(
      `SELECT on_hand, reserved FROM inventory_levels WHERE variant_id = ?`,
      shoeVar.id,
    ))!;
    expect(lvl.on_hand).toBe(1);
    expect(lvl.reserved).toBe(1);
  });

  it("executes full end-to-end order, payment, webhook idempotency, return QC, refund & paise-exact P&L", async () => {
    const shirtVar = (await app.ctx.sqlite.get<{ id: string }>(
      `SELECT id FROM product_variants WHERE sku = 'SW-SHRT-IVY-M'`,
    ))!;

    // 1. Anonymous visitor adds item to bag
    const addBag = await app.inject({
      method: "POST",
      url: "/api/v1/cart/items",
      payload: { variantId: shirtVar.id, qty: 2 },
    });
    expect(addBag.statusCode).toBe(200);
    const anonCookies = parseCookies(addBag.headers["set-cookie"]);
    expect(anonCookies.sw_bag).toBeDefined();

    // 2. Visitor signs in -> anonymous bag merges automatically
    const cust = await loginAs(
      "buyer@example.com",
      "Buyer",
      `sw_bag=${anonCookies.sw_bag}`,
    );
    const mergedBag = await app.inject({
      method: "GET",
      url: "/api/v1/cart",
      headers: { cookie: cust.cookie },
    });
    expect(mergedBag.json().items).toHaveLength(1);
    expect(mergedBag.json().items[0].qty).toBe(2);

    // 3. Apply coupon WELCOME10
    const couponRes = await app.inject({
      method: "POST",
      url: "/api/v1/cart/coupon",
      headers: { cookie: cust.cookie, "x-sw-csrf": cust.csrf },
      payload: { code: "WELCOME10" },
    });
    expect(couponRes.statusCode).toBe(200);
    expect(couponRes.json().summary.discountPaise).toBeGreaterThan(0);

    // 4. Add Mumbai address & create Razorpay order (idempotent)
    const addrRes = await app.inject({
      method: "POST",
      url: "/api/v1/me/addresses",
      headers: { cookie: cust.cookie, "x-sw-csrf": cust.csrf },
      payload: {
        fullName: "Buyer One",
        phone: "9876543210",
        line1: "21 Marine Drive",
        city: "Mumbai",
        stateCode: "27",
        pincode: "400050",
        isDefault: true,
      },
    });
    expect(addrRes.statusCode).toBe(201);
    const addressId = addrRes.json().address.id as string;

    const orderRes = await app.inject({
      method: "POST",
      url: "/api/v1/checkout/orders",
      headers: {
        cookie: cust.cookie,
        "x-sw-csrf": cust.csrf,
        "idempotency-key": "idem-key-0001",
      },
      payload: { addressId, paymentMethod: "online" },
    });
    expect(orderRes.statusCode).toBe(201);
    const orderData = orderRes.json() as {
      orderId: string;
      orderNo: string;
      providerOrderId: string;
      totalPaise: number;
    };

    // Repeat with same idempotency key -> returns same order
    const dupOrderRes = await app.inject({
      method: "POST",
      url: "/api/v1/checkout/orders",
      headers: {
        cookie: cust.cookie,
        "x-sw-csrf": cust.csrf,
        "idempotency-key": "idem-key-0001",
      },
      payload: { addressId, paymentMethod: "online" },
    });
    expect(dupOrderRes.json().orderId).toBe(orderData.orderId);

    // 5. Verify Razorpay client signature + deliver duplicate webhook
    const payId = "pay_mock_12345";
    const sig = createMockSignature(orderData.providerOrderId, payId);
    const verifyRes = await app.inject({
      method: "POST",
      url: "/api/v1/payments/razorpay/verify",
      headers: { cookie: cust.cookie, "x-sw-csrf": cust.csrf },
      payload: {
        orderId: orderData.orderId,
        razorpayOrderId: orderData.providerOrderId,
        razorpayPaymentId: payId,
        razorpaySignature: sig,
      },
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.json().confirmed).toBe(true);

    const whPayload = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: payId,
            order_id: orderData.providerOrderId,
            method: "upi",
            fee: 10000,
          },
        },
      },
    });
    const whSig = hmacSha256Hex("rzp_webhook_secret_mock", whPayload);
    const wh1 = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/razorpay",
      headers: {
        "content-type": "application/json",
        "x-razorpay-signature": whSig,
        "x-razorpay-event-id": "evt_1",
      },
      payload: whPayload,
    });
    expect(wh1.statusCode).toBe(200);
    const wh2 = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/razorpay",
      headers: {
        "content-type": "application/json",
        "x-razorpay-signature": whSig,
        "x-razorpay-event-id": "evt_1",
      },
      payload: whPayload,
    });
    expect(wh2.json().deduplicated).toBe(true);

    // 6. Stock-in updates WAC (should NOT change snapshotted unit_cost_paise on this order!)
    const owner = await loginAs("owner@stylishworld.in", "Vidit");
    const stockInRes = await app.inject({
      method: "POST",
      url: "/api/v1/admin/inventory/stock-in",
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
      payload: { variantId: shirtVar.id, qty: 12, unitCostPaise: 150000 },
    });
    expect(stockInRes.statusCode).toBe(201);

    const orderItemRow = (await app.ctx.sqlite.get<{
      id: string;
      unit_cost_paise: number;
      line_total_paise: number;
    }>(
      `SELECT id, unit_cost_paise, line_total_paise FROM order_items WHERE order_id = ?`,
      orderData.orderId,
    ))!;
    expect(orderItemRow.unit_cost_paise).toBe(115000); // Original snapshot preserved!

    // 7. Invoice PDF + Admin Pack -> Ship -> Deliver (illegal jump blocked)
    const invPdf = await app.inject({
      method: "GET",
      url: `/api/v1/me/orders/${orderData.orderNo}/invoice`,
      headers: { cookie: cust.cookie },
    });
    expect(invPdf.statusCode).toBe(200);
    expect(invPdf.body.startsWith("%PDF")).toBe(true);

    const badJump = await app.inject({
      method: "POST",
      url: `/api/v1/admin/orders/${orderData.orderId}/transition`,
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
      payload: { toStatus: "delivered" },
    });
    expect(badJump.statusCode).toBe(409);

    await app.inject({
      method: "POST",
      url: `/api/v1/admin/orders/${orderData.orderId}/transition`,
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
      payload: { toStatus: "packed" },
    });
    await app.inject({
      method: "POST",
      url: `/api/v1/admin/orders/${orderData.orderId}/shipment`,
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
      payload: { courier: "BlueDart", awb: "BD123456", costPaise: 9000 },
    });
    await app.inject({
      method: "POST",
      url: `/api/v1/admin/orders/${orderData.orderId}/transition`,
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
      payload: { toStatus: "delivered" },
    });

    // 8. Customer requests return of 1 unit -> Owner approves -> receives -> QC sellable -> refund
    const retReq = await app.inject({
      method: "POST",
      url: `/api/v1/me/orders/${orderData.orderNo}/returns`,
      headers: { cookie: cust.cookie, "x-sw-csrf": cust.csrf },
      payload: {
        kind: "return",
        reasonCode: "size_issue",
        items: [{ orderItemId: orderItemRow.id, qty: 1 }],
      },
    });
    expect(retReq.statusCode).toBe(201);
    const returnId = retReq.json().id as string;

    await app.inject({
      method: "POST",
      url: `/api/v1/admin/returns/${returnId}/approve`,
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
    });
    await app.inject({
      method: "POST",
      url: `/api/v1/admin/returns/${returnId}/receive`,
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
    });
    const retItems = await app.ctx.sqlite.all<{ id: string }>(
      `SELECT id FROM return_items WHERE return_id = ?`,
      returnId,
    );

    const qcRes = await app.inject({
      method: "POST",
      url: `/api/v1/admin/returns/${returnId}/qc`,
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
      payload: {
        results: [{ returnItemId: retItems[0]!.id, condition: "sellable" }],
      },
    });
    expect(qcRes.statusCode).toBe(200);
    expect(qcRes.json().status).toBe("qc_passed");

    const refundAmount = Math.floor(orderItemRow.line_total_paise / 2);
    const refRes = await app.inject({
      method: "POST",
      url: `/api/v1/admin/orders/${orderData.orderId}/refunds`,
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
      payload: { returnId, amountPaise: refundAmount, method: "original" },
    });
    expect(refRes.statusCode).toBe(201);

    // 9. Expense entry + P&L reconciliation + Outbox flush
    const expCat = (await app.ctx.sqlite.get<{ id: string }>(
      `SELECT id FROM expense_categories LIMIT 1`,
    ))!;
    const todayIst = getTodayIst();
    await app.inject({
      method: "POST",
      url: "/api/v1/admin/expenses",
      headers: { cookie: owner.cookie, "x-sw-csrf": owner.csrf },
      payload: {
        categoryId: expCat.id,
        amountPaise: 50000,
        gstPaise: 0,
        expenseDate: todayIst,
      },
    });

    const pnlRes = await app.inject({
      method: "GET",
      url: `/api/v1/admin/finance/pnl?from=${todayIst}&to=${addIstDays(todayIst, 1)}`,
      headers: { cookie: owner.cookie },
    });
    expect(pnlRes.statusCode).toBe(200);
    const pnl = pnlRes.json().current;
    // Exact identity checks (PRD §9)
    expect(pnl.netRevenuePaise).toBe(
      pnl.grossSalesExGstPaise -
        pnl.discountsExGstPaise +
        pnl.shippingIncomeExGstPaise -
        pnl.refundsExGstPaise,
    );
    expect(pnl.grossProfitPaise).toBe(pnl.netRevenuePaise - pnl.cogsPaise);
    expect(pnl.netProfitPaise).toBe(
      pnl.grossProfitPaise -
        pnl.fulfilmentCostsPaise -
        pnl.gatewayFeesPaise -
        pnl.writeoffsPaise -
        pnl.operatingExpensesPaise,
    );
    expect(pnl.cogsRestockedPaise).toBe(115000); // Returned 1 shirt at original snapshot cost!

    const outboxRes = await processOutboxBatch(app.ctx.sqlite, app.ctx.mailer);
    expect(outboxRes.sent).toBeGreaterThan(0);

    // 10. Backup & Restore drill (TRD §5.9)
    const backupFile = path.join(backupDir, "drill.db");
    const bkp = await backupSqliteDatabase(app.ctx.sqlite, backupFile);
    expect(bkp.ok).toBe(true);
    expect(bkp.integrity).toBe("ok");

    const restoredTarget = path.join(tmpDir, "restored.db");
    await restoreSqliteDatabase(backupFile, restoredTarget);
    expect(fs.existsSync(restoredTarget)).toBe(true);
  });

  it("supports complete Admin CRUD edit, update, and delete workflows across catalog, marketing, finance, shipping, and CMS", async () => {
    const owner = await loginAs("owner@stylishworld.in", "Vidit");
    const hdrs = { cookie: owner.cookie, "x-sw-csrf": owner.csrf };

    // Category create -> update -> delete
    const catCreate = await app.inject({
      method: "POST",
      url: "/api/v1/admin/categories",
      headers: hdrs,
      payload: {
        name: "Leather Goods",
        slug: "leather-goods",
        family: "other",
        sortOrder: 9,
      },
    });
    expect(catCreate.statusCode).toBe(201);
    const catId = catCreate.json().id as string;
    const catPatch = await app.inject({
      method: "PATCH",
      url: `/api/v1/admin/categories/${catId}`,
      headers: hdrs,
      payload: { name: "Fine Leather Goods" },
    });
    expect(catPatch.statusCode).toBe(200);
    const catDel = await app.inject({
      method: "DELETE",
      url: `/api/v1/admin/categories/${catId}`,
      headers: hdrs,
    });
    expect(catDel.statusCode).toBe(200);

    // Brand create -> update -> delete
    const brCreate = await app.inject({
      method: "POST",
      url: "/api/v1/admin/brands",
      headers: hdrs,
      payload: { name: "Atelier Test", slug: "atelier-test" },
    });
    expect(brCreate.statusCode).toBe(201);
    const brId = brCreate.json().id as string;
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/v1/admin/brands/${brId}`,
          headers: hdrs,
          payload: { name: "Atelier Revised" },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/v1/admin/brands/${brId}`,
          headers: hdrs,
        })
      ).statusCode,
    ).toBe(200);

    // Product variant + image delete
    const prod = (await app.ctx.sqlite.get<{ id: string }>(
      `SELECT id FROM products LIMIT 1`,
    ))!;
    const vCreate = await app.inject({
      method: "POST",
      url: `/api/v1/admin/products/${prod.id}/variants`,
      headers: hdrs,
      payload: {
        sku: "SW-TMP-CRUD-01",
        optionValues: { Size: "XL" },
        mrpPaise: 499900,
        pricePaise: 399900,
      },
    });
    expect(vCreate.statusCode).toBe(201);
    const tmpVarId = vCreate.json().id as string;
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/v1/admin/inventory/thresholds/${tmpVarId}`,
          headers: hdrs,
          payload: { lowStockThreshold: 7 },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/v1/admin/variants/${tmpVarId}`,
          headers: hdrs,
        })
      ).statusCode,
    ).toBe(200);

    const imgCreate = await app.inject({
      method: "POST",
      url: `/api/v1/admin/products/${prod.id}/images`,
      headers: hdrs,
      payload: { url: "/api/v1/media/placeholder/shirt-1", alt: "Temp image" },
    });
    expect(imgCreate.statusCode).toBe(201);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/v1/admin/products/${prod.id}/images/${imgCreate.json().id}`,
          headers: hdrs,
        })
      ).statusCode,
    ).toBe(200);

    // Coupon edit + delete
    const cpnCreate = await app.inject({
      method: "POST",
      url: "/api/v1/admin/coupons",
      headers: hdrs,
      payload: {
        code: "TMPCRUD",
        type: "fixed",
        value: 25000,
        minSubtotalPaise: 100000,
      },
    });
    expect(cpnCreate.statusCode).toBe(201);
    const cpnId = cpnCreate.json().id as string;
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/v1/admin/coupons/${cpnId}`,
          headers: hdrs,
          payload: { value: 30000 },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/v1/admin/coupons/${cpnId}`,
          headers: hdrs,
        })
      ).statusCode,
    ).toBe(200);

    // Expense edit + delete
    const expCat = (await app.ctx.sqlite.get<{ id: string }>(
      `SELECT id FROM expense_categories LIMIT 1`,
    ))!;
    const expCreate = await app.inject({
      method: "POST",
      url: "/api/v1/admin/expenses",
      headers: hdrs,
      payload: {
        categoryId: expCat.id,
        amountPaise: 40000,
        gstPaise: 0,
        expenseDate: getTodayIst(),
        vendor: "Packaging Co",
      },
    });
    expect(expCreate.statusCode).toBe(201);
    const expId = expCreate.json().id as string;
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/v1/admin/expenses/${expId}`,
          headers: hdrs,
          payload: { vendor: "Packaging Co Ltd", amountPaise: 45000 },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/v1/admin/expenses/${expId}`,
          headers: hdrs,
        })
      ).statusCode,
    ).toBe(200);

    // Shipping rule + single pincode PUT/PATCH/DELETE
    const ruleCreate = await app.inject({
      method: "POST",
      url: "/api/v1/admin/shipping/rules",
      headers: hdrs,
      payload: {
        name: "Express Courier",
        shippingClass: "fragile",
        flatRatePaise: 14900,
      },
    });
    expect(ruleCreate.statusCode).toBe(201);
    const ruleId = ruleCreate.json().id as string;
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/v1/admin/shipping/rules/${ruleId}`,
          headers: hdrs,
          payload: { flatRatePaise: 17900 },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/v1/admin/shipping/rules/${ruleId}`,
          headers: hdrs,
        })
      ).statusCode,
    ).toBe(200);

    expect(
      (
        await app.inject({
          method: "PUT",
          url: "/api/v1/admin/shipping/pincodes/411001",
          headers: hdrs,
          payload: { city: "Pune", stateCode: "27", codAllowed: true },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: "/api/v1/admin/shipping/pincodes/411001",
          headers: hdrs,
        })
      ).statusCode,
    ).toBe(200);

    // CMS Page create -> update -> delete & Ops task create -> delete
    const pageCreate = await app.inject({
      method: "POST",
      url: "/api/v1/admin/cms/pages",
      headers: hdrs,
      payload: {
        slug: "care-guide",
        title: "Garment Care",
        body: "Steam lightly and store dry.",
      },
    });
    expect(pageCreate.statusCode).toBe(201);
    const pageId = pageCreate.json().id as string;
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/v1/admin/cms/pages/${pageId}`,
          headers: hdrs,
          payload: { title: "Leather & Garment Care" },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/v1/admin/cms/pages/${pageId}`,
          headers: hdrs,
        })
      ).statusCode,
    ).toBe(200);

    const taskCreate = await app.inject({
      method: "POST",
      url: "/api/v1/admin/tasks",
      headers: hdrs,
      payload: { title: "Inspect stock count" },
    });
    expect(taskCreate.statusCode).toBe(201);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/v1/admin/tasks/${taskCreate.json().id}`,
          headers: hdrs,
        })
      ).statusCode,
    ).toBe(200);
  });
});
