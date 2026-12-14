function normalizeTicket(ticket) {
  const email = typeof ticket?.email === "string" ? ticket.email.trim() : "";
  const subject = typeof ticket?.subject === "string" ? ticket.subject.trim() : "";
  const message = typeof ticket?.message === "string" ? ticket.message.trim() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !subject || subject.length > 120 || !message || message.length > 3000) {
    throw new Error("Enter a valid email, subject, and message.");
  }
  return { email, subject, message };
}

async function submitSupportTicket(net, endpoint, input) {
  if (!endpoint) throw new Error("Online support has not been configured for this build.");
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Online support is unavailable.");
  const ticket = normalizeTicket(input);
  const response = await net.fetch(url.href, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(ticket),
  });
  if (response.status === 429) throw new Error("Too many tickets submitted. Please try again later.");
  if (response.status !== 201) throw new Error("Support could not receive the ticket. Please try again.");
  const result = await response.json();
  if (typeof result.id !== "string" || !/^[a-f0-9-]{36}$/.test(result.id)) {
    throw new Error("Support could not confirm receipt of the ticket.");
  }
  return { id: result.id };
}

module.exports = { normalizeTicket, submitSupportTicket };
