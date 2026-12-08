import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PRODUCTS, type ProductId } from "./builder";

export const getAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: profile }, { data: ledger }] = await Promise.all([
      supabase.from("profiles").select("credits, plan, plan_renews_at, email").eq("id", userId).maybeSingle(),
      supabase.from("credit_ledger").select("id, delta, reason, created_at").order("created_at", { ascending: false }).limit(50),
    ]);
    return { profile: profile ?? { credits: 0, plan: "free", plan_renews_at: null, email: null }, ledger: ledger ?? [] };
  });

export const listProjects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("projects").select("id, name, slug, published, updated_at").order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data;
  });

export const createProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ name: z.string().trim().min(1).max(80) }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: row, error } = await context.supabase.from("projects").insert({ name: data.name, user_id: context.userId }).select("id").single();
    if (error) throw new Error(error.message);
    return row;
  });

export const getProject = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: project } = await context.supabase.from("projects").select("*").eq("id", data.id).maybeSingle();
    if (!project) return null;
    const { data: versions } = await context.supabase.from("project_versions").select("id, prompt, code, summary, created_at").eq("project_id", data.id).order("created_at");
    return { project, versions: versions ?? [] };
  });

export const updateProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(80).optional(), published: z.boolean().optional() }).parse(d))
  .handler(async ({ context, data }) => {
    const patch: { name?: string; published?: boolean; updated_at: string } = { updated_at: new Date().toISOString() };
    if (data.name !== undefined) patch.name = data.name;
    if (data.published !== undefined) patch.published = data.published;
    const { error } = await context.supabase.from("projects").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("projects").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getPublished = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ slug: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data }) => {
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!);
    const { data: rows } = await sb.rpc("get_published_project", { _slug: data.slug });
    const row = rows?.[0];
    return row ? { name: row.name, code: row.code } : null;
  });

export const startCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ product: z.enum(Object.keys(PRODUCTS) as [ProductId, ...ProductId[]]), origin: z.string().url() }).parse(d))
  .handler(async ({ context, data }) => {
    const email = context.claims["email"];
    if (typeof email !== "string") throw new Error("Your account has no email");
    const { returnOrigin } = await import("./origin.server");
    const { startCheckout: start } = await import("./paystack.server");
    try {
      return { url: await start(context.userId, email, data.product, returnOrigin(data.origin)), error: null };
    } catch (e) {
      return { url: null, error: e instanceof Error ? e.message : "Payment could not start" };
    }
  });

export const verifyPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ reference: z.string().min(4).max(120) }).parse(d))
  .handler(async ({ data }) => {
    const { confirmPayment } = await import("./paystack.server");
    try { return await confirmPayment(data.reference); } catch { return { paid: false }; }
  });
