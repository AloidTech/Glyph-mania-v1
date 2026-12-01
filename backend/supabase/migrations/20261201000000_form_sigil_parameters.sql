-- ==============================================================================
-- GLYPH MANIA - MIGRATION: Form Sigil Phenomenon Parameters
-- Moves all FormSigilData geometry, multipliers, and lifetime into `sigils`.
-- ==============================================================================

ALTER TABLE public.sigils
  ADD COLUMN IF NOT EXISTS shape_type TEXT,
  ADD COLUMN IF NOT EXISTS radius_tiles NUMERIC(6,3),
  ADD COLUMN IF NOT EXISTS penetration_count INT,
  ADD COLUMN IF NOT EXISTS hit_damage_multiplier NUMERIC(6,3),
  ADD COLUMN IF NOT EXISTS tick_damage_multiplier NUMERIC(6,3),
  ADD COLUMN IF NOT EXISTS interval_multiplier NUMERIC(6,3),
  ADD COLUMN IF NOT EXISTS duration_multiplier NUMERIC(6,3),
  ADD COLUMN IF NOT EXISTS initial_speed_multiplier NUMERIC(6,3),
  ADD COLUMN IF NOT EXISTS acceleration_multiplier NUMERIC(6,3),
  ADD COLUMN IF NOT EXISTS max_speed_multiplier NUMERIC(6,3),
  ADD COLUMN IF NOT EXISTS base_lifetime_seconds NUMERIC(6,3);

-- Backfill existing form sigils so no DB row has NULL form parameters
UPDATE public.sigils
SET
  shape_type = 'LANCE_RAY',
  radius_tiles = 0.42,
  penetration_count = 2,
  hit_damage_multiplier = 1.25,
  tick_damage_multiplier = 0.85,
  interval_multiplier = 1.0,
  duration_multiplier = 1.0,
  initial_speed_multiplier = 1.35,
  acceleration_multiplier = 1.45,
  max_speed_multiplier = 1.4,
  base_lifetime_seconds = 2.5
WHERE sigil_type = 'form' AND (form_type = 'dash' OR id = 'aug-form-dash');

UPDATE public.sigils
SET
  shape_type = 'RING_VORTEX',
  radius_tiles = 1.15,
  penetration_count = 6,
  hit_damage_multiplier = 0.72,
  tick_damage_multiplier = 1.35,
  interval_multiplier = 0.8,
  duration_multiplier = 1.25,
  initial_speed_multiplier = 0.8,
  acceleration_multiplier = 0.75,
  max_speed_multiplier = 0.65,
  base_lifetime_seconds = 4.5
WHERE sigil_type = 'form' AND (form_type = 'whirl' OR id = 'aug-form-whirl');

UPDATE public.sigils
SET
  shape_type = 'WALL',
  radius_tiles = 0.52,
  penetration_count = 1,
  hit_damage_multiplier = 1.25,
  tick_damage_multiplier = 1.15,
  interval_multiplier = 1.0,
  duration_multiplier = 1.15,
  initial_speed_multiplier = 0.85,
  acceleration_multiplier = 0.85,
  max_speed_multiplier = 0.9,
  base_lifetime_seconds = 3.8
WHERE sigil_type = 'form' AND (form_type = 'compress' OR id = 'aug-form-compress');

UPDATE public.sigils
SET
  shape_type = 'LANCE_RAY',
  radius_tiles = 0.48,
  penetration_count = 3,
  hit_damage_multiplier = 1.0,
  tick_damage_multiplier = 1.0,
  interval_multiplier = 1.0,
  duration_multiplier = 1.0,
  initial_speed_multiplier = 1.0,
  acceleration_multiplier = 1.0,
  max_speed_multiplier = 1.0,
  base_lifetime_seconds = 3.5
WHERE sigil_type = 'form' AND (form_type = 'condense' OR id = 'aug-form-condense');

-- Catch-all for any custom form sigils without parameters yet
UPDATE public.sigils
SET
  shape_type = COALESCE(shape_type, 'SPHERE'),
  radius_tiles = COALESCE(radius_tiles, 0.48),
  penetration_count = COALESCE(penetration_count, 1),
  hit_damage_multiplier = COALESCE(hit_damage_multiplier, 1.0),
  tick_damage_multiplier = COALESCE(tick_damage_multiplier, 1.0),
  interval_multiplier = COALESCE(interval_multiplier, 1.0),
  duration_multiplier = COALESCE(duration_multiplier, 1.0),
  initial_speed_multiplier = COALESCE(initial_speed_multiplier, 1.0),
  acceleration_multiplier = COALESCE(acceleration_multiplier, 1.0),
  max_speed_multiplier = COALESCE(max_speed_multiplier, 1.0),
  base_lifetime_seconds = COALESCE(base_lifetime_seconds, 3.5)
WHERE sigil_type = 'form';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'check_sigils_shape_type_valid'
  ) THEN
    ALTER TABLE public.sigils
      ADD CONSTRAINT check_sigils_shape_type_valid
      CHECK (shape_type IS NULL OR shape_type IN ('SPHERE', 'RING_VORTEX', 'LANCE_RAY', 'WALL'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'check_form_sigil_parameters_required'
  ) THEN
    ALTER TABLE public.sigils
      ADD CONSTRAINT check_form_sigil_parameters_required
      CHECK (
        sigil_type != 'form' OR (
          shape_type IS NOT NULL AND
          radius_tiles IS NOT NULL AND
          penetration_count IS NOT NULL AND
          hit_damage_multiplier IS NOT NULL AND
          tick_damage_multiplier IS NOT NULL AND
          interval_multiplier IS NOT NULL AND
          duration_multiplier IS NOT NULL AND
          initial_speed_multiplier IS NOT NULL AND
          acceleration_multiplier IS NOT NULL AND
          max_speed_multiplier IS NOT NULL AND
          base_lifetime_seconds IS NOT NULL
        )
      );
  END IF;
END $$;
