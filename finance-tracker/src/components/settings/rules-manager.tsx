"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Label, Select, Badge } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { createRule, deleteRule, updateRule, reapplyRules } from "@/actions/rules";
import { Plus, Trash2, RefreshCw } from "lucide-react";

interface RuleDto {
  id: string;
  field: string;
  operator: string;
  value: string;
  active: boolean;
  category: { id: string; name: string } | null;
}

export function RulesManager({ rules, categories }: { rules: RuleDto[]; categories: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const [field, setField] = useState("DESCRIPTION");
  const [operator, setOperator] = useState("CONTAINS");
  const [value, setValue] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      await createRule({ field: field as never, operator: operator as never, value, categoryId });
      setValue("");
      setOpen(false);
      router.refresh();
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      await deleteRule(id);
      router.refresh();
    });
  }

  function toggleActive(id: string, active: boolean) {
    startTransition(async () => {
      await updateRule({ id, active });
      router.refresh();
    });
  }

  function reapply() {
    startTransition(async () => {
      const count = await reapplyRules();
      router.refresh();
      alert(`Re-categorized ${count} transaction(s).`);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" onClick={reapply} disabled={pending}><RefreshCw size={13} /> Reapply to existing</Button>
        <Button size="sm" onClick={() => setOpen(true)}><Plus size={13} /> New rule</Button>
      </div>

      {rules.length === 0 ? (
        <p className="py-4 text-center text-sm text-[var(--text-muted)]">No rules yet — create one, or generate one from a transaction.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-[var(--text-muted)]">
              <th className="pb-2 font-medium">If</th>
              <th className="pb-2 font-medium">Then category</th>
              <th className="pb-2 font-medium">Active</th>
              <th className="pb-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id} className="border-t border-[var(--border-strong)]">
                <td className="py-2 text-[var(--text-secondary)]">
                  {r.field.toLowerCase()} {r.operator.toLowerCase().replace("_", " ")} <strong className="text-[var(--text-primary)]">&quot;{r.value}&quot;</strong>
                </td>
                <td className="py-2">{r.category ? <Badge tone="accent">{r.category.name}</Badge> : "—"}</td>
                <td className="py-2">
                  <input type="checkbox" checked={r.active} onChange={(e) => toggleActive(r.id, e.target.checked)} />
                </td>
                <td className="py-2">
                  <button onClick={() => remove(r.id)} className="text-[var(--text-muted)] hover:text-[var(--status-critical)]"><Trash2 size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New categorization rule">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Field</Label>
              <Select value={field} onChange={(e) => setField(e.target.value)}>
                <option value="DESCRIPTION">Description</option>
                <option value="MERCHANT">Merchant</option>
                <option value="AMOUNT">Amount</option>
              </Select>
            </div>
            <div>
              <Label>Operator</Label>
              <Select value={operator} onChange={(e) => setOperator(e.target.value)}>
                <option value="CONTAINS">Contains</option>
                <option value="EQUALS">Equals</option>
                <option value="STARTS_WITH">Starts with</option>
                <option value="REGEX">Regex</option>
              </Select>
            </div>
          </div>
          <div>
            <Label>Value</Label>
            <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. netflix" required />
          </div>
          <div>
            <Label>Category</Label>
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Create rule"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
