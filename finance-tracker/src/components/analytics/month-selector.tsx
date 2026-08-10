"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function MonthSelector({ year, month }: { year: number; month: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function go(y: number, m: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("year", String(y));
    params.set("month", String(m));
    router.push(`${pathname}?${params.toString()}`);
  }

  function prev() {
    if (month === 1) go(year - 1, 12);
    else go(year, month - 1);
  }
  function next() {
    if (month === 12) go(year + 1, 1);
    else go(year, month + 1);
  }

  return (
    <div className="flex items-center gap-2">
      <button onClick={prev} className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)]" aria-label="Previous month">
        <ChevronLeft size={16} />
      </button>
      <span className="w-36 text-center text-sm font-medium text-[var(--text-primary)]">{MONTHS[month - 1]} {year}</span>
      <button onClick={next} className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)]" aria-label="Next month">
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
