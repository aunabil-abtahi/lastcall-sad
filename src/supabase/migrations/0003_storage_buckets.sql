-- ============================================================================
-- LastCall Marketplace — Supabase Storage Buckets
-- Migration: 0003_storage_buckets.sql
-- Buckets:
--   1. public-media     (public = true,  5 MB limit, images only)
--   2. private-evidence (public = false, 10 MB limit, images + PDF, NFR-PRIV-01)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    (
        'public-media',
        'public-media',
        TRUE,
        5242880, -- 5 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']::TEXT[]
    ),
    (
        'private-evidence',
        'private-evidence',
        FALSE,
        10485760, -- 10 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::TEXT[]
    )
ON CONFLICT (id) DO UPDATE
SET
    name = EXCLUDED.name,
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access ONLY for public-media; private-evidence remains strictly
-- server-only (service_role signed URLs for authorized admins/sellers per NFR-PRIV-01).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'storage'
          AND tablename = 'objects'
          AND policyname = 'LastCall public-media read'
    ) THEN
        CREATE POLICY "LastCall public-media read"
            ON storage.objects
            FOR SELECT
            TO anon, authenticated
            USING (bucket_id = 'public-media');
    END IF;
END $$;
