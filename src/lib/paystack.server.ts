import { isPaymentValid, PRODUCTS, CURRENCY, type ProductId } from "./builder";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/paystack";

export async function paystack(path: string, init: { method?: string; body?: unknown } = {}) {
  const key = process.env["LOVABLE_API_KEY"];
  const conn = process.env["PAYSTACK_CONNECTION_KEY"];
  if (!key || !conn) throw new Error("Paystack is not configured");
  const res = await fetch(`${GATEWAY_URL}/${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${key}`, "X-Connection-Api-Key": conn, "Content-Type": "application/json" },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
  const payload = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: any } | null;
  if (!res.ok || !payload?.status) {
    console.error(`Paystack ${path} failed [${res.status}]: ${payload?.message}`);
    throw new Error(payload?.message ?? `Paystack request failed (${res.status})`);
  }
  return payload.data;
}

async function getPlanCode(product: ProductId): Promise<string> {
  const p = PRODUCTS[product];
  const plans = (await paystack("plan?perPage=100")) as Array<{ name: string; plan_code: string; amount: number; currency: string }>;
  const found = plans.find((x) => x.name === p.name && x.amount === p.amount && x.currency === CURRENCY);
  if (found) return found.plan_code;
  const created = await paystack("plan", { method: "POST", body: { name: p.name, interval: "monthly", amount: p.amount, currency: CURRENCY } });
  return created.plan_code as string;
}

export async function startCheckout(userId: string, email: string, product: ProductId, origin: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const p = PRODUCTS[product];
  const reference = `em-${product}-${crypto.randomUUID()}`;
  const body: Record<string, unknown> = {
    email, amount: p.amount, currency: CURRENCY, reference,
    callback_url: `${origin}/billing`, metadata: { user_id: userId, product },
  };
  if (p.recurring) body["plan"] = await getPlanCode(product);
  const data = await paystack("transaction/initialize", { method: "POST", body });
  const { error } = await supabaseAdmin.from("payments").insert({
    user_id: userId, product, amount: p.amount, currency: CURRENCY, reference,
    access_code: data.access_code, authorization_url: data.authorization_url,
  });
  if (error) throw new Error(error.message);
  return data.authorization_url as string;
}

/** The single place that decides whether a payment is real and grants credits. */
export async function confirmPayment(reference: string): Promise<{ paid: boolean }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: order } = await supabaseAdmin.from("payments").select("*").eq("reference", reference).maybeSingle();
  if (!order) return { paid: false };
  if (order.status === "paid") return { paid: true };
  const tx = await paystack(`transaction/verify/${encodeURIComponent(reference)}`);
  if (!isPaymentValid(tx, order)) return { paid: false };
  const { data: claimed } = await supabaseAdmin.from("payments").update({ status: "paid" })
    .eq("id", order.id).eq("status", "pending").select("id");
  if (!claimed?.length) return { paid: true };
  const p = PRODUCTS[order.product as ProductId];
  await supabaseAdmin.rpc("change_credits", { _user: order.user_id, _delta: p.credits, _reason: `Purchase: ${p.name}`, _ref: `pay:${reference}` });
  if (p.plan) {
    const renews = new Date(Date.now() + 31 * 864e5).toISOString();
    await supabaseAdmin.from("profiles").update({ plan: p.plan, plan_renews_at: renews }).eq("id", order.user_id);
  }
  return { paid: true };
}

/** Subscription events: re-read from Paystack, then grant monthly credits or end the plan. */
export async function handleSubscriptionEvent(event: string, data: any): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (event === "charge.success" && typeof data?.reference === "string") {
    const { data: known } = await supabaseAdmin.from("payments").select("id").eq("reference", data.reference).maybeSingle();
    if (known) { await confirmPayment(data.reference); return; }
    // Renewal charge: verify it, then match a plan by the verified customer email.
    const tx = await paystack(`transaction/verify/${encodeURIComponent(data.reference)}`);
    const product = (Object.keys(PRODUCTS) as ProductId[]).find((k) => PRODUCTS[k].recurring && tx.plan_object?.name === PRODUCTS[k].name);
    if (!product || !isPaymentValid(tx, { amount: PRODUCTS[product].amount, currency: CURRENCY })) return;
    const { data: prof } = await supabaseAdmin.from("profiles").select("id").eq("email", tx.customer?.email).maybeSingle();
    if (!prof) return;
    await supabaseAdmin.rpc("change_credits", { _user: prof.id, _delta: PRODUCTS[product].credits, _reason: `Renewal: ${PRODUCTS[product].name}`, _ref: `pay:${data.reference}` });
    await supabaseAdmin.from("profiles").update({ plan: PRODUCTS[product].plan!, plan_renews_at: new Date(Date.now() + 31 * 864e5).toISOString() }).eq("id", prof.id);
    return;
  }
  const code = data?.subscription_code;
  if (typeof code !== "string") return;
  const sub = await paystack(`subscription/${encodeURIComponent(code)}`);
  const { data: prof } = await supabaseAdmin.from("profiles").select("id").eq("email", sub.customer?.email).maybeSingle();
  if (!prof) return;
  const active = sub.status === "active" || sub.status === "non-renewing";
  await supabaseAdmin.from("profiles").update({
    paystack_subscription_code: code,
    ...(active ? { plan_renews_at: sub.next_payment_date } : { plan: "free", plan_renews_at: null }),
  }).eq("id", prof.id);
}
