import { describe, expect, it } from "vitest";
import { extractHtml, isPaymentValid, PRODUCTS } from "@/lib/builder";

describe("payment verification", () => {
  const order = { amount: 1000, currency: "USD" };
  it("accepts a successful exact payment", () => {
    expect(isPaymentValid({ status: "success", amount: 1000, currency: "USD" }, order)).toBe(true);
  });
  it("rejects a smaller amount", () => {
    expect(isPaymentValid({ status: "success", amount: 999, currency: "USD" }, order)).toBe(false);
  });
  it("rejects another currency", () => {
    expect(isPaymentValid({ status: "success", amount: 1000, currency: "NGN" }, order)).toBe(false);
  });
  it("rejects an abandoned payment", () => {
    expect(isPaymentValid({ status: "abandoned", amount: 1000, currency: "USD" }, order)).toBe(false);
  });
});

describe("prices", () => {
  it("match the agreed prices in cents", () => {
    expect(PRODUCTS.pro.amount).toBe(2000);
    expect(PRODUCTS.scale.amount).toBe(5000);
    expect(PRODUCTS.topup50.amount).toBe(1000);
    expect(PRODUCTS.topup50.credits).toBe(50);
  });
});

describe("extractHtml", () => {
  it("reads a fenced document", () => {
    expect(extractHtml("Here:\n```html\n<!DOCTYPE html><html><body>x</body></html>\n```")).toBe(
      "<!DOCTYPE html><html><body>x</body></html>",
    );
  });
  it("returns null without html", () => {
    expect(extractHtml("sorry")).toBeNull();
  });
});
