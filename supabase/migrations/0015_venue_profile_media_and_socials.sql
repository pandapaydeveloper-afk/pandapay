-- 0015_venue_profile_media_and_socials.sql
-- Perfil completo del boliche: galería multimedia (hasta 10 fotos), 1 video de presentación y redes sociales.

ALTER TABLE public.venues
  ADD COLUMN IF NOT EXISTS gallery_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS promo_video_url text,
  ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.venues
  DROP CONSTRAINT IF EXISTS venues_gallery_urls_valid_chk,
  ADD CONSTRAINT venues_gallery_urls_valid_chk
    CHECK (
      jsonb_typeof(gallery_urls) = 'array'
      AND jsonb_array_length(gallery_urls) <= 10
    );

ALTER TABLE public.venues
  DROP CONSTRAINT IF EXISTS venues_social_links_object_chk,
  ADD CONSTRAINT venues_social_links_object_chk
    CHECK (jsonb_typeof(social_links) = 'object');
