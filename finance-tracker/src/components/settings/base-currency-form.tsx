"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Select, Button } from "@/components/ui/primitives";
import { updateBaseCurrency } from "@/actions/settings";
import { CURRENCIES } from "@/lib/money";

export function BaseCurrencyForm({ current }: { current: string }) {
  const [value, setValue] = useState(current);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      await updateBaseCurrency(value);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex items-end gap-3">
      <div className="w-40">
        <Select value={value} onChange={(e) => setValue(e.target.value)}>
          {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
      </div>
      <Button type="submit" variant="secondary" disabled={pending || value === current}>
        {pending ? "Updating..." : "Update base currency"}
      </Button>
    </form>
  );
}
