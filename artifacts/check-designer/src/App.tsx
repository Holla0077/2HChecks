import { applicationServices } from "@/platform/services";
import { Switch, Route, Router as WouterRouter, Link, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { House, FileText, Settings, Ruler, Library, Layers, MonitorDown } from "lucide-react";
import { useState, useEffect } from "react";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import Support from "@/pages/Support";
import type { AccountStatus } from "@/platform/contracts";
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

  const navItems = [
    { path: "/", label: "Dashboard", icon: House, active: location === "/" },
    { path: "/templates", label: "Templates", icon: FileText, active: /^\/(templates|builder)(\/|$)/.test(location) },
    { path: "/layout", label: "Layout Studio", icon: Ruler, active: location === "/layout" },
    ...(applicationServices().catalog ? [{ path: "/template-manager", label: "Template Manager", icon: Library, active: location === "/template-manager" }] : []),
    { path: "/orders", label: "Orders", icon: Layers, active: location === "/orders" || location.startsWith("/preview/") },
    { path: "/settings", label: "Settings", icon: Settings, active: location === "/settings" },
  ];

  return <>
    {open && <button className="fixed inset-0 z-30 bg-slate-950/45 md:hidden" aria-label="Close navigation" onClick={onClose} />}
    <aside className={`workspace-sidebar ${open ? "is-open" : ""}`}>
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
      </div>
    </aside>
  </>;
}

function AppShell({ initialAccount }: { initialAccount?: AccountStatus }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [location] = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [account, setAccount] = useState(initialAccount);
  const canProcess = !account || account.active;
  useEffect(() => {
    const service = applicationServices().account;
    if (!service) return;
    const timer = window.setInterval(() => { void service.status().then(status => {
      setAccount(previous => {
        if (status.active && previous && !previous.active) window.location.reload();
        return status;
      });
    }).catch(() => {}); }, 10_000);
    return () => window.clearInterval(timer);
  }, []);
  const activate = () => setProfileOpen(true);
  const { canInstall, install, installed } = useInstallPrompt();

  return (
    <div className="cheq-app">
      <WorkspaceHeader account={account} profileOpen={profileOpen} onProfileOpen={setProfileOpen} navOpen={sidebarOpen} onOpenNavigation={() => setSidebarOpen(true)} />
      <div className="workspace-shell">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onInstall={install}
        canInstall={canInstall}
        installed={installed}
      />

      <div className="workspace-body">
        <main className="workspace-content">
          {!canProcess && /^\/(new-check|builder|preview|orders|settings|template-manager)(\/|$)/.test(location) ? (
            <div className="workspace-page"><header className="workspace-page-header"><h1>Sign in to CHEQBUK</h1><p>Use your license to access orders, printing, and account storage.</p></header><Button onClick={activate}>Enter license ID</Button></div>
          ) : <Switch>
            {/* Specific builder routes MUST come before the generic /builder */}
            <Route path="/builder/personal"><PersonalCheckBuilder /></Route>
            {/* Placeholders for future builders */}
            <Route path="/builder/business"><BusinessCheckBuilder /></Route>
            <Route path="/builder/cashier"><CashierCheckBuilder /></Route>

            {/* Generic builder (for old links or fallback) */}
            <Route path="/builder" component={CheckBuilder} />

            <Route path="/"><Dashboard canProcess={canProcess} /></Route>
            <Route path="/orders"><Dashboard ordersOnly /></Route>
            <Route path="/support" component={Support} />
            <Route path="/new-check" component={NewCheck} />
            <Route path="/templates" component={Templates} />
            <Route path="/preview/:id" component={PrintPreview} />
            <Route path="/layout" component={LayoutStudio} />
            <Route path="/template-manager">{applicationServices().catalog ? <TemplateManager /> : <NotFound />}</Route>
            <Route path="/settings" component={SettingsPage} />

            {/* 404 catch-all MUST be last */}
            <Route component={NotFound} />
          </Switch>}
        </main>
      </div>
      </div>
    </div>
  );
}

function App({ initialAccount }: { initialAccount?: AccountStatus }) {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AppShell initialAccount={initialAccount} />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;