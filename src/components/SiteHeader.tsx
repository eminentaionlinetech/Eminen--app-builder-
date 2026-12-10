import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Coins, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { getAccount } from "@/lib/app.functions";

export function SiteHeader() {
  const { session } = useSession();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const fetchAccount = useServerFn(getAccount);
  const account = useQuery({ queryKey: ["account"], queryFn: () => fetchAccount(), enabled: !!session });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <Link to="/" className="flex shrink-0 items-center gap-2 font-display font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-gradient-brand glow"><Sparkles className="h-4 w-4 text-primary-foreground" /></span>
          <span className="hidden sm:inline">Eminent</span>
        </Link>
        <nav className="flex min-w-0 items-center gap-1 sm:gap-2">
          <Button asChild variant="ghost" size="sm"><Link to="/pricing">Pricing</Link></Button>
          {session ? (
            <>
              <Button asChild variant="ghost" size="sm"><Link to="/dashboard">Projects</Link></Button>
              {account.data?.isAdmin && <Button asChild variant="ghost" size="sm"><Link to="/admin">Admin</Link></Button>}
              <Link to="/billing" className="flex items-center gap-1 rounded-full border border-border px-3 py-1 text-sm" aria-label="Credits">
                <Coins className="h-4 w-4 text-accent" />
                <span data-testid="credit-balance">{account.data?.total ?? "…"}</span>
              </Link>
              <Button variant="outline" size="sm" onClick={signOut}>Log out</Button>
            </>
          ) : (
            <Button asChild size="sm"><Link to="/auth">Sign in</Link></Button>
          )}
        </nav>
      </div>
    </header>
  );
}
