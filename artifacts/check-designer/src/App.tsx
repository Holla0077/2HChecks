import { applicationServices } from "@/platform/services";
import { Switch, Route, Router as WouterRouter, Link, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LayoutDashboard, FileText, Settings, Ruler, Library, Plus, Menu, MonitorDown, RefreshCw } from "lucide-react";
import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import TemplateManager from "@/pages/TemplateManager";
import LayoutStudio from "@/pages/LayoutStudio";
import Dashboard from "@/pages/Dashboard";
import NewCheck from "@/pages/NewCheck";
import Templates from "@/pages/Templates";
import CheckBuilder from "@/pages/CheckBuilder";
import PrintPreview from "@/pages/PrintPreview";
import SettingsPage from "@/pages/Settings";
import NotFound from "@/pages/not-found";
import PersonalCheckBuilder from "@/pages/PersonalCheckBuilder";
import BusinessCheckBuilder from "@/pages/BusinessCheckBuilder";
import CashierCheckBuilder from "@/pages/CashierCheckBuilder";



const queryClient = new QueryClient();

/* Capture the browser's PWA install prompt */
function useInstallPrompt() {
  const [prompt, setPrompt] = useState<Event & { prompt: () => Promise<void> } | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setPrompt(e as Event & { prompt: () => Promise<void> });
    };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", () => { setInstalled(true); setPrompt(null); });
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    setPrompt(null);
  };

  return { canInstall: !!prompt && !installed, install, installed };
}

function Sidebar({ open, onClose, onInstall, canInstall, installed }: {
  open: boolean;
  onClose: () => void;
  onInstall: () => void;
  canInstall: boolean;
  installed: boolean;
}) {
  const [location] = useLocation();

  const [checking, setChecking] = useState(false);
  const { toast } = useToast();
  const checkForUpdates = applicationServices().checkForUpdates;

  async function checkUpdates() {
    if (!checkForUpdates || checking) return;
    setChecking(true);
    try { await checkForUpdates(); }
    catch { toast({ title: "Update check unavailable", variant: "destructive" }); }
    finally { setChecking(false); }
  }

  const navItems = [
    { path: "/", label: "Dashboard", icon: LayoutDashboard, active: location === "/" },
    { path: "/templates", label: "Templates", icon: FileText, active: /^\/(templates|builder)(\/|$)/.test(location) },
    { path: "/layout", label: "Layout Studio", icon: Ruler, active: location === "/layout" },
    ...(applicationServices().catalog ? [{ path: "/template-manager", label: "Template Manager", icon: Library, active: location === "/template-manager" }] : []),
    { path: "/settings", label: "Settings", icon: Settings, active: location === "/settings" },
  ];

  return <>
    {open && <button className="fixed inset-0 z-30 bg-slate-950/45 md:hidden" aria-label="Close navigation" onClick={onClose} />}
    <aside className={`workspace-sidebar ${open ? "is-open" : ""}`}>
      <Link href="/" className="workspace-brand" aria-label="GANYA dashboard" onClick={onClose}>
        <span className="workspace-mark">G</span>
        <span className="sidebar-text workspace-wordmark">GANYA</span>
      </Link>
      <Link href="/new-check" onClick={onClose} className="workspace-create" title="New check" aria-label="New check" data-testid="nav-new-check">
        <Plus className="size-4 shrink-0" /><span className="sidebar-text">New check</span>
      </Link>
      <nav className="workspace-nav" aria-label="Workspace">
        {navItems.map(({ path, label, icon: Icon, active }) => <Link key={path} href={path}
          className="workspace-link" title={label} aria-label={label} aria-current={active ? "page" : undefined}
          data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`} onClick={onClose}>
          <Icon className="size-4 shrink-0" /><span className="sidebar-text">{label}</span>
        </Link>)}
      </nav>
      <div className="workspace-sidebar-footer">
        {canInstall && <Button variant="ghost" size="sm" className="workspace-link w-full" onClick={onInstall}
          title="Install desktop app" aria-label="Install desktop app" data-testid="button-install-app">
          <MonitorDown className="size-4 shrink-0" /><span className="sidebar-text">Install desktop app</span>
        </Button>}
        {installed && <span className="sidebar-text">App installed</span>}
        {checkForUpdates && <Button variant="outline" size="sm" onClick={checkUpdates} disabled={checking}
          title="Check for updates" aria-label="Check for updates" data-testid="button-check-updates">
          <RefreshCw className="size-4 shrink-0" /><span className="sidebar-text">{checking ? "Checking…" : "Check for updates"}</span>
        </Button>}
      </div>
    </aside>
  </>;
}

function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [location] = useLocation();
  const section = location === "/new-check" ? "New check" : location.startsWith("/builder") ? "Check builder" : location.startsWith("/preview") ? "Print preview"
    : location === "/templates" ? "Templates" : location === "/layout" ? "Layout Studio"
    : location === "/template-manager" ? "Template Manager" : location === "/settings" ? "Settings" : "Dashboard";
  const { canInstall, install, installed } = useInstallPrompt();

  return (
    <div className="workspace-shell">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onInstall={install}
        canInstall={canInstall}
        installed={installed}
      />

      <div className="workspace-body">
        <header className="workspace-topbar">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Open navigation"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(true)}
            data-testid="button-mobile-menu"
          >
            <Menu className="w-5 h-5" />
          </Button>
          <span className="font-semibold md:hidden">GANYA</span>
          <span className="hidden md:inline text-muted-foreground">Workspace</span>
          <span aria-hidden="true" className="text-muted-foreground">/</span>
          <span className="font-semibold">{section}</span>
        </header>

        <main className="workspace-content">
          <Switch>
            {/* Specific builder routes MUST come before the generic /builder */}
            <Route path="/builder/personal"><PersonalCheckBuilder /></Route>
            {/* Placeholders for future builders */}
            <Route path="/builder/business"><BusinessCheckBuilder /></Route>
            <Route path="/builder/cashier"><CashierCheckBuilder /></Route>

            {/* Generic builder (for old links or fallback) */}
            <Route path="/builder" component={CheckBuilder} />

            <Route path="/" component={Dashboard} />
            <Route path="/new-check" component={NewCheck} />
            <Route path="/templates" component={Templates} />
            <Route path="/preview/:id" component={PrintPreview} />
            <Route path="/layout" component={LayoutStudio} />
            <Route path="/template-manager" component={TemplateManager} />
            <Route path="/settings" component={SettingsPage} />

            {/* 404 catch-all MUST be last */}
            <Route component={NotFound} />
          </Switch>
        </main>
      </div>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AppShell />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;