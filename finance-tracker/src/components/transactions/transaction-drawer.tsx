"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "@/components/ui/modal";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { updateTransaction, deleteTransaction } from "@/actions/transactions";
import { createRuleFromTransaction } from "@/actions/rules";
import { markTransactionRecurring } from "@/actions/recurring";
import { unmatchTransferPair } from "@/actions/transfers";
import { formatMoney } from "@/lib/money";
import { Trash2, Tag as TagIcon } from "lucide-react";
import type { TransactionRowDto } from "./types";

const TYPE_OPTIONS = ["EXPENSE", "INCOME", "TRANSFER", "REFUND", "FEE", "INTEREST", "CASH_WITHDRAWAL"];

export function TransactionDrawer({
  transaction,
  categories,
  onClose,
}: {
  transaction: TransactionRowDto | null;
  categories: { id: string; name: string }[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // Initialized once per mount. The parent remounts this component (via a
  // `key={transaction.id}` on the drawer) whenever a different transaction
  // is selected, so these don't need to be re-synced in an effect.
  const [merchant, setMerchant] = useState(transaction?.merchant ?? "");
  const [categoryId, setCategoryId] = useState(transaction?.category?.id ?? "");
  const [notes, setNotes] = useState(transaction?.notes ?? "");
  const [transactionType, setTransactionType] = useState(transaction?.transactionType ?? "EXPENSE");
  const [date, setDate] = useState(transaction?.date.slice(0, 10) ?? "");
  const [amount, setAmount] = useState(transaction ? (transaction.amount / 100).toFixed(2) : "");
  const [tags, setTags] = useState(transaction?.tags.join(", ") ?? "");

  if (!transaction) return null;

  function save() {
    startTransition(async () => {
      await updateTransaction({
        id: transaction!.id,
        merchant,
        categoryId: categoryId || null,
        notes,
        transactionType: transactionType as never,
        date,
        amount: Number(amount),
        tagNames: tags.split(",").map((t) => t.trim()).filter(Boolean),
      });
      router.refresh();
      onClose();
    });
  }

  function remove() {
    if (!confirm("Delete this transaction?")) return;
    startTransition(async () => {
      await deleteTransaction(transaction!.id);
      router.refresh();
      onClose();
    });
  }

  function createRule() {
    if (!categoryId) {
      alert("Pick a category first, then create a rule.");
      return;
    }
    startTransition(async () => {
      await createRuleFromTransaction({ transactionId: transaction!.id, categoryId, matchOn: "merchant" });
      router.refresh();
      alert(`Future transactions matching "${merchant}" will be categorized automatically.`);
    });
  }

  function markRecurring() {
    startTransition(async () => {
      await markTransactionRecurring(transaction!.id, "MONTHLY");
      router.refresh();
    });
  }

  function unmatch() {
    if (!transaction!.transferId) return;
    startTransition(async () => {
      await unmatchTransferPair(transaction!.transferId!);
      router.refresh();
      onClose();
    });
  }

  return (
    <Drawer open={!!transaction} onClose={onClose} title="Transaction details">
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-xs text-[var(--text-muted)]">Original description (as imported)</p>
          <p className="mt-1 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text-secondary)]">
            {transaction.originalDescription}
          </p>
        </div>

        {transaction.transactionType === "TRANSFER" && transaction.transferId && (
          <div className="flex items-center justify-between rounded-lg border border-[var(--border-strong)] px-3 py-2 text-sm">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]"><TagIcon size={13} /> Matched internal transfer</span>
            <Button variant="ghost" size="sm" onClick={unmatch} disabled={pending}>Unmatch</Button>
          </div>
        )}
        {transaction.transactionType === "TRANSFER" && !transaction.transferId && (
          <div className="rounded-lg border border-[var(--border-strong)] px-3 py-2 text-sm text-[var(--text-secondary)]">
            <span className="flex items-center gap-1.5"><TagIcon size={13} /> Excluded from spending as a transfer, but no matching counterpart transaction was found (amount or timing didn&apos;t line up).</span>
          </div>
        )}

        <div>
          <Label>Merchant</Label>
          <Input value={merchant} onChange={(e) => setMerchant(e.target.value)} />
        </div>

        <div>
          <Label>Category</Label>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <Label>Type</Label>
            <Select value={transactionType} onChange={(e) => setTransactionType(e.target.value)}>
              {TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>{t.replace("_", " ")}</option>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <Label>Amount ({transaction.currency})</Label>
          <Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          {transaction.baseAmount != null && transaction.baseCurrency !== transaction.currency && (
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              ≈ {formatMoney(transaction.baseAmount, transaction.baseCurrency ?? transaction.currency)}
            </p>
          )}
        </div>

        <div>
          <Label>Tags (comma-separated)</Label>
          <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. work, reimbursable" />
        </div>

        <div>
          <Label>Notes</Label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-1)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
          />
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[var(--border-strong)] pt-4">
          <Button variant="secondary" size="sm" onClick={createRule} disabled={pending}>Always categorize this merchant this way</Button>
          {!transaction.recurringSeriesId && (
            <Button variant="secondary" size="sm" onClick={markRecurring} disabled={pending}>Mark as recurring</Button>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-strong)] pt-4">
          <Button variant="danger" size="sm" onClick={remove} disabled={pending}><Trash2 size={13} /> Delete</Button>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button onClick={save} disabled={pending}>{pending ? "Saving..." : "Save changes"}</Button>
          </div>
        </div>
      </div>
    </Drawer>
  );
}
