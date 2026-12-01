-- Split Position Augmentor into 'projection' (projectile) and 'station' (stationary)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'sigils' AND column_name = 'position_type'
    ) THEN
        ALTER TABLE sigils ADD COLUMN position_type VARCHAR(16);
    END IF;
END $$;

-- Backfill existing position sigils to 'projection' (unless explicitly named station)
UPDATE sigils
SET position_type = CASE
    WHEN LOWER(id) LIKE '%station%' OR LOWER(label) LIKE '%station%' THEN 'station'
    ELSE 'projection'
END
WHERE (sigil_type = 'position' OR augmentor_type::text = 'position')
  AND position_type IS NULL;

-- Rename legacy 'aug-position' label to 'Projection' if it still carries generic label
UPDATE sigils
SET label = 'Projection',
    position_type = 'projection',
    description = CASE
        WHEN description IS NULL OR description = '' THEN 'Projects the summoned phenomenon forward along its parchment-relative directional vector.'
        ELSE description
    END
WHERE id = 'aug-position';

-- Seed canonical Station position sigil ('aug-pos-station')
INSERT INTO sigils (
    id,
    label,
    description,
    tier,
    cover_asset,
    texture_key,
    type,
    element,
    augmentor_type,
    form_type,
    sigil_type,
    element_id,
    base_hit_damage,
    position_type
)
VALUES (
    'aug-pos-station',
    'Station',
    'Anchors the summoned phenomenon as a stationary manifestation at the parchment origin, oriented along its directional vector.',
    1,
    '/sigils/svg/aug-pos-station.svg',
    'aug-pos-station',
    'augmentor',
    NULL,
    'position',
    NULL,
    'position',
    NULL,
    100,
    'station'
)
ON CONFLICT (id) DO UPDATE SET
    sigil_type = 'position',
    augmentor_type = 'position',
    position_type = 'station';
