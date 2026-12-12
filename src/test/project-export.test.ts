import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";
import { buildProjectZip } from "@/lib/project-export";
import { publicProjectUrl } from "@/lib/project-link";

describe("project links", () => {
  it("never shares the login-gated preview origin", () => {
    expect(publicProjectUrl("https://id-preview--25f9b24a-e1e5-4c1e-bd9a-24bbb088f042.lovable.app", "todo"))
      .toBe("https://prompt-to-published-74.lovable.app/p/todo");
  });
  it("uses the public host on a deployed app", () => {
    expect(publicProjectUrl("https://eminent.example", "todo")).toBe("https://eminent.example/p/todo");
  });
});

describe("project export", () => {
  it("includes index.html, executable assets, and hosting instructions", async () => {
    const blob = await buildProjectZip("Todo", '<html><head><style>body{margin:0}</style></head><body><script>document.title="Todo";</script></body></html>');
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => { if (reader.result instanceof ArrayBuffer) resolve(reader.result); else reject(new Error("No ZIP")); };
      reader.onerror = reject;
      reader.readAsArrayBuffer(blob);
    });
    const zip = await JSZip.loadAsync(buffer);
    expect(await zip.file("index.html")?.async("string")).toContain('src="assets/script-2.js"');
    expect(await zip.file("assets/script-2.js")?.async("string")).toBe('document.title="Todo";');
    expect(await zip.file("assets/style-1.css")?.async("string")).toBe('body{margin:0}');
    expect(zip.file("README.md")).not.toBeNull();
  });
  it("refuses an incomplete ZIP when a required asset cannot be fetched", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    try { await expect(buildProjectZip("Todo", '<html><body><img src="https://example.com/missing.png"></body></html>')).rejects.toThrow("An asset could not be downloaded"); }
    finally { vi.unstubAllGlobals(); }
  });
});