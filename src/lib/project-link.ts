const PUBLIC_ORIGIN = "https://prompt-to-published-74.lovable.app";

export function publicProjectUrl(browserOrigin: string, slug: string): string {
  const url = new URL(browserOrigin);
  const host = url.hostname.toLowerCase();
  const firstLabel = host.split(".")[0] ?? "";
  const preview = host === "localhost" || host === "127.0.0.1"
    || /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(firstLabel)
    || /^live--/.test(firstLabel) || /^project--.*-dev$/.test(firstLabel)
    || host.endsWith(".lovableproject.com") || host.endsWith(".lovableproject-dev.com");
  return new URL(`/p/${encodeURIComponent(slug)}`, preview ? PUBLIC_ORIGIN : url.origin).href;
}