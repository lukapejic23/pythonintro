"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { deactivateRecurringSeries } from "@/actions/recurring";
import { X } from "lucide-react";

export function DeactivateButton({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <button
      className="text-[var(--text-muted)] hover:text-[var(--status-critical)]"
      disabled={pending}
      onClick={() => startTransition(async () => {
        await deactivateRecurringSeries(id);
        router.refresh();
      })}
      aria-label="Stop tracking"
      title="Stop tracking this recurring payment"
    >
      <X size={14} />
    </button>
  );
}
