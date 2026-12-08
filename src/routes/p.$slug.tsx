import { createFileRoute, notFound } from "@tanstack/react-router";
import { SandboxPreview } from "@/components/SandboxPreview";
import { getPublished } from "@/lib/app.functions";

export const Route = createFileRoute("/p/$slug")({
  loader: async ({ params }) => {
    const r = await getPublished({ data: { slug: params.slug } });
    if (!r) throw notFound();
    return r;
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [{ title: `${loaderData.name} — made with Eminent` }, { name: "description", content: `${loaderData.name}, built with Eminent App Builder.` },
         { property: "og:title", content: loaderData.name }, { property: "og:description", content: "Built with Eminent App Builder." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }]
      : [{ title: "Not found — Eminent" }, { name: "robots", content: "noindex" }],
  }),
  notFoundComponent: () => <p className="p-10 text-center">This app isn't published.</p>,
  errorComponent: () => <p className="p-10 text-center">This app didn't load.</p>,
  component: Published,
});

function Published() {
  const { name, code } = Route.useLoaderData();
  return <div className="h-[calc(100dvh-3.5rem)]"><SandboxPreview code={code} title={name} /></div>;
}
