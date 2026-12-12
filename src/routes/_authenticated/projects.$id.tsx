import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Download, ExternalLink, Globe, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SandboxPreview } from "@/components/SandboxPreview";
import { PublishedProjectLink } from "@/components/PublishedProjectLink";
import { buildProjectZip, downloadProjectZip } from "@/lib/project-export";
import { supabase } from "@/integrations/supabase/client";
import { getProject, updateProject } from "@/lib/app.functions";

const projectQuery = (id: string, fn: (id: string) => ReturnType<typeof getProject>) =>
  queryOptions({ queryKey: ["project", id], queryFn: async () => { const r = await fn(id); if (!r) throw notFound(); return r; } });

export const Route = createFileRoute("/_authenticated/projects/$id")({
  head: () => ({ meta: [{ title: "Builder — Eminent" }, { name: "description", content: "Build your app with prompts." }, { property: "og:title", content: "Builder — Eminent" }, { property: "og:description", content: "Build, preview, publish, and download your project." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(projectQuery(params.id, (id) => getProject({ data: { id } }))),
  notFoundComponent: () => <p className="p-10 text-center">Project not found. <Link to="/dashboard" className="underline">Back to projects</Link></p>,
  errorComponent: () => <p className="p-10 text-center">This project didn't load. <Link to="/dashboard" className="underline">Back to projects</Link></p>,
  component: Builder,
});

function Builder() {
  const { id } = Route.useParams();
  const fetchProject = useServerFn(getProject);
  const { data } = useSuspenseQuery(projectQuery(id, (pid) => fetchProject({ data: { id: pid } })));
  const update = useServerFn(updateProject);
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState("");
  const [streaming, setStreaming] = useState<string | null>(null);
  const [tab, setTab] = useState<"chat" | "preview">("chat");
  const chatEnd = useRef<HTMLDivElement>(null);
  const { project, versions } = data;
  const latest = versions.at(-1);
  const [exportFile, setExportFile] = useState<{ code: string; name: string; blob: Blob } | null>(null);
  const [exportError, setExportError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setExportFile(null);
    setExportError(false);
    if (latest) {
      buildProjectZip(project.name, latest.code).then((blob) => {
        if (!cancelled) setExportFile({ code: latest.code, name: project.name, blob });
      }).catch(() => { if (!cancelled) setExportError(true); });
    }
    return () => { cancelled = true; };
  }, [latest?.code, project.name]);

  useEffect(() => { chatEnd.current?.scrollIntoView({ block: "end" }); }, [versions.length, streaming]);

  const publishM = useMutation({
    mutationFn: (published: boolean) => update({ data: { id, published } }),
    onSuccess: (_r, published) => { qc.invalidateQueries({ queryKey: ["project", id] }); qc.invalidateQueries({ queryKey: ["projects"] }); toast.success(published ? "Published!" : "Unpublished"); },
    onError: () => toast.error("Couldn't update publishing. Please try again."),
  });

  async function generate(e: FormEvent) {
    e.preventDefault();
    const text = prompt.trim();
    if (text.length < 3 || streaming !== null) return;
    setStreaming("");
    const { data: s } = await supabase.auth.getSession();
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token ?? ""}` },
      body: JSON.stringify({ projectId: id, prompt: text }),
    });
    if (!res.ok || !res.body) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(err.error ?? "Generation failed");
      setStreaming(null);
      return;
    }
    setPrompt("");
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let all = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      all += dec.decode(value, { stream: true });
      setStreaming(all);
    }
    const marker = all.lastIndexOf("\u0000");
    const tail = marker >= 0 ? all.slice(marker + 1) : "";
    if (tail.startsWith("ERROR")) toast.error(tail.slice(6));
    else { toast.success("Your app is ready"); setTab("preview"); }
    await Promise.all([qc.invalidateQueries({ queryKey: ["project", id] }), qc.invalidateQueries({ queryKey: ["account"] })]);
    setStreaming(null);
  }

  function download() {
    if (!exportFile || exportFile.code !== latest?.code || exportFile.name !== project.name) return;
    downloadProjectZip(exportFile.blob, project.name);
  }

  const chat = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {versions.length === 0 && streaming === null && (
          <p className="text-sm text-muted-foreground">Describe what you want to build, e.g. "A landing page for a coffee shop with a menu and contact form". Each prompt uses 1 credit.</p>
        )}
        {versions.map((v) => (
          <div key={v.id} className="space-y-2">
            <p className="ml-auto w-fit max-w-[90%] rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground">{v.prompt}</p>
            <p className="w-fit max-w-[90%] rounded-xl bg-secondary px-3 py-2 text-sm">{v.summary || "Done."}</p>
          </div>
        ))}
        {streaming !== null && (
          <div className="flex items-center gap-2 rounded-xl bg-secondary px-3 py-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Writing code… {Math.round(streaming.length / 1000)}k characters
          </div>
        )}
        <div ref={chatEnd} />
      </div>
      <form onSubmit={generate} className="border-t border-border p-3">
        <div className="relative">
          <Textarea
            aria-label="Prompt"
            placeholder={versions.length ? "Ask for a change…" : "Describe your app…"}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
            maxLength={4000}
            className="min-h-24 pr-12"
          />
          <Button type="submit" size="icon" aria-label="Generate" disabled={streaming !== null || prompt.trim().length < 3} className="absolute bottom-2 right-2 glow"><ArrowUp /></Button>
        </div>
      </form>
    </div>
  );

  const preview = latest ? <SandboxPreview code={latest.code} title={`${project.name} preview`} /> : (
    <div className="grid h-full place-items-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">Your live preview appears here</div>
  );

  return (
    <main className="flex h-[calc(100dvh-3.5rem)] flex-col">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-4 py-2">
        <h1 className="truncate font-display font-semibold">{project.name}</h1>
        <div className="flex shrink-0 gap-1">
          <Button size="sm" variant="outline" aria-label="Download ZIP" title={exportError ? "An asset couldn't be downloaded. Reload to retry." : exportFile ? "Download ZIP" : "Preparing ZIP…"} onClick={download} disabled={!exportFile || exportFile.code !== latest?.code || exportFile.name !== project.name}><Download /><span className="hidden sm:inline">Download</span></Button>
          {project.published && (
            <Button size="sm" variant="ghost" asChild><Link to="/p/$slug" params={{ slug: project.slug }} target="_blank"><ExternalLink /><span className="hidden sm:inline">Open</span></Link></Button>
          )}
          <Button size="sm" disabled={!latest || publishM.isPending} onClick={() => publishM.mutate(!project.published)}>
            <Globe />{project.published ? "Unpublish" : "Publish"}
          </Button>
        </div>
      </div>
      {project.published && <PublishedProjectLink slug={project.slug} name={project.name} />}
      {exportError && <p role="alert" className="px-4 py-2 text-sm text-destructive">An asset couldn't be downloaded. Reload to retry the ZIP.</p>}
      <div className="md:hidden px-4 pt-2">
        <Tabs value={tab} onValueChange={(v) => setTab(v as "chat" | "preview")}>
          <TabsList className="w-full"><TabsTrigger value="chat" className="flex-1">Chat</TabsTrigger><TabsTrigger value="preview" className="flex-1">Preview</TabsTrigger></TabsList>
        </Tabs>
      </div>
      <div className="grid min-h-0 flex-1 md:grid-cols-[380px_minmax(0,1fr)]">
        <section className={`${tab === "chat" ? "flex" : "hidden"} min-h-0 flex-col border-border md:flex md:border-r`}>{chat}</section>
        <section className={`${tab === "preview" ? "block" : "hidden"} min-h-0 p-3 md:block`}>{preview}</section>
      </div>
    </main>
  );
}
