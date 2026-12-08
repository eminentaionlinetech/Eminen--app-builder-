import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Code2, Download, Globe, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Eminent App Builder — prompt to working web app" },
      { name: "description", content: "Describe a website or web app and get a working one with live preview, edits, download and publishing." },
      { property: "og:title", content: "Eminent App Builder" },
      { property: "og:description", content: "Describe a website or web app and get a working one in seconds." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  { icon: Wand2, title: "Prompt to app", text: "Describe it in plain words. Get a working page in seconds." },
  { icon: Code2, title: "Edit by chatting", text: "Ask for changes and every version is saved." },
  { icon: Download, title: "Download the code", text: "Take your project anywhere as a ZIP." },
  { icon: Globe, title: "Publish in one click", text: "Share a public link to your app." },
];

function Index() {
  return (
    <main className="bg-aurora">
      <section className="mx-auto max-w-4xl px-4 pb-16 pt-20 text-center sm:pt-28">
        <p className="mx-auto mb-5 w-fit rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">10 free credits when you sign up</p>
        <h1 className="font-display text-4xl font-bold tracking-tight sm:text-6xl">
          Turn a prompt into a <span className="text-gradient-brand">working web app</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-muted-foreground sm:text-lg">
          Eminent writes the code, shows it running live, and lets you refine it with follow-up prompts.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="glow"><Link to="/dashboard">Start building <ArrowRight /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/pricing">See pricing</Link></Button>
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl gap-4 px-4 pb-24 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <div key={f.title} className="rounded-xl border border-border bg-card p-5">
            <f.icon className="mb-3 h-5 w-5 text-primary" />
            <h2 className="font-display font-semibold">{f.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
