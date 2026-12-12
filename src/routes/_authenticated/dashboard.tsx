import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { Globe, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createProject, deleteProject, listProjects, updateProject } from "@/lib/app.functions";

const projectsQuery = (fn: () => ReturnType<typeof listProjects>) => queryOptions({ queryKey: ["projects"], queryFn: fn });

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Your projects — Eminent" }, { name: "description", content: "Your saved Eminent projects." }, { property: "og:title", content: "Your projects — Eminent" }, { property: "og:description", content: "Your saved Eminent projects." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQuery(() => listProjects())),
  component: Dashboard,
});

function Dashboard() {
  const list = useServerFn(listProjects);
  const { data: projects } = useSuspenseQuery(projectsQuery(() => list()));
  const qc = useQueryClient();
  const navigate = useNavigate();
  const create = useServerFn(createProject);
  const update = useServerFn(updateProject);
  const remove = useServerFn(deleteProject);
  const [name, setName] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["projects"] });

  const createM = useMutation({
    mutationFn: (n: string) => create({ data: { name: n } }),
    onSuccess: (row) => { refresh(); navigate({ to: "/projects/$id", params: { id: row.id } }); },
    onError: () => toast.error("Couldn't create the project"),
  });
  const renameM = useMutation({ mutationFn: (v: { id: string; name: string }) => update({ data: v }), onSuccess: refresh });
  const deleteM = useMutation({ mutationFn: (id: string) => remove({ data: { id } }), onSuccess: () => { refresh(); toast.success("Project deleted"); } });

  function submit(e: FormEvent) { e.preventDefault(); createM.mutate(name.trim() || "Untitled project"); }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold">Your projects</h1>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Input placeholder="New project name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        <Button type="submit" disabled={createM.isPending} className="glow"><Plus /> New project</Button>
      </form>
      {projects.length === 0 ? (
        <p className="mt-10 text-center text-muted-foreground">No projects yet. Create one to start building.</p>
      ) : (
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {projects.map((p) => (
            <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border bg-card p-4">
              <Link to="/projects/$id" params={{ id: p.id }} className="min-w-0">
                <p className="truncate font-medium">{p.name}</p>
                <p className="text-xs text-muted-foreground">{p.published ? <span className="inline-flex items-center gap-1 text-accent"><Globe className="h-3 w-3" /> Published</span> : "Draft"} · {new Date(p.updated_at).toLocaleDateString()}</p>
              </Link>
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" aria-label="Rename" onClick={() => { const n = prompt("Rename project", p.name)?.trim(); if (n) renameM.mutate({ id: p.id, name: n }); }}><Pencil /></Button>
                <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => { if (confirm(`Delete "${p.name}"?`)) deleteM.mutate(p.id); }}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
