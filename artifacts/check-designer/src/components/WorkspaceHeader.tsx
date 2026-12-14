import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Bell, ChevronDown, CircleHelp, Menu, Plus, RefreshCw, Search, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { availableTemplates } from "@/lib/templateRegistry";
import { applicationServices } from "@/platform/services";
import type { AccountStatus } from "@/platform/contracts";

const asset = import.meta.env.BASE_URL + "brand/cheqbuk-brand-suite.png";
const searchPages = [
  { label: "Dashboard", href: "/" },
  { label: "Templates", href: "/templates" },
  { label: "Layout Studio", href: "/layout" },
  { label: "Orders", href: "/orders" },
  { label: "Settings", href: "/settings" },
  { label: "Customer support", href: "/support" },
];

export function WorkspaceHeader({ account, profileOpen, onProfileOpen, navOpen, onOpenNavigation }: {
  account?: AccountStatus; profileOpen: boolean; onProfileOpen: (open: boolean) => void;
  navOpen: boolean; onOpenNavigation: () => void;
}) {
  const [, navigate] = useLocation();
  const services = applicationServices();
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const expiry = account?.expiresAt;
  const days = expiry ? Math.ceil((expiry - Date.now()) / 86_400_000) : null;
  const notice = account
    ? account.reason === "replaced" ? "This device was signed out. Sign in again to use CHEQBUK here."
      : account.reason === "offline" ? "Connect to the internet to verify your CHEQBUK sign-in."
      : days !== null && !account.active ? "Your license has expired. Activate your renewal in Profile."
      : days !== null && days <= 14 ? "Your license expires " + (days === 0 ? "today." : "in " + days + (days === 1 ? " day." : " days."))
      : !account.active ? "Activate your license in Profile to save and print checks." : null
    : null;
  const query = search.trim().toLowerCase();
  const matches = query ? [...searchPages, ...availableTemplates().map(template => ({
    label: template.name, href: "/new-check?template=" + encodeURIComponent(template.id),
  }))].filter(result => result.label.toLowerCase().includes(query)).slice(0, 8) : [];

  async function activate(fromFile: boolean) {
    if (!services.account || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const status = fromFile ? await services.account.importLicense() : await services.account.activate(key);
      if (status.active) window.location.reload();
    } catch (error) {
      setMessage(String(error instanceof Error ? error.message : error).replace(/^Error invoking remote method '[^']+': Error: /, ""));
    } finally { setBusy(false); }
  }

  async function signOut() {
    if (!services.account || busy) return;
    setBusy(true);
    setMessage("");
    try { await services.account.signOut(); navigate("/"); window.location.reload(); }
    catch { setMessage("Unable to sign out. Please try again."); }
    finally { setBusy(false); }
  }

  function choose(href: string) { setSearchOpen(false); setSearch(""); navigate(href); }

  return <header className="cheq-toolbar">
    <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation" aria-expanded={navOpen} onClick={onOpenNavigation}><Menu /></Button>
    <Link href="/" className="cheq-toolbar-brand" aria-label="CHEQBUK dashboard">
      <img className="cheq-toolbar-logo" src={asset} alt="" />
    </Link>
    <Link href="/new-check" className="cheq-new-check"><Plus /> <span>New Check</span></Link>
    <div className="cheq-toolbar-controls">
      <form className="cheq-search" role="search" onSubmit={event => { event.preventDefault(); if (matches[0]) choose(matches[0].href); }}>
        <Search size={19} aria-hidden="true" />
        <input type="search" placeholder="Search…" aria-label="Search CHEQBUK" value={search}
          onChange={event => { setSearch(event.target.value); setSearchOpen(true); }}
          onFocus={() => setSearchOpen(true)}
          onKeyDown={event => { if (event.key === "Escape") setSearchOpen(false); }}
          onBlur={event => { if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) setSearchOpen(false); }} />
        {query && searchOpen && <div className="cheq-search-results" onBlur={event => {
          if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) setSearchOpen(false);
        }}>
          {matches.length ? matches.map(result => <button key={result.href} type="button" onClick={() => choose(result.href)}>{result.label}</button>)
            : <p>No matching pages or templates.</p>}
        </div>}
      </form>
      <Popover>
        <PopoverTrigger asChild><Button variant="ghost" size="icon" aria-label={notice ? "Notifications, 1 account notice" : "Notifications"} className="cheq-icon-button"><Bell />{notice && <span className="cheq-notice-dot" />}</Button></PopoverTrigger>
        <PopoverContent align="end"><h2 className="font-semibold">Notifications</h2><p className="mt-2 text-sm text-muted-foreground">{notice ?? "No new account notifications."}</p></PopoverContent>
      </Popover>
      <Button asChild variant="ghost" size="icon" className="cheq-icon-button"><Link href="/support" aria-label="Customer support"><CircleHelp /></Link></Button>
      <Popover open={profileOpen} onOpenChange={onProfileOpen}>
        <PopoverTrigger asChild><Button variant="ghost" className="cheq-icon-button" aria-label="Profile and license"><UserRound /><ChevronDown className="!size-3" /></Button></PopoverTrigger>
        <PopoverContent align="end" className="w-80 max-w-[calc(100vw-24px)] space-y-3">
          <h2 className="font-semibold">Profile and license</h2>
          {account ? <>
            <p className="text-sm">{account.active ? (account.plan ?? "License active") : expiry && expiry <= Date.now() ? "License expired" : "Signed out"}{expiry && <span className="block text-muted-foreground">Expires {new Date(expiry).toLocaleDateString()}</span>}</p>
            {account.active ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void signOut()}>Sign out</Button> : <form className="space-y-2" onSubmit={event => { event.preventDefault(); void activate(false); }}>
              <label className="block text-sm">License ID<input type="password" value={key} autoComplete="off" maxLength={8192} onChange={event => setKey(event.target.value)} className="mt-1 block w-full rounded border bg-background px-2 py-1.5" /></label>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={!key.trim() || busy}>Sign in</Button>
                <Button size="sm" type="button" variant="outline" disabled={busy} onClick={() => void activate(true)}>Import license file</Button>
              </div>
            </form>}
          </> : <p className="text-sm text-muted-foreground">Open CHEQBUK for Windows to sign in.</p>}
          {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
          {services.checkForUpdates ? <Button size="sm" variant="ghost" onClick={() => void services.checkForUpdates?.().catch(() => setMessage("Update check unavailable."))}><RefreshCw /> Check for updates</Button>
            : <a className="inline-flex text-sm underline" href="https://github.com/Holla0077/2HChecks/releases/latest" target="_blank" rel="noreferrer">Download for Windows</a>}
        </PopoverContent>
      </Popover>
    </div>
  </header>;
}
