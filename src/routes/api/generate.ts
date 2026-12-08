import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { GENERATION_COST, extractHtml } from "@/lib/builder";

const Body = z.object({ projectId: z.string().uuid(), prompt: z.string().trim().min(3).max(4000) });

const SYSTEM = `You are Eminent, an expert web developer. Build exactly what the user asks as ONE self-contained HTML document.
Rules: inline all CSS and JavaScript; you may load Tailwind from https://cdn.tailwindcss.com and fonts/icons from public CDNs; no build step, no server, no external API keys; use localStorage for any data; make it responsive, polished and accessible.
Reply with a one-sentence summary, then the full document in a single \`\`\`html code block.`;

export const Route = createFileRoute("/api/generate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("authorization")?.replace("Bearer ", "");
        if (!token) return Response.json({ error: "Please sign in" }, { status: 401 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: u } = await supabaseAdmin.auth.getUser(token);
        if (!u.user) return Response.json({ error: "Please sign in" }, { status: 401 });
        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Prompt must be 3–4000 characters" }, { status: 400 });
        const { projectId, prompt } = parsed.data;
        const userId = u.user.id;

        const { data: project } = await supabaseAdmin.from("projects").select("id, user_id").eq("id", projectId).maybeSingle();
        if (!project || project.user_id !== userId) return Response.json({ error: "Project not found" }, { status: 404 });
        const { data: last } = await supabaseAdmin.from("project_versions").select("code").eq("project_id", projectId).order("created_at", { ascending: false }).limit(1).maybeSingle();

        const chargeRef = `gen:${crypto.randomUUID()}`;
        const { data: balance } = await supabaseAdmin.rpc("change_credits", { _user: userId, _delta: -GENERATION_COST, _reason: "Generation", _ref: chargeRef });
        if (balance === null) return Response.json({ error: "Not enough credits. Top up to keep building." }, { status: 402 });

        const refund = () => supabaseAdmin.rpc("change_credits", { _user: userId, _delta: GENERATION_COST, _reason: "Refund: generation failed", _ref: `refund:${chargeRef}` });
        const userText = last?.code
          ? `Here is the current app:\n\`\`\`html\n${last.code}\n\`\`\`\nApply this change and return the full updated document: ${prompt}`
          : prompt;

        const { streamResponse } = await import("@lovable.dev/ai-gateway");
        const enc = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            let text = "";
            try {
              const events = await streamResponse({ model: "openai/gpt-6-astra", instructions: SYSTEM, input: [{ role: "user", content: userText }] });
              for await (const ev of events) {
                if (ev.type === "response.output_text.delta") {
                  text += ev.delta;
                  controller.enqueue(enc.encode(ev.delta));
                }
              }
              const code = extractHtml(text);
              if (!code) throw new Error("The AI didn't return a web page");
              const summary = text.split("```")[0]?.trim().slice(0, 300) || null;
              await supabaseAdmin.from("project_versions").insert({ project_id: projectId, user_id: userId, prompt, code, summary });
              await supabaseAdmin.from("projects").update({ updated_at: new Date().toISOString() }).eq("id", projectId);
              controller.enqueue(enc.encode("\n\u0000DONE"));
            } catch (e) {
              console.error("generate failed", e);
              await refund();
              controller.enqueue(enc.encode("\n\u0000ERROR Generation failed, your credit was refunded."));
            }
            controller.close();
          },
        });
        return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
      },
    },
  },
});
