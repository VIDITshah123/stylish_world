"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { formatInr, getIstDateString } from "@stylish-world/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

interface ExpenseRow {
  id: string;
  category_id: string;
  category_name: string;
  amount_paise: number;
  expense_date: string;
  vendor: string | null;
  notes: string | null;
  recurrence: string | null;
}

export default function AdminExpensesPage() {
  const { showToast } = useToast();
  const [amountRupees, setAmountRupees] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [expenseDate, setExpenseDate] = React.useState(getIstDateString());
  const [vendor, setVendor] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [recurrence, setRecurrence] = React.useState("");

  const [editing, setEditing] = React.useState<ExpenseRow | null>(null);
  const [editAmount, setEditAmount] = React.useState("");
  const [editCatId, setEditCatId] = React.useState("");
  const [editDate, setEditDate] = React.useState("");
  const [editVendor, setEditVendor] = React.useState("");
  const [editNotes, setEditNotes] = React.useState("");
  const [editRecurrence, setEditRecurrence] = React.useState("");

  const catQ = useQuery({
    queryKey: ["admin-exp-cats"],
    queryFn: () =>
      apiFetch<{ items: Array<{ id: string; name: string; kind: string }> }>(
        "/api/v1/admin/expense-categories",
      ),
  });
  const expQ = useQuery({
    queryKey: ["admin-expenses"],
    queryFn: () => apiFetch<{ items: ExpenseRow[] }>("/api/v1/admin/expenses"),
  });

  React.useEffect(() => {
    if (!categoryId && catQ.data?.items[0])
      setCategoryId(catQ.data.items[0].id);
  }, [catQ.data, categoryId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/expenses", {
        method: "POST",
        json: {
          categoryId,
          amountPaise: Math.round(Number(amountRupees) * 100),
          gstPaise: 0,
          expenseDate,
          vendor: vendor || null,
          notes: notes || null,
          recurrence: recurrence || null,
        },
      });
      setAmountRupees("");
      setVendor("");
      setNotes("");
      showToast({ message: "Expense recorded" });
      await expQ.refetch();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : "Unable to save expense",
        isError: true,
      });
    }
  };

  const openEdit = (ex: ExpenseRow) => {
    setEditing(ex);
    setEditAmount(String(ex.amount_paise / 100));
    setEditCatId(ex.category_id);
    setEditDate(ex.expense_date);
    setEditVendor(ex.vendor ?? "");
    setEditNotes(ex.notes ?? "");
    setEditRecurrence(ex.recurrence ?? "");
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiFetch(`/api/v1/admin/expenses/${editing.id}`, {
        method: "PATCH",
        json: {
          categoryId: editCatId,
          amountPaise: Math.round(Number(editAmount) * 100),
          expenseDate: editDate,
          vendor: editVendor || null,
          notes: editNotes || null,
          recurrence: editRecurrence || null,
        },
      });
      setEditing(null);
      showToast({ message: "Expense updated" });
      await expQ.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to update expense",
        isError: true,
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/v1/admin/expenses/${id}`, { method: "DELETE" });
      showToast({ message: "Expense deleted" });
      await expQ.refetch();
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : "Unable to delete expense",
        isError: true,
      });
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-[22px] font-medium text-ink">Expense tracker</h1>

      <form
        onSubmit={handleAdd}
        className="space-y-4 border border-mist bg-paper p-5"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Amount (₹)"
            type="number"
            min={1}
            step="0.01"
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
            required
          />
          <Input
            label="Date (IST)"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />
          <Select
            label="Recurrence"
            value={recurrence}
            onChange={(e) => setRecurrence(e.target.value)}
            options={[
              { value: "", label: "One-time" },
              { value: "monthly", label: "Monthly" },
              { value: "quarterly", label: "Quarterly" },
              { value: "yearly", label: "Yearly" },
            ]}
          />
        </div>

        <div>
          <p className="mb-2 text-[14px] font-medium text-graphite">Category</p>
          <div className="flex flex-wrap gap-2">
            {(catQ.data?.items ?? []).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className={`min-h-[38px] rounded-pill border px-3.5 text-[13px] ${
                  categoryId === cat.id
                    ? "border-ink bg-ink text-paper"
                    : "border-mist bg-paper text-graphite hover:border-ink"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Vendor (optional)"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
          />
          <Input
            label="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <Button type="submit">Add expense</Button>
      </form>

      <div className="overflow-x-auto border border-mist bg-paper">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-mist text-pewter">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Vendor / Notes</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist">
            {(expQ.data?.items ?? []).map((ex) => (
              <tr key={ex.id} className="h-[46px]">
                <td className="px-4 text-pewter">{ex.expense_date}</td>
                <td className="px-4">
                  <Badge>{ex.category_name}</Badge>
                  {ex.recurrence ? (
                    <span className="ml-2 text-[11px] text-pewter">
                      {ex.recurrence}
                    </span>
                  ) : null}
                </td>
                <td className="px-4">
                  {ex.vendor ?? "—"} {ex.notes ? `· ${ex.notes}` : ""}
                </td>
                <td className="px-4 text-right font-medium text-ink">
                  {formatInr(ex.amount_paise)}
                </td>
                <td className="px-4 text-right">
                  <div className="inline-flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openEdit(ex)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => void handleDelete(ex.id)}
                    >
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Edit expense"
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Amount (₹)"
              type="number"
              min={1}
              step="0.01"
              value={editAmount}
              onChange={(e) => setEditAmount(e.target.value)}
              required
            />
            <Input
              label="Date (IST)"
              type="date"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Category"
              value={editCatId}
              onChange={(e) => setEditCatId(e.target.value)}
              options={(catQ.data?.items ?? []).map((c) => ({
                value: c.id,
                label: c.name,
              }))}
            />
            <Select
              label="Recurrence"
              value={editRecurrence}
              onChange={(e) => setEditRecurrence(e.target.value)}
              options={[
                { value: "", label: "One-time" },
                { value: "monthly", label: "Monthly" },
                { value: "quarterly", label: "Quarterly" },
                { value: "yearly", label: "Yearly" },
              ]}
            />
          </div>
          <Input
            label="Vendor"
            value={editVendor}
            onChange={(e) => setEditVendor(e.target.value)}
          />
          <Input
            label="Notes"
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Save expense</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
