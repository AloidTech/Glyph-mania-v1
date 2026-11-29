-- Extensible per-effect attributes (BYPASS_ARMOR, PUSH_PULL, ...) stored as a typed JSON array.
ALTER TABLE public.effects
  ADD COLUMN IF NOT EXISTS attributes jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.effects
  ADD CONSTRAINT effects_attributes_is_array CHECK (jsonb_typeof(attributes) = 'array');
