"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { runDetectRecurring } from "@/actions/recurring";
import { RefreshCw } from "lucide-react";

export function RecurringToolbar() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function detect() {
    startTransition(async () => {
      const count = await runDetectRecurring();
      router.refresh();
      alert(count > 0 ? `Found ${count} recurring series.` : "No new recurring patterns found.");
    });
  }

  return (
    <Button variant="secondary" onClick={detect} disabled={pending}>
      <RefreshCw size={14} /> {pending ? "Scanning..." : "Detect recurring payments"}
    </Button>
  );
}
