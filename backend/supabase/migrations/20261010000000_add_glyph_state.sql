ALTER TABLE glyphs ADD COLUMN state TEXT DEFAULT 'saved' CHECK (state IN ('draft', 'editing', 'saved'));
