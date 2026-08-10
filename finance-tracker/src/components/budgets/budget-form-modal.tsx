"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { createBudget } from "@/actions/budgets";
import { Plus } from "lucide-react";

export function BudgetFormModal({ categories, baseCurrency }: { categories: { id: string; name: string }[]; baseCurrency: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [amount, setAmount] = useState("200");
  const [period, setPeriod] = useState("MONTHLY");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      await createBudget({
        categoryId: categoryId || null,
        amount: Number(amount),
        currency: baseCurrency,
        period: period as never,
        startDate: new Date().toISOString(),
      });
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus size={15} /> New budget</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Create budget">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div>
            <Label>Category</Label>
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Amount ({baseCurrency})</Label>
            <Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>
          <div>
            <Label>Period</Label>
            <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
              <option value="ANNUAL">Annual</option>
            </Select>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Create budget"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
