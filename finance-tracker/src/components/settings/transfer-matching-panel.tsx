"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Badge } from "@/components/ui/primitives";
import { MoneyText } from "@/components/ui/money-text";
import { matchTransfer, runAutoMatchTransfers } from "@/actions/transfers";
import { Wand2 } from "lucide-react";

interface CandidateDto {
  legOutId: string;
  legInId: string;
  confidence: number;
  reason: string;
  legOut: { id: string; date: Date; amount: number; currency: string; normalizedDescription: string | null; originalDescription: string; account: { name: string } };
  legIn: { id: string; date: Date; amount: number; currency: string; normalizedDescription: string | null; originalDescription: string; account: { name: string } };
}

export function TransferMatchingPanel({ candidates }: { candidates: CandidateDto[] }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function autoMatch() {
    startTransition(async () => {
      const count = await runAutoMatchTransfers();
      router.refresh();
      alert(count > 0 ? `Auto-matched ${count} transfer pair(s).` : "No high-confidence matches found.");
    });
  }

  function confirm_(legOutId: string, legInId: string) {
    startTransition(async () => {
      await matchTransfer(legOutId, legInId);
      router.refresh();
    });
  }

  if (candidates.length === 0) {
    return (
      <div className="flex items-center justify-between">
        <p className="text-sm text-[var(--text-muted)]">No unmatched transfer candidates found.</p>
        <Button size="sm" variant="secondary" onClick={autoMatch} disabled={pending}><Wand2 size={13} /> Scan for transfers</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <Button size="sm" variant="secondary" onClick={autoMatch} disabled={pending}><Wand2 size={13} /> Auto-match high-confidence pairs</Button>
      </div>
      {candidates.map((c) => (
        <div key={c.legOutId + c.legInId} className="flex items-center justify-between rounded-lg border border-[var(--border-strong)] p-3 text-sm">
          <div className="flex items-center gap-4">
            <div>
              <p className="text-xs text-[var(--text-muted)]">{c.legOut.account.name}</p>
              <p className="font-medium">{c.legOut.normalizedDescription ?? c.legOut.originalDescription}</p>
              <MoneyText minor={c.legOut.amount} currency={c.legOut.currency} className="text-xs" />
            </div>
            <span className="text-[var(--text-muted)]">→</span>
            <div>
              <p className="text-xs text-[var(--text-muted)]">{c.legIn.account.name}</p>
              <p className="font-medium">{c.legIn.normalizedDescription ?? c.legIn.originalDescription}</p>
              <MoneyText minor={c.legIn.amount} currency={c.legIn.currency} className="text-xs" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={c.confidence >= 0.85 ? "good" : "warning"}>{Math.round(c.confidence * 100)}% match</Badge>
            <Button size="sm" onClick={() => confirm_(c.legOutId, c.legInId)} disabled={pending}>Match</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
