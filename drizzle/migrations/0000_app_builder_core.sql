CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  credits integer NOT NULL DEFAULT 10 CHECK (credits >= 0),
  plan text NOT NULL DEFAULT 'free',
  plan_renews_at timestamptz,
  paystack_subscription_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());

CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL DEFAULT 'Untitled project',
  slug text NOT NULL UNIQUE DEFAULT substr(md5(random()::text), 1, 10),
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT ALL ON public.projects TO service_role;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own projects" ON public.projects FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.project_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  prompt text NOT NULL,
  code text NOT NULL,
  summary text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.project_versions TO authenticated;
GRANT ALL ON public.project_versions TO service_role;
ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own versions" ON public.project_versions FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  delta integer NOT NULL,
  reason text NOT NULL,
  ref text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.credit_ledger TO authenticated;
GRANT ALL ON public.credit_ledger TO service_role;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own ledger" ON public.credit_ledger FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  product text NOT NULL,
  amount integer NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  reference text NOT NULL UNIQUE,
  access_code text,
  authorization_url text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own payments" ON public.payments FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email) VALUES (NEW.id, NEW.email);
  INSERT INTO public.credit_ledger (user_id, delta, reason) VALUES (NEW.id, 10, 'Welcome credits');
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Atomic credit change; returns new balance or NULL if insufficient / duplicate ref.
CREATE OR REPLACE FUNCTION public.change_credits(_user uuid, _delta integer, _reason text, _ref text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bal integer;
BEGIN
  IF _ref IS NOT NULL AND EXISTS (SELECT 1 FROM credit_ledger WHERE ref = _ref) THEN RETURN NULL; END IF;
  UPDATE profiles SET credits = credits + _delta WHERE id = _user AND credits + _delta >= 0 RETURNING credits INTO bal;
  IF bal IS NULL THEN RETURN NULL; END IF;
  INSERT INTO credit_ledger (user_id, delta, reason, ref) VALUES (_user, _delta, _reason, _ref);
  RETURN bal;
END $$;
REVOKE EXECUTE ON FUNCTION public.change_credits(uuid, integer, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_credits(uuid, integer, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_published_project(_slug text)
RETURNS TABLE(name text, code text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.name, v.code FROM projects p
  JOIN LATERAL (SELECT code FROM project_versions WHERE project_id = p.id ORDER BY created_at DESC LIMIT 1) v ON true
  WHERE p.slug = _slug AND p.published
$$;
GRANT EXECUTE ON FUNCTION public.get_published_project(text) TO anon, authenticated;