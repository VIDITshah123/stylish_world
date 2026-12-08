import PDFDocument from "pdfkit";
import { formatInr, splitGst } from "@stylish-world/shared";

export interface InvoicePdfInput {
  storeName: string;
  storeAddress: string;
  storeGstin: string;
  storeStateCode: string;
  orderNo: string;
  invoiceNo: string | null;
  invoiceDate: string | null;
  placedAt: string;
  paymentMethod: string;
  paymentStatus: string;
  supplyStateCode: string;
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    line2?: string | null;
    city: string;
    stateCode: string;
    pincode: string;
  };
  items: Array<{
    sku: string;
    productName: string;
    variantTitle: string | null;
    hsnCode: string | null;
    qty: number;
    unitPricePaise: number;
    discountPaise: number;
    lineTotalPaise: number;
    taxRateBp: number;
    taxPaise: number;
  }>;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  taxPaise: number;
  totalPaise: number;
}

export function generateInvoicePdfBuffer(
  data: InvoicePdfInput,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc
      .fontSize(20)
      .fillColor("#000000")
      .text(data.storeName, { align: "left" });
    doc.fontSize(9).fillColor("#66645F").text(data.storeAddress);
    if (data.storeGstin) doc.text(`GSTIN: ${data.storeGstin}`);
    doc.moveDown(0.5);
    doc
      .moveTo(48, doc.y)
      .lineTo(547, doc.y)
      .strokeColor("#000000")
      .lineWidth(1)
      .stroke();
    doc.moveDown(0.8);

    doc
      .fontSize(13)
      .fillColor("#000000")
      .text(data.invoiceNo ? "TAX INVOICE" : "ORDER SUMMARY");
    doc
      .fontSize(9)
      .fillColor("#2A2A2A")
      .text(`Invoice No: ${data.invoiceNo ?? "Pending confirmation"}`)
      .text(`Invoice Date: ${data.invoiceDate ?? data.placedAt.slice(0, 10)}`)
      .text(`Order No: ${data.orderNo}`)
      .text(
        `Payment: ${data.paymentMethod.toUpperCase()} (${data.paymentStatus})`,
      );

    doc.moveDown(0.6);
    doc.fontSize(10).fillColor("#000000").text("Ship To:");
    doc
      .fontSize(9)
      .fillColor("#2A2A2A")
      .text(data.shippingAddress.fullName)
      .text(data.shippingAddress.line1)
      .text(
        `${data.shippingAddress.city}, State ${data.shippingAddress.stateCode} - ${data.shippingAddress.pincode}`,
      )
      .text(`Phone: ${data.shippingAddress.phone}`);

    doc.moveDown(1);
    doc.fontSize(9).fillColor("#66645F");
    const yStart = doc.y;
    doc.text("Item / HSN", 48, yStart, { width: 220 });
    doc.text("Qty", 275, yStart, { width: 35, align: "right" });
    doc.text("Disc", 320, yStart, { width: 65, align: "right" });
    doc.text("GST", 395, yStart, { width: 65, align: "right" });
    doc.text("Total", 470, yStart, { width: 77, align: "right" });
    doc.moveDown(0.4);
    doc
      .moveTo(48, doc.y)
      .lineTo(547, doc.y)
      .strokeColor("#E4E3DF")
      .lineWidth(0.75)
      .stroke();
    doc.moveDown(0.4);

    doc.fillColor("#2A2A2A");
    for (const item of data.items) {
      const rowY = doc.y;
      const title = `${item.productName}${item.variantTitle ? ` (${item.variantTitle})` : ""} [HSN ${item.hsnCode ?? "N/A"}]`;
      doc.text(title, 48, rowY, { width: 220 });
      doc.text(String(item.qty), 275, rowY, { width: 35, align: "right" });
      doc.text(formatInr(item.discountPaise), 320, rowY, {
        width: 65,
        align: "right",
      });
      doc.text(formatInr(item.taxPaise), 395, rowY, {
        width: 65,
        align: "right",
      });
      doc.text(formatInr(item.lineTotalPaise), 470, rowY, {
        width: 77,
        align: "right",
      });
      doc.moveDown(0.6);
    }

    doc.moveDown(0.4);
    doc
      .moveTo(48, doc.y)
      .lineTo(547, doc.y)
      .strokeColor("#E4E3DF")
      .lineWidth(0.75)
      .stroke();
    doc.moveDown(0.6);

    const gst = splitGst(
      data.taxPaise,
      data.supplyStateCode,
      data.storeStateCode,
    );
    const summaryX = 350;
    doc.fontSize(9).fillColor("#2A2A2A");
    doc.text(`Subtotal: ${formatInr(data.subtotalPaise)}`, summaryX, doc.y, {
      align: "right",
    });
    if (data.discountPaise > 0) {
      doc.text(`Discount: -${formatInr(data.discountPaise)}`, summaryX, doc.y, {
        align: "right",
      });
    }
    doc.text(`Shipping: ${formatInr(data.shippingPaise)}`, summaryX, doc.y, {
      align: "right",
    });
    if (data.codFeePaise > 0) {
      doc.text(`COD Fee: ${formatInr(data.codFeePaise)}`, summaryX, doc.y, {
        align: "right",
      });
    }
    if (gst.igstPaise > 0) {
      doc.text(`Included IGST: ${formatInr(gst.igstPaise)}`, summaryX, doc.y, {
        align: "right",
      });
    } else {
      doc.text(
        `Included CGST: ${formatInr(gst.cgstPaise)} | SGST: ${formatInr(gst.sgstPaise)}`,
        summaryX,
        doc.y,
        { align: "right" },
      );
    }
    doc.moveDown(0.3);
    doc
      .fontSize(12)
      .fillColor("#000000")
      .text(
        `Grand Total (INR): ${formatInr(data.totalPaise)}`,
        summaryX,
        doc.y,
        {
          align: "right",
        },
      );

    doc.end();
  });
}

export function generatePackingSlipPdfBuffer(data: {
  storeName: string;
  orderNo: string;
  placedAt: string;
  paymentMethod: string;
  totalPaise: number;
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    city: string;
    stateCode: string;
    pincode: string;
  };
  items: Array<{
    sku: string;
    productName: string;
    variantTitle: string | null;
    qty: number;
  }>;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A5", margin: 32 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc
      .fontSize(15)
      .fillColor("#000000")
      .text(`${data.storeName} — PACKING SLIP`);
    doc
      .fontSize(9)
      .fillColor("#2A2A2A")
      .text(`Order: ${data.orderNo} | Date: ${data.placedAt.slice(0, 10)}`);
    doc.text(
      data.paymentMethod === "cod"
        ? `COD — COLLECT ${formatInr(data.totalPaise)}`
        : "PREPAID — DO NOT COLLECT CASH",
    );
    doc.moveDown(0.6);
    doc.text(
      `Recipient: ${data.shippingAddress.fullName} (${data.shippingAddress.phone})`,
    );
    doc.text(
      `${data.shippingAddress.line1}, ${data.shippingAddress.city} ${data.shippingAddress.stateCode} - ${data.shippingAddress.pincode}`,
    );
    doc.moveDown(0.8);
    doc
      .moveTo(32, doc.y)
      .lineTo(388, doc.y)
      .strokeColor("#000000")
      .lineWidth(0.75)
      .stroke();
    doc.moveDown(0.5);

    for (const item of data.items) {
      doc
        .fontSize(9)
        .text(
          `[ ] ${item.qty} × ${item.productName}${item.variantTitle ? ` (${item.variantTitle})` : ""} — SKU: ${item.sku}`,
        );
      doc.moveDown(0.3);
    }

    doc.end();
  });
}
