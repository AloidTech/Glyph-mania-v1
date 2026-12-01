// AUTO-GENERATED FROM shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync:shared

import type { PositionType, Sigil } from '../types/glyph_types.ts';

export interface GenericSigilLike {
  id: string;
  label: string;
  type: 'effector' | 'augmentor';
  sigilType?: 'effector' | 'form' | 'position';
  sigil_type?: 'effector' | 'form' | 'position';
  augmentorType?: 'position' | 'form' | string;
  augmentor_type?: 'position' | 'form' | string;
  positionType?: PositionType | string;
  position_type?: PositionType | string;
  formType?: string;
  form_type?: string;
  element?: string;
  elementId?: string;
  element_id?: string;
  tier?: number;
  description?: string;
  coverAsset?: string;
  textureKey?: string;
  baseHitDamage?: number;
}

const getSigilType = (s: GenericSigilLike | Sigil): string | undefined =>
  ('sigilType' in s ? s.sigilType : undefined) ??
  ('sigil_type' in s ? (s as GenericSigilLike).sigil_type : undefined);

const getAugmentorType = (s: GenericSigilLike | Sigil): string | undefined =>
  ('augmentorType' in s ? s.augmentorType : undefined) ??
  ('augmentor_type' in s ? (s as GenericSigilLike).augmentor_type : undefined);

const getFormType = (s: GenericSigilLike | Sigil): string | undefined =>
  ('formType' in s ? s.formType : undefined) ??
  ('form_type' in s ? (s as GenericSigilLike).form_type : undefined);

export function inferPositionType(s: GenericSigilLike | Sigil): PositionType {
  const explicit =
    ('positionType' in s ? s.positionType : undefined) ??
    ('position_type' in s ? (s as GenericSigilLike).position_type : undefined);
  if (explicit === 'station' || explicit === 'projection') {
    return explicit;
  }
  const hay = `${s.id ?? ''} ${s.label ?? ''}`.toLowerCase();
  if (hay.includes('station') || hay.includes('stationary')) {
    return 'station';
  }
  return 'projection';
}

/**
 * Universal Canonical Sigil Resolver
 * Resolves any identifier, label, legacy ID, cardinal alias, or element name
 * to a concrete Sigil or sigil catalog record from the given pool.
 * Pool is required — the resolver never falls back to hardcoded data.
 */
export function resolveCanonicalSigil<T extends GenericSigilLike = GenericSigilLike>(
  identifier: string | null | undefined,
  pool: T[] | Record<string, T>
): T | Sigil | undefined {
  if (!identifier) return undefined;

  const candidates: (T | Sigil)[] = Array.isArray(pool)
    ? pool
    : Object.values(pool);
  const query = identifier.trim().toLowerCase();

  // 1. Direct ID match (case-sensitive and case-insensitive)
  let matched = candidates.find((s) => s.id === identifier || s.id?.toLowerCase() === query);
  if (matched) return matched;

  // 2. Direct Label match
  matched = candidates.find((s) => s.label && s.label.toLowerCase() === query);
  if (matched) return matched;

  // 3. Cardinal Direction / Position Augmentor Aliases (Projection vs Station)
  const isPositionCandidate = (s: T | Sigil): boolean =>
    (s.type === 'augmentor' && getAugmentorType(s) === 'position') ||
    getSigilType(s) === 'position';

  const isStationAlias =
    query === 'station' ||
    query === 'stationary' ||
    query === 'aug-pos-station' ||
    query === 'pos-stationary' ||
    query.includes('station');

  if (isStationAlias) {
    matched = candidates.find((s) => isPositionCandidate(s) && inferPositionType(s) === 'station');
    if (matched) return matched;
  }

  const isProjectionAlias =
    query === 'projection' ||
    query === 'project' ||
    query === 'projectile' ||
    query === 'aug-pos-projection' ||
    query === 'pos-projectile' ||
    query === 'position' ||
    query === 'aug-position' ||
    query === 'position anchor' ||
    query === 'cardinal' ||
    query === 'direction' ||
    query === 'top' ||
    query === 'bottom' ||
    query === 'left' ||
    query === 'right' ||
    query.includes('projection') ||
    query.includes('north') ||
    query.includes('south') ||
    query.includes('east') ||
    query.includes('west') ||
    query.includes('anchor');

  if (isProjectionAlias) {
    matched =
      candidates.find((s) => isPositionCandidate(s) && inferPositionType(s) === 'projection') ??
      candidates.find(isPositionCandidate);
    if (matched) return matched;
  }

  // 4. Effector Element Aliases
  const isEffectorOf = (elem: string) => (s: T | Sigil) =>
    (s.type === 'effector' || getSigilType(s) === 'effector') &&
    'element' in s &&
    s.element === elem;

  if (query === 'fire' || query === 'eff-fire' || query.includes('fire effector')) {
    matched = candidates.find(isEffectorOf('fire'));
    if (matched) return matched;
  }
  if (query === 'water' || query === 'eff-water' || query.includes('water effector')) {
    matched = candidates.find(isEffectorOf('water'));
    if (matched) return matched;
  }
  if (query === 'earth' || query === 'eff-earth' || query.includes('earth effector')) {
    matched = candidates.find(isEffectorOf('earth'));
    if (matched) return matched;
  }
  if (query === 'air' || query === 'eff-air' || query.includes('air effector')) {
    matched = candidates.find(isEffectorOf('air'));
    if (matched) return matched;
  }

  // 5. Form Augmentor Aliases
  const isFormOf = (formName: string) => (s: T | Sigil) =>
    (s.type === 'augmentor' || getSigilType(s) === 'form') &&
    (getFormType(s) === formName || s.label?.toLowerCase() === formName);

  if (query === 'dash' || query === 'aug-form-dash' || query.includes('dash')) {
    matched = candidates.find(isFormOf('dash'));
    if (matched) return matched;
  }
  if (query === 'whirl' || query === 'aug-form-whirl' || query.includes('whirl')) {
    matched = candidates.find(isFormOf('whirl'));
    if (matched) return matched;
  }
  if (query === 'condense' || query === 'aug-form-condense' || query.includes('condense')) {
    matched = candidates.find(isFormOf('condense'));
    if (matched) return matched;
  }
  if (query === 'compress' || query === 'aug-form-compress' || query.includes('compress')) {
    matched = candidates.find(isFormOf('compress'));
    if (matched) return matched;
  }

  return undefined;
}

/**
 * Resolves any label/symbol string to the canonical database or system ID.
 * Returns the resolved sigil's ID if found, or undefined if unresolvable.
 */
export function resolveSigilIdToDatabaseId<T extends GenericSigilLike = GenericSigilLike>(
  identifier: string | null | undefined,
  pool: T[] | Record<string, T>
): string | undefined {
  if (!identifier) return undefined;
  const sigil = resolveCanonicalSigil(identifier, pool);
  return sigil ? sigil.id : undefined;
}

/**
 * Generates a semantic, name-based Sigil ID
 */
export function generateSigilId(
  label: string,
  type?: 'effector' | 'augmentor' | string,
  augmentorType?: 'position' | 'form' | string
): string {
  const clean = label.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const suffix = Date.now().toString(36).slice(-4);
  const base = clean || 'sigil';

  if (type === 'effector') {
    return `eff-${base}-${suffix}`;
  }
  if (type === 'augmentor') {
    if (augmentorType === 'form') return `aug-form-${base}-${suffix}`;
    if (augmentorType === 'position') return `aug-pos-${base}-${suffix}`;
    return `aug-${base}-${suffix}`;
  }
  return `sigil-${base}-${suffix}`;
}

/**
 * Returns true if the ID follows the standard semantic format (eff-*, aug-*, sigil-*).
 * UUIDs and other formats return false.
 */
export function isSemanticSigilId(id: string): boolean {
  return /^(eff|aug|aug-form|aug-pos|sigil)-[a-z0-9]/.test(id);
}

/**
 * Builds a deterministic, standard-format sigil ID from a sigil's properties.
 * Unlike `generateSigilId`, this produces a stable ID (no timestamp suffix)
 * for well-known/foundational sigils, and a suffixed one for custom sigils.
 */
export function buildStandardSigilId(
  label: string,
  type: 'effector' | 'augmentor' | string,
  augmentorType?: 'position' | 'form' | string,
  options?: { stable?: boolean }
): string {
  const clean = label.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const base = clean || 'sigil';
  const suffix = options?.stable ? '' : `-${Date.now().toString(36).slice(-4)}`;

  if (type === 'effector') {
    return `eff-${base}${suffix}`;
  }
  if (type === 'augmentor') {
    if (augmentorType === 'form') return `aug-form-${base}${suffix}`;
    if (augmentorType === 'position') return `aug-pos-${base}${suffix}`;
    return `aug-${base}${suffix}`;
  }
  return `sigil-${base}${suffix}`;
}
