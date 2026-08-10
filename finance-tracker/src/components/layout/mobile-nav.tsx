"use client";

import { useState, ReactNode } from "react";
import { Menu, X, Landmark } from "lucide-react";
import { NavLink } from "@/components/layout/nav-link";

export function MobileNav({ items }: { items: { href: string; label: string; icon: ReactNode }[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-b border-[var(--border-strong)] bg-[var(--surface-1)] md:hidden">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-white">
            <Landmark size={15} />
          </div>
          <span className="text-sm font-semibold text-[var(--text-primary)]">Finch</span>
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
          aria-label="Toggle navigation"
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open && (
        <nav className="flex flex-col gap-0.5 px-3 pb-3" onClick={() => setOpen(false)}>
          {items.map((item) => (
            <NavLink key={item.href} href={item.href} icon={item.icon}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
