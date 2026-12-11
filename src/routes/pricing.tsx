import { createFileRoute, redirect } from "@tanstack/react-router";
import { PricingCards } from "@/components/PricingCards";

export const Route = createFileRoute("/pricing")({
  // Keep pricing ready to restore when USD payments are available.
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
  head: () => ({
    meta: [
      { title: "Pricing — Eminent App Builder" },
      { name: "description", content: "Pro $20/month, Scale $50/month, or 50 credits for $10." },
      { property: "og:title", content: "Pricing — Eminent App Builder" },
      { property: "og:description", content: "Pro $20/month, Scale $50/month, or 50 credits for $10." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pricing,
});

function Pricing() {
  return (
    <main className="bg-aurora mx-auto max-w-5xl px-4 py-16">
      <h1 className="text-center font-display text-4xl font-bold">Simple pricing</h1>
      <p className="mb-10 mt-3 text-center text-muted-foreground">Each generation or edit uses 1 credit. Prices in USD.</p>
      <PricingCards />
    </main>
  );
}
