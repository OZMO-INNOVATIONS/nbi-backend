-- ============================================================================
-- Supabase Row Level Security (RLS) & Storage Bucket Configuration
-- ============================================================================
-- Access Model:
--   All client traffic flows through the NestJS backend using authenticated
--   server-side Prisma connections and Supabase Storage service-role calls.
--   Therefore, anonymous / public PostgREST access via SUPABASE_ANON_KEY must
--   be strictly denied by enabling RLS on every table without permissive anon
--   policies.
-- ============================================================================

DO $$
DECLARE
  tbl RECORD;
BEGIN
  FOR tbl IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT LIKE '_prisma_%'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);
  END LOOP;
END $$;

-- Explicitly revoke default public/anon table privileges so anonymous Supabase REST
-- clients cannot read or mutate application tables directly.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- Storage Buckets (run once in Supabase SQL Editor if buckets do not exist)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'nbi-public',
    'nbi-public',
    true,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml']
  ),
  (
    'nbi-private',
    'nbi-private',
    false,
    10485760,
    ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp']
  )
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: deny direct anonymous uploads/deletes; backend issues signed URLs
-- or uploads via service role key. Public read allowed only on nbi-public bucket.
DROP POLICY IF EXISTS "Public read on nbi-public" ON storage.objects;
CREATE POLICY "Public read on nbi-public"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'nbi-public');
