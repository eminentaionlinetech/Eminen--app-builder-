ALTER TABLE public.profiles ADD COLUMN daily_credits integer NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN daily_reset_on date;
ALTER TABLE public.profiles ALTER COLUMN credits SET DEFAULT 0;
ALTER TABLE public.credit_ledger ADD COLUMN daily_delta integer NOT NULL DEFAULT 0;

CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email) VALUES (NEW.id, NEW.email);
  RETURN NEW;
END $$;

-- Refill today's free credits (5, or 15 for admins). No rollover. UTC days.
CREATE OR REPLACE FUNCTION public.refresh_daily_credits(_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE profiles SET
    daily_credits = CASE WHEN public.has_role(_user, 'admin') THEN 15 ELSE 5 END,
    daily_reset_on = (now() AT TIME ZONE 'utc')::date
  WHERE id = _user AND daily_reset_on IS DISTINCT FROM (now() AT TIME ZONE 'utc')::date;
END $$;

-- Spend: daily credits first, then purchased. Returns total left or NULL.
CREATE OR REPLACE FUNCTION public.spend_credits(_user uuid, _cost integer, _reason text, _ref text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d integer; c integer; from_daily integer;
BEGIN
  IF EXISTS (SELECT 1 FROM credit_ledger WHERE ref = _ref) THEN RETURN NULL; END IF;
  PERFORM public.refresh_daily_credits(_user);
  SELECT daily_credits, credits INTO d, c FROM profiles WHERE id = _user FOR UPDATE;
  IF d IS NULL OR d + c < _cost THEN RETURN NULL; END IF;
  from_daily := least(d, _cost);
  UPDATE profiles SET daily_credits = d - from_daily, credits = c - (_cost - from_daily) WHERE id = _user;
  INSERT INTO credit_ledger (user_id, delta, daily_delta, reason, ref) VALUES (_user, -_cost, -from_daily, _reason, _ref);
  RETURN d + c - _cost;
END $$;

-- Refund a spend back into the buckets it came from (daily part only if still the same day).
CREATE OR REPLACE FUNCTION public.refund_credits(_ref text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  SELECT * INTO r FROM credit_ledger WHERE ref = _ref;
  IF r IS NULL OR EXISTS (SELECT 1 FROM credit_ledger WHERE ref = 'refund:' || _ref) THEN RETURN; END IF;
  UPDATE profiles SET
    credits = credits + (-r.delta + r.daily_delta),
    daily_credits = daily_credits + CASE WHEN daily_reset_on = (r.created_at AT TIME ZONE 'utc')::date THEN -r.daily_delta ELSE 0 END
  WHERE id = r.user_id;
  INSERT INTO credit_ledger (user_id, delta, daily_delta, reason, ref) VALUES (r.user_id, -r.delta, -r.daily_delta, 'Refund: generation failed', 'refund:' || _ref);
END $$;

REVOKE EXECUTE ON FUNCTION public.refresh_daily_credits(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.spend_credits(uuid, integer, text, text) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refund_credits(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_daily_credits(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.spend_credits(uuid, integer, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_credits(text) TO service_role;