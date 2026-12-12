import { useHydrated } from "@tanstack/react-router";
import { Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { publicProjectUrl } from "@/lib/project-link";

export function PublishedProjectLink({ slug, name }: { slug: string; name: string }) {
  const hydrated = useHydrated();
  const url = publicProjectUrl(hydrated ? window.location.origin : "http://localhost", slug);

  async function copy() {
    try { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    catch { toast.error("Couldn't copy. Select the link to copy it."); }
  }

  async function share() {
    if (!navigator.share) { await copy(); return; }
    try { await navigator.share({ title: name, url }); }
    catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy();
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
      <a href={url} target="_blank" rel="noopener noreferrer" className="min-w-0 basis-full break-all text-sm text-primary underline sm:flex-1 sm:basis-0" aria-label="Public project link">{url}</a>
      <div className="flex shrink-0 gap-1">
        <Button size="sm" variant="outline" onClick={copy}><Copy />Copy</Button>
        <Button size="sm" variant="outline" onClick={share}><Share2 />Share</Button>
      </div>
    </div>
  );
}