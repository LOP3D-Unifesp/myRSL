import { NavLink, useLocation } from "react-router-dom";
import { LayoutDashboard, FileText, PlusCircle, BarChart3, ClipboardList, ListChecks, LogOut, Menu, X, RefreshCw, Search } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import ReviewSwitcher from "@/components/ReviewSwitcher";

type NavItem = { to: string; icon: typeof LayoutDashboard; label: string; tab?: string; exact?: boolean };
type NavGroup = { title?: string; items: NavItem[] };

const navGroups: NavGroup[] = [
  { items: [{ to: "/", icon: LayoutDashboard, label: "Dashboard", exact: true }] },
  { title: "Planning", items: [{ to: "/protocol", icon: ClipboardList, label: "Protocol" }] },
  {
    title: "Conducting",
    items: [
      { to: "/protocol", tab: "databases", icon: Search, label: "Search & Import" },
      { to: "/screening", icon: ListChecks, label: "Study Selection" },
      { to: "/articles", icon: FileText, label: "Articles" },
      { to: "/articles/new", icon: PlusCircle, label: "New Article", exact: true },
      { to: "/doi-sync/review", icon: RefreshCw, label: "DOI Review" },
    ],
  },
  { title: "Reporting", items: [{ to: "/analytics", icon: BarChart3, label: "Analytics" }] },
];

const AppSidebar = () => {
  const { signOut, user } = useAuth();
  const userName = (user?.user_metadata?.full_name as string | undefined) || user?.email?.split("@")[0];
  const location = useLocation();
  const currentTab = new URLSearchParams(location.search).get("tab");

  const isItemActive = ({ to, tab, exact }: NavItem) => {
    const path = location.pathname;
    if (to === "/protocol") return path === to && (tab ? currentTab === tab : currentTab !== "databases");
    if (to === "/articles") return (path === to || path.startsWith(to + "/")) && path !== "/articles/new";
    return exact ? path === to : path === to || path.startsWith(to + "/");
  };
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  const isLocal = import.meta.env.VITE_SUPABASE_URL?.includes("127.0.0.1") || import.meta.env.VITE_SUPABASE_URL?.includes("localhost");

  const sidebarContent = (
    <>
      <div className="flex h-16 items-center gap-2.5 border-b border-sidebar-border/70 px-4 py-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary shadow-sm">
          <span className="text-sm font-bold text-sidebar-primary-foreground">L</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate text-[1.05rem] font-semibold leading-none text-sidebar-foreground">LO&P3D</h2>
            {isLocal && (
              <span className="shrink-0 rounded bg-yellow-400 px-1 py-0.5 text-[10px] font-bold leading-none text-yellow-900">LOCAL</span>
            )}
          </div>
          <p className="mt-1 truncate text-sm leading-none text-sidebar-foreground/72">Systematic Review</p>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="ml-auto rounded-md p-1.5 text-sidebar-foreground/60 hover:bg-sidebar-accent/55 hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <ReviewSwitcher />

      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3.5">
        {navGroups.map((group, index) => (
          <div key={group.title ?? index} className="space-y-1.5">
            {group.title && (
              <p className="px-3 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/50">{group.title}</p>
            )}
            {group.items.map((item) => {
              const { to, tab, icon: Icon, label } = item;
              const isActive = isItemActive(item);

              return (
                <NavLink
                  key={label}
                  to={tab ? `${to}?tab=${tab}` : to}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                    isActive
                      ? "bg-sidebar-accent/75 text-sidebar-foreground shadow-[inset_0_0_0_1px_hsl(var(--sidebar-border))] before:absolute before:bottom-2 before:left-0 before:top-2 before:w-1 before:rounded-r-full before:bg-sidebar-ring"
                      : "text-sidebar-foreground/78 hover:bg-sidebar-accent/45 hover:text-sidebar-foreground"
                  )}
                >
                  <Icon className={cn("h-[18px] w-[18px]", isActive ? "text-sidebar-ring" : "text-sidebar-foreground/72 group-hover:text-sidebar-foreground")} />
                  {label}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border/70 px-2.5 py-3">
        {user ? (
          <div className="mb-1 flex items-center gap-3 px-3 py-2" aria-label="Signed in account">
            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-base font-bold uppercase text-sidebar-primary-foreground">
              {userName?.charAt(0)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-medium text-sidebar-foreground" title={user.email}>{userName}</p>
            </div>
          </div>
        ) : null}
        <button
          onClick={signOut}
          className="group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-base text-sidebar-foreground/72 transition-colors hover:bg-sidebar-accent/45 hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <LogOut className="h-[18px] w-[18px] text-sidebar-foreground/72 group-hover:text-sidebar-foreground" />
          Sign Out
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile hamburger */}
      <div className="fixed top-0 left-0 right-0 z-40 flex h-14 items-center border-b bg-background px-4 lg:hidden">
        <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="Open navigation menu">
          <Menu className="h-5 w-5" />
        </Button>
        <span className="ml-2 font-semibold text-foreground">LO&P3D</span>
        {isLocal && (
          <span className="ml-1.5 rounded bg-yellow-400 px-1 py-0.5 text-[10px] font-bold leading-none text-yellow-900">LOCAL</span>
        )}
      </div>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm lg:hidden" onClick={() => setMobileOpen(false)}>
          <aside
            className="fixed left-0 top-0 z-50 flex h-screen w-64 flex-col border-r border-sidebar-border/70 bg-sidebar text-sidebar-foreground shadow-[0_12px_30px_-12px_rgba(3,12,24,0.72)]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Navigation menu"
            aria-modal="true"
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="fixed left-0 top-0 z-30 hidden h-screen w-64 flex-col border-r border-sidebar-border/70 bg-sidebar text-sidebar-foreground lg:flex">
        {sidebarContent}
      </aside>
    </>
  );
};

export default AppSidebar;
