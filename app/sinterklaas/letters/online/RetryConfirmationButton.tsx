"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RetryConfirmationButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function retry() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/lettershop/mail-retry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }) });
      const result = await response.json();
      if (!response.ok || !result.sent) throw new Error(result.message || "De bevestiging staat nog in de verzendwachtrij.");
      setMessage("Klantbevestiging verstuurd.");
      router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Verzenden is niet gelukt."); }
    finally { setBusy(false); }
  }
  return <div><button type="button" disabled={busy} onClick={retry}>{busy ? "Verzenden…" : "Klaarstaande klantbevestiging versturen"}</button>{message && <p role="status">{message}</p>}</div>;
}
