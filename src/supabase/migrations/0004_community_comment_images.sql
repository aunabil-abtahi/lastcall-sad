-- LastCall migration 0004: Add optional image_url to community_comments
ALTER TABLE public.community_comments
  ADD COLUMN IF NOT EXISTS image_url TEXT NULL;
