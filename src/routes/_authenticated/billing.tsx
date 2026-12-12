import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PricingCards } from "@/components/PricingCards";
import { getAccount, verifyPayment } from "@/lib/app.functions";

export const Route = createFileRoute("/_authenticated/billing")({
  validateSearch: (s: Record<string, unknown>) => {
    const r = s["reference"] ?? s["trxref"];
    return typeof r === "string" ? { reference: r } : {};
  },
  head: () => ({ meta: [{ title: "Credits & billing — Eminent" }, { name: "description", content: "Your credits, plan and history." }, { property: "og:title", content: "Credits & billing — Eminent" }, { property: "og:description", content: "Your credits, plan and history." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Billing,
});

function Billing() {
  const { reference } = Route.useSearch();
  const fetchAccount = useServerFn(getAccount);
  const verify = useServerFn(verifyPayment);
  const qc = useQueryClient();
  const account = useQuery({ queryKey: ["account"], queryFn: () => fetchAccount() });
  const [status, setStatus] = useState<"idle" | "checking" | "paid" | "unpaid">("idle");
  const ran = useRef(false);

  useEffect(() => {
    if (!reference || ran.current) return;
    ran.current = true;
    setStatus("checking");
    verify({ data: { reference } }).then((r) => {
      setStatus(r.paid ? "paid" : "unpaid");
      if (r.paid) { toast.success("Payment confirmed, credits added"); qc.invalidateQueries({ queryKey: ["account"] }); }
    });
  }, [reference, verify, qc]);

  const p = account.data?.profile;
  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      {status === "checking" && <p className="mb-6 rounded-lg border border-border bg-card p-3 text-sm">Confirming your payment with Paystack…</p>}
      {status === "paid" && <p className="mb-6 rounded-lg border border-accent bg-card p-3 text-sm">Payment confirmed. Your credits have been added.</p>}
      {status === "unpaid" && <p className="mb-6 rounded-lg border border-destructive bg-card p-3 text-sm">We couldn't confirm this payment yet, so no credits were added.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-6 glow">
          <p className="text-sm text-muted-foreground">Credit balance</p>
          <p className="font-display text-5xl font-bold" data-testid="billing-credits">{account.data?.total ?? "…"}</p>
          <p className="text-sm text-muted-foreground">{p ? `${p.daily_credits} free today (resets daily) + ${p.credits} purchased` : ""}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-6">
          <p className="text-sm text-muted-foreground">Plan</p>
          <p className="font-display text-3xl font-bold capitalize">{p?.plan ?? "…"}</p>
          {p?.plan_renews_at && <p className="text-sm text-muted-foreground">Renews {new Date(p.plan_renews_at).toLocaleDateString()}</p>}
        </div>
      </div>
      <h2 className="mb-4 mt-10 font-display text-xl font-semibold">Get more credits</h2>
      <PricingCards />
      <h2 className="mb-3 mt-10 font-display text-xl font-semibold">Credit history</h2>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {(account.data?.ledger ?? []).map((l) => (
          <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-4 py-2 text-sm">
            <span className="truncate">{l.reason} <span className="text-muted-foreground">· {new Date(l.created_at).toLocaleString()}</span></span>
            <span className={l.delta > 0 ? "text-accent" : "text-muted-foreground"}>{l.delta > 0 ? `+${l.delta}` : l.delta}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
