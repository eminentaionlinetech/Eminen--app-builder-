import { createFileRoute } from "@tanstack/react-router";

// Body is only a hint: every event is re-read from Paystack before credits change.
export const Route = createFileRoute("/api/public/paystack-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { event, data } = (await request.json()) as { event?: string; data?: unknown };
          const { handleSubscriptionEvent } = await import("@/lib/paystack.server");
          if (typeof event === "string") await handleSubscriptionEvent(event, data);
        } catch (e) {
          console.error("paystack webhook", e);
        }
        return new Response("ok", { status: 200 });
      },
    },
  },
});
