"use client";

import { useQuery } from "@tanstack/react-query";
import { formatInr } from "@stylish-world/shared";
import { apiFetch } from "@/lib/api-client";

export default function AdminGstSummaryPage() {
  const q = useQuery({
    queryKey: ["admin-gst"],
    queryFn: () =>
      apiFetch<{
        byHsn: Array<{
          hsn_code: string;
          tax_rate_bp: number;
          total_qty: number;
          taxable_value_paise: number;
          total_tax_paise: number;
        }>;
        invoices: Array<{
          invoice_no: string;
          invoice_date: string;
          order_no: string;
          supply_state_code: string;
          total_paise: number;
          tax_paise: number;
          cgst_paise: number;
          sgst_paise: number;
          igst_paise: number;
        }>;
      }>("/api/v1/admin/finance/gst/summary"),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-[22px] font-medium text-ink">GST summary (P1)</h1>

      <div className="border border-mist bg-paper p-5">
        <h2 className="mb-3 font-medium text-ink">HSN-wise summary</h2>
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="py-2">HSN</th>
              <th className="py-2 text-right">Rate</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Taxable value</th>
              <th className="py-2 text-right">Total GST</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.byHsn ?? []).map((r, i) => (
              <tr key={i} className="h-[42px]">
                <td className="font-medium text-ink">{r.hsn_code}</td>
                <td className="text-right">{r.tax_rate_bp / 100}%</td>
                <td className="text-right">{r.total_qty}</td>
                <td className="text-right">
                  {formatInr(r.taxable_value_paise)}
                </td>
                <td className="text-right font-medium">
                  {formatInr(r.total_tax_paise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="border border-mist bg-paper p-5">
        <h2 className="mb-3 font-medium text-ink">Invoice register</h2>
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="py-2">Invoice #</th>
              <th className="py-2">Date</th>
              <th className="py-2">State</th>
              <th className="py-2 text-right">CGST</th>
              <th className="py-2 text-right">SGST</th>
              <th className="py-2 text-right">IGST</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(q.data?.invoices ?? []).map((inv) => (
              <tr key={inv.invoice_no} className="h-[42px]">
                <td className="font-medium text-ink">{inv.invoice_no}</td>
                <td className="text-pewter">{inv.invoice_date}</td>
                <td>{inv.supply_state_code}</td>
                <td className="text-right">{formatInr(inv.cgst_paise)}</td>
                <td className="text-right">{formatInr(inv.sgst_paise)}</td>
                <td className="text-right">{formatInr(inv.igst_paise)}</td>
                <td className="text-right font-medium">
                  {formatInr(inv.total_paise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
