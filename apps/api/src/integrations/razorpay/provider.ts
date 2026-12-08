import crypto from "node:crypto";
import Razorpay from "razorpay";
import type { Env } from "../../config/env.js";
import { hmacSha256Hex, timingSafeEqualHex } from "../../lib/ids.js";

export interface GatewayOrderResult {
  provider: "razorpay" | "mock";
  providerOrderId: string;
  keyId: string;
  amountPaise: number;
  currency: "INR";
}

export interface GatewayPaymentDetails {
  providerOrderId: string;
  providerPaymentId: string;
  status: "captured" | "authorized" | "failed";
  method: string | null;
  feePaise: number | null;
  raw: unknown;
}

export interface PaymentProvider {
  readonly name: "razorpay" | "mock";
  createOrder(params: {
    amountPaise: number;
    receipt: string;
  }): Promise<GatewayOrderResult>;
  verifyClientSignature(params: {
    providerOrderId: string;
    providerPaymentId: string;
    signature: string;
  }): boolean;
  verifyWebhookSignature(rawBody: string | Buffer, signature: string): boolean;
  fetchPaymentsForOrder(
    providerOrderId: string,
  ): Promise<GatewayPaymentDetails[]>;
  refundPayment(params: {
    providerPaymentId: string;
    amountPaise: number;
  }): Promise<{ providerRefundId: string; status: "processed" | "pending" }>;
}

export class RazorpayPaymentProvider implements PaymentProvider {
  public readonly name = "razorpay" as const;
  private readonly client: Razorpay | null;

  constructor(private readonly env: Env) {
    this.client =
      env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET
        ? new Razorpay({
            key_id: env.RAZORPAY_KEY_ID,
            key_secret: env.RAZORPAY_KEY_SECRET,
          })
        : null;
  }

  async createOrder(params: {
    amountPaise: number;
    receipt: string;
  }): Promise<GatewayOrderResult> {
    if (!this.client) {
      // Fallback sandbox mock order when Razorpay keys are unconfigured in dev
      return {
        provider: "razorpay",
        providerOrderId: `order_mock_${crypto.randomBytes(6).toString("hex")}`,
        keyId: "rzp_test_mock",
        amountPaise: params.amountPaise,
        currency: "INR",
      };
    }
    const order = await this.client.orders.create({
      amount: params.amountPaise,
      currency: "INR",
      receipt: params.receipt,
    });
    return {
      provider: "razorpay",
      providerOrderId: order.id,
      keyId: this.env.RAZORPAY_KEY_ID,
      amountPaise: Number(order.amount),
      currency: "INR",
    };
  }

  verifyClientSignature(params: {
    providerOrderId: string;
    providerPaymentId: string;
    signature: string;
  }): boolean {
    const secret = this.env.RAZORPAY_KEY_SECRET || "rzp_test_secret_mock";
    const expected = hmacSha256Hex(
      secret,
      `${params.providerOrderId}|${params.providerPaymentId}`,
    );
    return timingSafeEqualHex(expected, params.signature);
  }

  verifyWebhookSignature(rawBody: string | Buffer, signature: string): boolean {
    const secret =
      this.env.RAZORPAY_WEBHOOK_SECRET || "rzp_webhook_secret_mock";
    const expected = hmacSha256Hex(secret, rawBody);
    return timingSafeEqualHex(expected, signature);
  }

  async fetchPaymentsForOrder(
    providerOrderId: string,
  ): Promise<GatewayPaymentDetails[]> {
    if (!this.client) return [];
    const res = await this.client.orders.fetchPayments(providerOrderId);
    const items = (res.items ?? []) as unknown as Array<
      Record<string, unknown>
    >;
    return items.map((p) => ({
      providerOrderId,
      providerPaymentId: String(p.id),
      status:
        p.status === "captured"
          ? "captured"
          : p.status === "authorized"
            ? "authorized"
            : "failed",
      method: typeof p.method === "string" ? p.method : null,
      feePaise: typeof p.fee === "number" ? p.fee : null,
      raw: p,
    }));
  }

  async refundPayment(params: {
    providerPaymentId: string;
    amountPaise: number;
  }): Promise<{ providerRefundId: string; status: "processed" | "pending" }> {
    if (!this.client || params.providerPaymentId.startsWith("pay_mock_")) {
      return {
        providerRefundId: `rfnd_mock_${crypto.randomBytes(6).toString("hex")}`,
        status: "processed",
      };
    }
    const rf = await this.client.payments.refund(params.providerPaymentId, {
      amount: params.amountPaise,
    });
    return {
      providerRefundId: String((rf as { id: string }).id),
      status:
        (rf as { status?: string }).status === "processed"
          ? "processed"
          : "pending",
    };
  }
}

export function createMockSignature(
  orderId: string,
  paymentId: string,
  secret = "rzp_test_secret_mock",
): string {
  return hmacSha256Hex(secret, `${orderId}|${paymentId}`);
}
