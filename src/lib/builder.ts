// Client-safe shared rules for Eminent App Builder.
export const GENERATION_COST = 1;

export type ProductId = "pro" | "scale" | "topup50";
export const PRODUCTS: Record<ProductId, { name: string; amount: number; credits: number; recurring: boolean; plan?: "pro" | "scale" }> = {
  pro: { name: "Eminent Pro", amount: 2000, credits: 200, recurring: true, plan: "pro" },
  scale: { name: "Eminent Scale", amount: 5000, credits: 600, recurring: true, plan: "scale" },
  topup50: { name: "50 credits", amount: 1000, credits: 50, recurring: false },
};
export const CURRENCY = "USD";

/** Pull a full HTML document out of the model's reply. */
export function extractHtml(text: string): string | null {
  const fenced = text.match(/```(?:html)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? text).trim();
  const start = body.search(/<!doctype html|<html/i);
  if (start === -1) return null;
  const end = body.toLowerCase().lastIndexOf("</html>");
  return end === -1 ? body.slice(start) : body.slice(start, end + 7);
}

/** A Paystack transaction pays an order only on success with the exact amount and currency. */
export function isPaymentValid(
  tx: { status: string; amount: number; currency: string },
  order: { amount: number; currency: string },
): boolean {
  return tx.status === "success" && tx.amount === order.amount && tx.currency.toUpperCase() === order.currency.toUpperCase();
}
