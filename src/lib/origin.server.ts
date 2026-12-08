const PUBLISHED_URL = "https://project--25f9b24a-e1e5-4c1e-bd9a-24bbb088f042.lovable.app";
const APP_HOSTS: string[] = [];

export function returnOrigin(browserOrigin: string): string {
  if (!URL.canParse(browserOrigin)) return PUBLISHED_URL;
  const { protocol, hostname, origin } = new URL(browserOrigin);
  if (hostname === "localhost") return origin;
  const projectId = process.env["__LOVABLE_PROJECT_ID"] ?? "";
  const publishedHost = new URL(PUBLISHED_URL).hostname;
  const appDomain = publishedHost.split(".").slice(1).join(".").replaceAll(".", "\\.");
  const previewHost = new RegExp(`^id-preview(-[a-z0-9]+)?--${projectId}(\\.[a-z0-9-]+)?\\.${appDomain}$`);
  const own = (projectId !== "" && previewHost.test(hostname)) || hostname === publishedHost || APP_HOSTS.includes(hostname);
  return protocol === "https:" && own ? origin : PUBLISHED_URL;
}
