import { Switch, Route, Router as WouterRouter, Link, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LayoutDashboard, FileText, Settings, CheckSquare, Menu, X, MonitorDown } from "lucide-react";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import Dashboard from "@/pages/Dashboard";
import Templates from "@/pages/Templates";
import CheckBuilder from "@/pages/CheckBuilder";
import PrintPreview from "@/pages/PrintPreview";
import SettingsPage from "@/pages/Settings";
import NotFound from "@/pages/not-found";
import PersonalCheckBuilder from "@/pages/PersonalCheckBuilder";
import BusinessCheckBuilder from "@/pages/BusinessCheckBuilder";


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
    { path: "/", label: "Dashboard", icon: LayoutDashboard },
    { path: "/templates", label: "New Check", icon: CheckSquare },
    { path: "/templates", label: "Templates", icon: FileText },
    { path: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-black/40 z-30 md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`
          fixed top-0 left-0 h-full w-60 bg-sidebar border-r border-sidebar-border z-40
          transform transition-transform duration-200 ease-in-out
          ${open ? "translate-x-0" : "-translate-x-full"}
          md:translate-x-0 md:static md:z-auto
        `}
      >
        <div className="h-16 flex items-center px-5 border-b border-sidebar-border gap-3">
          <div className="w-7 h-7 rounded bg-primary flex items-center justify-center">
            <CheckSquare className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-sidebar-foreground text-sm">Check Designer</span>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto md:hidden h-7 w-7"
            onClick={onClose}
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        <nav className="p-3 space-y-1">
          {navItems.map(({ path, label, icon: Icon }) => {
            const active = location === path || (path !== "/" && location.startsWith(path));
            return (
              <Link key={path} href={path}>
                <div
                  className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm cursor-pointer transition-colors
                    ${active
                      ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium"
                      : "text-sidebar-foreground hover:bg-sidebar-accent"
                    }`}
                  data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
                  onClick={onClose}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {label}
                </div>
              </Link>
            );
          })}
        </nav>

        <div className="absolute bottom-4 left-0 right-0 px-4 space-y-2">
          {canInstall && (
            <Button
              variant="outline"
              size="sm"
              className="w-full gap-2 text-xs"
              onClick={onInstall}
              data-testid="button-install-app"
            >
              <MonitorDown className="w-3.5 h-3.5" />
              Install Desktop App
            </Button>
          )}
          {installed && (
            <div className="text-xs text-green-600 text-center font-medium">
              App installed
            </div>
          )}
          <div className="text-xs text-sidebar-foreground/50 text-center">
            Offline-capable · Data stored locally
          </div>
        </div>
      </aside>
    </>
  );
}

function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { canInstall, install, installed } = useInstallPrompt();

  return (
    <div className="min-h-screen flex bg-background">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onInstall={install}
        canInstall={canInstall}
        installed={installed}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 md:hidden flex items-center px-4 border-b bg-card/80 backdrop-blur-sm sticky top-0 z-20">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(true)}
            data-testid="button-mobile-menu"
          >
            <Menu className="w-5 h-5" />
          </Button>
          <span className="ml-3 font-semibold text-sm">Check Designer</span>
        </header>

        <main className="flex-1 flex flex-col overflow-auto">
          <Switch>
            {/* Specific builder routes MUST come before the generic /builder */}
            <Route path="/builder/personal" component={PersonalCheckBuilder} />
            {/* Placeholders for future builders */}
            <Route path="/builder/business" component={BusinessCheckBuilder} />
            <Route path="/builder/cashier" component={PersonalCheckBuilder} />
            {/* Generic builder (for old links or fallback) */}
            <Route path="/builder" component={CheckBuilder} />

            <Route path="/" component={Dashboard} />
            <Route path="/templates" component={Templates} />
            <Route path="/preview/:id" component={PrintPreview} />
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