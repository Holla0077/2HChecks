import { useState } from "react";
import { Button } from "@/components/ui/button";
import { applicationServices } from "@/platform/services";

export default function Support() {
  const [ticket, setTicket] = useState({ email: "", subject: "", message: "" });
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const account = applicationServices().account;

  async function submit() {
    if (!account || pending) return;
    setPending(true);
    setError("");
    setResult("");
    try {
      const receipt = await account.submitTicket(ticket);
      setResult(receipt.id);
      setTicket({ email: ticket.email, subject: "", message: "" });
    } catch (reason) {
      setError(String(reason instanceof Error ? reason.message : reason).replace(/^Error invoking remote method '[^']+': Error: /, ""));
    } finally { setPending(false); }
  }

  return <div className="workspace-page">
    <header className="workspace-page-header"><h1>Customer support</h1><p>Send a ticket to the CHEQBUK support team.</p></header>
    <form className="cheq-support-form" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <label>Email<input className="block w-full rounded border bg-card px-3 py-2" type="email" maxLength={254} autoComplete="email" required value={ticket.email} onChange={event => setTicket({ ...ticket, email: event.target.value })} /></label>
      <label>Subject<input className="block w-full rounded border bg-card px-3 py-2" maxLength={120} required value={ticket.subject} onChange={event => setTicket({ ...ticket, subject: event.target.value })} /></label>
      <label>Message<textarea className="block min-h-32 w-full rounded border bg-card px-3 py-2" maxLength={3000} required value={ticket.message} onChange={event => setTicket({ ...ticket, message: event.target.value })} /></label>
      <p className="text-sm text-muted-foreground">Describe the issue without including bank details, signatures, or your license key.</p>
      {!account && <p className="text-sm text-muted-foreground">Open CHEQBUK for Windows to send a ticket.</p>}
      <Button disabled={pending || !account}>{pending ? "Sending…" : "Submit ticket"}</Button>
      {result && <p role="status">Ticket submitted. Your reference is {result}.</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </form>
  </div>;
}
