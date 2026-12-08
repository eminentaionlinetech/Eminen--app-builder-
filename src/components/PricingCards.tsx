import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { startCheckout } from "@/lib/app.functions";
import type { ProductId } from "@/lib/builder";

const tiers: { id: ProductId; name: string; price: string; per: string; points: string[]; featured?: boolean }[] = [
  { id: "pro", name: "Pro", price: "$20", per: "/month", points: ["200 credits every month", "Unlimited projects", "Publish & download"], featured: true },
  { id: "scale", name: "Scale", price: "$50", per: "/month", points: ["600 credits every month", "Unlimited projects", "Publish & download"] },
  { id: "topup50", name: "Top-up", price: "$10", per: "one time", points: ["50 credits", "Never expire", "Works with any plan"] },
];

export function PricingCards() {
  const { session } = useSession();
  const navigate = useNavigate();
  const checkout = useServerFn(startCheckout);
  const [busy, setBusy] = useState<ProductId | null>(null);

  async function buy(id: ProductId) {
    if (!session) { navigate({ to: "/auth" }); return; }
    setBusy(id);
    const res = await checkout({ data: { product: id, origin: window.location.origin } }).catch(() => ({ url: null, error: "Payment could not start" }));
    if (res.url) window.location.href = res.url;
    else { toast.error(`Payment couldn't start: ${res.error}`); setBusy(null); }
  }

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {tiers.map((t) => (
        <div key={t.id} className={`rounded-2xl border bg-card p-6 ${t.featured ? "border-primary glow" : "border-border"}`}>
          <h3 className="font-display text-lg font-semibold">{t.name}</h3>
          <p className="mt-3"><span className="font-display text-4xl font-bold">{t.price}</span> <span className="text-sm text-muted-foreground">{t.per}</span></p>
          <ul className="my-5 space-y-2 text-sm text-muted-foreground">{t.points.map((p) => <li key={p}>• {p}</li>)}</ul>
          <Button className="w-full" variant={t.featured ? "default" : "outline"} disabled={busy !== null} onClick={() => buy(t.id)}>
            {busy === t.id ? "Opening checkout…" : t.id === "topup50" ? "Buy credits" : `Get ${t.name}`}
          </Button>
        </div>
      ))}
    </div>
  );
}
