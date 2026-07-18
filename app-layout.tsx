import { Link, useRouterState, Outlet } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Activity,
  Droplet,
  Building2,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Settings,
  UserRound,
  Search,
  Command,
} from "lucide-react";

const nav = [
  {
    label: "Overview",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard },
      { to: "/operations", label: "Redistribution Ops", icon: Activity, star: true },
    ],
  },
  {
    label: "Network",
    items: [
      { to: "/inventory", label: "Blood Inventory", icon: Droplet },
      { to: "/banks", label: "Blood Banks", icon: Building2 },
      { to: "/transfers", label: "Transfer History", icon: ArrowLeftRight },
    ],
  },
  {
    label: "Insights",
    items: [
      { to: "/analytics", label: "Analytics", icon: BarChart3 },
      { to: "/notifications", label: "Notifications", icon: Bell, badge: 3 },
    ],
  },
  {
    label: "Account",
    items: [
      { to: "/settings", label: "Settings", icon: Settings },
      { to: "/profile", label: "Profile", icon: UserRound },
    ],
  },
] as const;

function PulseLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12h3l2-5 4 10 2-5h7" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="text-[15px] font-semibold tracking-tight text-foreground">PulseLink</div>
        <div className="text-[11px] text-muted-foreground">Blood Logistics OS</div>
      </div>
    </div>
  );
}

export function AppLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="flex min-h-screen w-full bg-surface">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="flex h-16 items-center border-b border-sidebar-border px-5">
          <PulseLogo />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-5">
          {nav.map((group) => (
            <div key={group.label} className="mb-5">
              <div className="mb-1.5 px-3 text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground/80">
                {group.label}
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active = pathname === item.to;
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        className={`group flex items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors ${
                          active
                            ? "bg-sidebar-accent text-sidebar-accent-foreground"
                            : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
                        }`}
                      >
                        <Icon className={`h-[16px] w-[16px] ${active ? "text-primary" : ""}`} strokeWidth={2} />
                        <span className="flex-1">{item.label}</span>
                        {"star" in item && item.star ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                        ) : null}
                        {"badge" in item && item.badge ? (
                          <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
              PR
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[12.5px] font-medium text-foreground">Dr. Priya Raghavan</div>
              <div className="truncate text-[11px] text-muted-foreground">Regional Coordinator</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-border bg-background/85 px-8 backdrop-blur-md">
          <div className="flex h-9 flex-1 max-w-md items-center gap-2 rounded-md border border-border bg-surface px-3 text-muted-foreground">
            <Search className="h-4 w-4" />
            <input
              placeholder="Search units, banks, transfers…"
              className="h-full flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            <span className="hidden items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium md:inline-flex">
              <Command className="h-3 w-3" /> K
            </span>
          </div>
          <button className="relative flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-surface hover:text-foreground">
            <Bell className="h-4 w-4" />
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-primary" />
          </button>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
            PR
          </div>
        </header>

        <main className="flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function PageShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[1400px] px-8 pb-16 pt-12">
      <div className="mb-8 flex items-end justify-between gap-6">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-foreground">{title}</h1>
          {subtitle ? (
            <p className="mt-1.5 max-w-2xl text-[14px] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
      <div className="space-y-6">{children}</div>
    </div>
  );
}
