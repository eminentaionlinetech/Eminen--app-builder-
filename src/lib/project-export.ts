import JSZip from "jszip";

// Called only from a browser effect; generated code is parsed, never executed.
export async function buildProjectZip(name: string, code: string): Promise<Blob> {
  const zip = new JSZip();
  const doc = new DOMParser().parseFromString(code, "text/html");
  const assets = new Map<string, string>();
  let sequence = 0;

  async function saveAsset(source: string, base: string): Promise<string> {
    const url = new URL(source, base);
    if (!["https:", "http:", "data:"].includes(url.protocol)) throw new Error("Unsupported asset URL");
    const cached = assets.get(url.href);
    if (cached) return cached;
    const response = await fetch(url.href, { credentials: "omit" });
    if (!response.ok) throw new Error("An asset could not be downloaded");
    const type = response.headers.get("content-type") ?? "";
    const extension = type.includes("text/css") ? "css" : type.includes("javascript") ? "js"
      : type.includes("image/png") ? "png" : type.includes("image/jpeg") ? "jpg"
      : type.includes("image/svg") ? "svg" : type.includes("image/webp") ? "webp"
      : type.includes("font/woff2") ? "woff2" : "bin";
    const path = `assets/asset-${++sequence}.${extension}`;
    assets.set(url.href, path);
    if (extension === "css") {
      zip.file(path, await rewriteCss(await response.text(), url.href, true));
    } else zip.file(path, await response.arrayBuffer());
    return path;
  }

  async function rewriteCss(css: string, base: string, inAssets: boolean): Promise<string> {
    const matches = [...css.matchAll(/url\(\s*["']?([^"'\)]+)["']?\s*\)|@import\s+["']([^"']+)["']/gi)];
    for (const match of matches) {
      const source = (match[1] ?? match[2])?.trim();
      if (!source || source.startsWith("#")) continue;
      const path = await saveAsset(source, base);
      const local = inAssets ? path.replace(/^assets\//, "") : path;
      css = css.replace(match[0], match[2] ? `@import "${local}"` : `url("${local}")`);
    }
    return css;
  }

  const base = doc.querySelector("base[href]")?.getAttribute("href") ?? window.location.href;
  doc.querySelectorAll("base").forEach((node) => node.remove());
  for (const node of doc.querySelectorAll("[src], [poster], link[rel='stylesheet'][href], link[rel~='icon'][href]")) {
    for (const attribute of ["src", "poster", "href"]) {
      const source = node.getAttribute(attribute);
      if (!source) continue;
      node.setAttribute(attribute, await saveAsset(source, base));
      node.removeAttribute("integrity");
      node.removeAttribute("crossorigin");
    }
  }
  for (const node of doc.querySelectorAll("[srcset]")) {
    const candidates = (node.getAttribute("srcset") ?? "").split(",");
    const local: string[] = [];
    for (const candidate of candidates) {
      const [source, ...descriptor] = candidate.trim().split(/\s+/);
      if (source) local.push([await saveAsset(source, base), ...descriptor].join(" "));
    }
    node.setAttribute("srcset", local.join(", "));
  }
  for (const node of doc.querySelectorAll("[style]")) {
    node.setAttribute("style", await rewriteCss(node.getAttribute("style") ?? "", base, false));
  }
  for (const node of doc.querySelectorAll("style")) {
    const path = `assets/style-${++sequence}.css`;
    zip.file(path, await rewriteCss(node.textContent ?? "", base, true));
    const link = doc.createElement("link");
    link.rel = "stylesheet";
    link.href = path;
    const media = node.getAttribute("media");
    if (media) link.media = media;
    node.replaceWith(link);
  }
  for (const node of doc.querySelectorAll("script:not([src])")) {
    const type = node.getAttribute("type");
    if (type && !["module", "text/javascript", "application/javascript"].includes(type)) continue;
    const path = `assets/script-${++sequence}.js`;
    zip.file(path, node.textContent ?? "");
    node.textContent = "";
    node.setAttribute("src", path);
  }
  zip.folder("assets");
  zip.file("index.html", `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`);
  zip.file("README.md", `# ${name}\n\nBuilt with Eminent App Builder.\n\n## Run locally\nExtract the ZIP. Serve this folder with any static web server (for example, run \`python3 -m http.server 8000\` and open http://localhost:8000).\n\n## Host elsewhere\nUpload index.html and the entire assets folder together to a static host such as Netlify, Vercel, or GitHub Pages. Set the publish/output folder to this extracted folder; no build command is needed. Keep asset paths unchanged.\n\nImages, styles, and scripts referenced by the HTML and CSS are included. External APIs, dynamically loaded libraries, and links may still need internet access and their own configuration. This export does not include Eminent accounts, credits, or server services.\n`);
  return zip.generateAsync({ type: "blob", mimeType: "application/zip" });
}

export function downloadProjectZip(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${name.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase() || "project"}.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}