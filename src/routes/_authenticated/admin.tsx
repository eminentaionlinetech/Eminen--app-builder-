import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListUsers } from "@/lib/app.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — Eminent" }, { name: "description", content: "Eminent account and project administration." }, { property: "og:title", content: "Admin — Eminent" }, { property: "og:description", content: "Eminent account and project administration." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

function AdminPage() {
  const list = useServerFn(adminListUsers);
  const users = useQuery({ queryKey: ["admin-users"], queryFn: () => list(), retry: false });
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 font-display text-3xl font-bold">Admin</h1>
      {users.isError && <p className="text-destructive">Admins only.</p>}
      {users.isLoading && <p className="text-muted-foreground">Loading…</p>}
      <div className="space-y-3">
        {users.data?.map((u) => (
          <div key={u.id} className="rounded-xl border border-border bg-card p-4" data-testid="admin-user">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:items-center sm:justify-between">
              <p className="min-w-0 truncate font-medium">{u.email}{u.admin && <span className="ml-2 rounded-full bg-primary/20 px-2 text-xs text-primary">admin</span>}</p>
              <p className="shrink-0 text-sm text-muted-foreground">{u.daily ?? "—"} daily · {u.purchased} purchased · {u.plan}</p>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {u.projects.length ? u.projects.map((p) => p.name + (p.published ? " (published)" : "")).join(", ") : "No projects"}
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
