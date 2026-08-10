"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { createCategory, deleteCategory } from "@/actions/categories";
import { Plus, Trash2 } from "lucide-react";

interface CategoryNode {
  id: string;
  name: string;
  kind: string;
  isDefault: boolean;
  children: { id: string; name: string; isDefault: boolean }[];
}

export function CategoryManager({ tree }: { tree: CategoryNode[] }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const [name, setName] = useState("");
  const [kind, setKind] = useState("EXPENSE");
  const [parentId, setParentId] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      await createCategory({ name, kind: kind as never, parentId: parentId || null });
      setName("");
      setOpen(false);
      router.refresh();
    });
  }

  function remove(id: string) {
    if (!confirm("Delete this category? Transactions using it will become uncategorized.")) return;
    startTransition(async () => {
      await deleteCategory(id);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setOpen(true)}><Plus size={13} /> Add category</Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {tree.map((parent) => (
          <div key={parent.id} className="rounded-lg border border-[var(--border-strong)] p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--text-primary)]">{parent.name}</span>
              {!parent.isDefault && (
                <button onClick={() => remove(parent.id)} className="text-[var(--text-muted)] hover:text-[var(--status-critical)]"><Trash2 size={12} /></button>
              )}
            </div>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {parent.children.map((c) => (
                <li key={c.id} className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                  {c.name}
                  {!c.isDefault && (
                    <button onClick={() => remove(c.id)} className="text-[var(--text-muted)] hover:text-[var(--status-critical)]"><Trash2 size={10} /></button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add category">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <Label>Type</Label>
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="EXPENSE">Expense</option>
              <option value="INCOME">Income</option>
              <option value="TRANSFER">Transfer</option>
            </Select>
          </div>
          <div>
            <Label>Parent category (optional — leave blank for a top-level category)</Label>
            <Select value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">None (top-level)</option>
              {tree.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Add category"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
