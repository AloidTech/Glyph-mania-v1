-- Backfill public.profiles for existing auth.users who signed up before the trigger was added
INSERT INTO public.profiles (id, email, role)
SELECT
  u.id,
  u.email,
  CASE
    WHEN LOWER(u.email) = ANY(ARRAY['zanealoid@gmail.com', 'aloidtech@gmail.com']) THEN 'admin'
    ELSE 'user'
  END
FROM auth.users u
ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      role = CASE
        WHEN LOWER(EXCLUDED.email) = ANY(ARRAY['zanealoid@gmail.com', 'aloidtech@gmail.com']) THEN 'admin'
        ELSE public.profiles.role
      END;
