"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, CardBody } from "@/components/ui/primitives";
import { deleteImportProfile } from "@/actions/import";
import { Trash2 } from "lucide-react";
import type { ColumnMapping } from "@/lib/import/types";

interface ProfileDto {
  id: string;
  name: string;
  institution: string;
  decimalFormat: string;
  dateFormat: string | null;
  columnMapping: ColumnMapping;
  account: { name: string } | null;
}

export function ProfileList({ profiles }: { profiles: ProfileDto[] }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function remove(id: string) {
    if (!confirm("Delete this import profile?")) return;
    startTransition(async () => {
      await deleteImportProfile(id);
      router.refresh();
    });
  }

  if (profiles.length === 0) {
    return <p className="py-8 text-center text-sm text-[var(--text-muted)]">No saved import profiles yet. They&apos;re created automatically after your first import.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {profiles.map((p) => (
        <Card key={p.id}>
          <CardBody className="flex flex-col gap-2 pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-medium text-[var(--text-primary)]">{p.name}</p>
                <p className="text-xs text-[var(--text-muted)]">{p.institution}{p.account ? ` · ${p.account.name}` : ""}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => remove(p.id)} disabled={pending}>
                <Trash2 size={14} />
              </Button>
            </div>
            <div className="mt-1 flex flex-wrap gap-1 text-xs text-[var(--text-muted)]">
              <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5">{p.decimalFormat} numbers</span>
              {p.dateFormat && <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5">{p.dateFormat}</span>}
              <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5">
                {Object.values(p.columnMapping.columns).filter((r) => r !== "ignore").length} columns mapped
              </span>
            </div>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
