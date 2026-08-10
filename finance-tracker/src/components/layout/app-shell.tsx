import {
  LayoutDashboard,
  ArrowLeftRight,
  Wallet,
  PiggyBank,
  BarChart3,
  TrendingUp,
  Repeat,
  Upload,
  Settings,
  Landmark,
} from "lucide-react";
import { ReactNode } from "react";
import { NavLink } from "@/components/layout/nav-link";
import { MobileNav } from "@/components/layout/mobile-nav";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: <LayoutDashboard size={17} /> },
  { href: "/transactions", label: "Transactions", icon: <ArrowLeftRight size={17} /> },
  { href: "/accounts", label: "Accounts", icon: <Wallet size={17} /> },
  { href: "/budgets", label: "Budgets", icon: <PiggyBank size={17} /> },
  { href: "/analytics", label: "Analytics", icon: <BarChart3 size={17} /> },
  { href: "/net-worth", label: "Net Worth", icon: <TrendingUp size={17} /> },
  { href: "/recurring", label: "Recurring", icon: <Repeat size={17} /> },
  { href: "/import", label: "Import", icon: <Upload size={17} /> },
  { href: "/settings", label: "Settings", icon: <Settings size={17} /> },
];

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen w-full bg-[var(--surface-0)]">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-[var(--border-strong)] bg-[var(--surface-1)] md:flex">
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white">
            <Landmark size={17} />
          </div>
          <span className="text-base font-semibold tracking-tight text-[var(--text-primary)]">Finch</span>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-4">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.href} href={item.href} icon={item.icon}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-[var(--border-strong)] px-5 py-4 text-xs text-[var(--text-muted)]">
          Personal use — data stays local to this app.
        </div>
      </aside>

      <div className="flex min-h-screen w-full flex-1 flex-col">
        <MobileNav items={NAV_ITEMS} />
        <main className="flex-1 px-4 py-5 md:px-8 md:py-7">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
