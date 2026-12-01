import { SettingsState } from '../stores/store';
import { supabase } from '../supabase/supabase';
import { checkIsAdmin } from '../supabase/auth/useAuth';
import type { AdminSigilItem } from '../stores/admin_sigils_store';
import type { AdminGlyphItem } from '../stores/admin_glyphs_store';
import type { ElementItem, ElementEffectItem } from '../stores/elements_store';
import type { TrainingExample } from '../../types/training_types';
import type { EffectDefinition } from '../../types/phenomenon_types';
import type { PhenomenonShapeType } from '../../types/glyph_types';

const API_BASE = '/api';

export async function fetchSettingsApi(): Promise<SettingsState | null> {
  try {
    const res = await fetch(`${API_BASE}/settings`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.success ? data.settings : null;
  } catch {
    return null;
  }
}

export async function updateSettingsApi(partial: Partial<SettingsState>): Promise<SettingsState | null> {
  try {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial)
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.success ? data.settings : null;
  } catch {
    return null;
  }
}

// --- Supabase Data Fetching & Edge Function Helpers ---

export interface SaveGlyphPayload {
  id?: string;
  name: string;
  description: string;
  element: string;
  tier: number;
  isPublic: boolean;
  composition: any;
  coverImageBase64?: string;
}

export interface CreateSigilPayload {
  id?: string;
  previous_id?: string;
  label: string;
  description: string;
  tier: number;
  coverAsset?: string;
  cover_asset?: string;
  texture_key: string;
  type?: 'effector' | 'augmentor';
  sigil_type?: 'effector' | 'form' | 'position';
  element?: string | null;
  element_id?: string | null;
  augmentor_type?: 'position' | 'form' | null;
  position_type?: 'projection' | 'station' | null;
  form_type?: string | null;
  base_hit_damage?: number | null;
  shape_type?: PhenomenonShapeType | null;
  radius_tiles?: number | null;
  penetration_count?: number | null;
  hit_damage_multiplier?: number | null;
  tick_damage_multiplier?: number | null;
  interval_multiplier?: number | null;
  duration_multiplier?: number | null;
  initial_speed_multiplier?: number | null;
  acceleration_multiplier?: number | null;
  max_speed_multiplier?: number | null;
  base_lifetime_seconds?: number | null;
  coverImageBase64?: string;
}

export interface CheckSolidityPayload {
  tier?: number;
  composition: any;
  element?: string;
  accuracies?: Record<string, number>;
}

export interface BackendSolidityResponse {
  isSolid: boolean;
  slots: {
    effector: boolean;
    directions: { top: boolean; right: boolean; bottom: boolean; left: boolean };
    formAugmentors: { topLeft: boolean; topRight: boolean; bottomLeft: boolean; bottomRight: boolean };
  };
  reasons: string[];
  formType: string | null;
  positionType?: string | null;
  lowAccuracySlots: string[];
  accuracies: Record<string, number>;
  slotErrors: Record<string, Array<{ type: string; message: string }>>;
}

/**
 * Validates glyph solidity against the backend Edge Function using live database sigils.
 * Strictly surfaces errors with descriptive messages rather than failing silently.
 */
export async function checkGlyphSolidityApi(payload: CheckSolidityPayload): Promise<BackendSolidityResponse> {
  if (!payload || !payload.composition) {
    throw new Error('Backend solidity check requires a valid glyph composition.');
  }

  const { data, error } = await supabase.functions.invoke('check-solidity', {
    body: payload,
  });

  if (error) {
    let errorMsg = error.message;
    if ((error as any).context?.json) {
      try {
        const body = await (error as any).context.json();
        if (body?.error) errorMsg = body.error;
      } catch { }
    }
    throw new Error(errorMsg || 'Failed to check glyph solidity via backend edge function');
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  if (!data?.data) {
    throw new Error('Backend returned empty or invalid solidity analysis payload.');
  }

  return data.data as BackendSolidityResponse;
}

/**
 * Invokes the 'save-glyph' Edge Function to securely validate and persist a glyph.
 */
export async function saveGlyphApi(payload: SaveGlyphPayload) {
  const { data, error } = await supabase.functions.invoke('save-glyph', {
    body: payload,
  });

  if (error) {
    // If Edge function returned an error payload
    let errorMsg = error.message;
    if ((error as any).context?.json) {
      try {
        const body = await (error as any).context.json();
        if (body?.error) errorMsg = body.error;
      } catch { }
    }
    throw new Error(errorMsg || 'Failed to save glyph via edge function');
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data?.data || data;
}

/**
 * Invokes the 'edit-glyph' Edge Function to securely validate and update an existing glyph.
 */
export async function editGlyphApi(payload: SaveGlyphPayload) {
  const { data, error } = await supabase.functions.invoke('edit-glyph', {
    body: payload,
  });

  if (error) {
    let errorMsg = error.message;
    if ((error as any).context?.json) {
      try {
        const body = await (error as any).context.json();
        if (body?.error) errorMsg = body.error;
      } catch { }
    }
    throw new Error(errorMsg || 'Failed to edit glyph via edge function');
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data?.data || data;
}

/**
 * Direct Supabase fallback for creating, updating, or renaming a sigil
 * when the Edge Function is outdated/unavailable for a verified admin.
 */
async function saveSigilDirect(payload: CreateSigilPayload) {
  const derivedSigilType =
    payload.sigil_type ||
    (payload.type === 'effector' ? 'effector' : payload.augmentor_type === 'position' ? 'position' : 'form');
  const derivedType: 'effector' | 'augmentor' =
    payload.type || (derivedSigilType === 'effector' ? 'effector' : 'augmentor');

  const cleanLabel = (payload.label || 'sigil')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const prefix = derivedType === 'effector' ? 'eff' : 'aug';
  const sigilId = (payload.id || `${prefix}-${cleanLabel}-${Date.now().toString(36).slice(-4)}`).trim();
  const previousId = payload.previous_id?.trim();

  if (!sigilId) {
    throw new Error('Sigil ID cannot be empty.');
  }

  let coverAsset = payload.cover_asset || payload.coverAsset || '/sigils/covers/eff-fire.png';
  if (payload.coverImageBase64 && payload.coverImageBase64.startsWith('data:image')) {
    try {
      const res = await fetch(payload.coverImageBase64);
      const blob = await res.blob();
      const filePath = `sigils/${sigilId}.png`;
      const { error: uploadError } = await supabase.storage
        .from('assets')
        .upload(filePath, blob, { contentType: 'image/png', upsert: true });
      if (!uploadError) {
        const { data: publicUrlData } = supabase.storage.from('assets').getPublicUrl(filePath);
        coverAsset = publicUrlData.publicUrl;
      }
    } catch (uploadErr) {
      console.warn('[api] Direct sigil cover upload failed:', uploadErr);
    }
  }

  const normalizedElement = derivedSigilType === 'effector' ? (payload.element || 'fire') : null;
  const normalizedElementId =
    derivedSigilType === 'effector'
      ? payload.element_id || (normalizedElement ? normalizedElement.toUpperCase() : null)
      : null;

  const sigilRecord: Record<string, any> = {
    id: sigilId,
    label: payload.label.trim(),
    description: (payload.description ?? '').trim(),
    tier: payload.tier ?? 1,
    cover_asset: coverAsset,
    texture_key: payload.texture_key || cleanLabel || sigilId,
    type: derivedType,
    element: normalizedElement,
    augmentor_type: derivedSigilType === 'effector' ? null : derivedSigilType,
    position_type:
      derivedSigilType === 'position'
        ? (payload.position_type || (sigilId.includes('station') || cleanLabel.includes('station') ? 'station' : 'projection'))
        : null,
    form_type: derivedSigilType === 'form' ? (payload.form_type || 'dash') : null,
    sigil_type: derivedSigilType,
    element_id: normalizedElementId,
    base_hit_damage: payload.base_hit_damage ?? 100,
    shape_type: derivedSigilType === 'form' ? (payload.shape_type ?? null) : null,
    radius_tiles: derivedSigilType === 'form' ? (payload.radius_tiles ?? null) : null,
    penetration_count: derivedSigilType === 'form' ? (payload.penetration_count ?? null) : null,
    hit_damage_multiplier: derivedSigilType === 'form' ? (payload.hit_damage_multiplier ?? null) : null,
    tick_damage_multiplier: derivedSigilType === 'form' ? (payload.tick_damage_multiplier ?? null) : null,
    interval_multiplier: derivedSigilType === 'form' ? (payload.interval_multiplier ?? null) : null,
    duration_multiplier: derivedSigilType === 'form' ? (payload.duration_multiplier ?? null) : null,
    initial_speed_multiplier: derivedSigilType === 'form' ? (payload.initial_speed_multiplier ?? null) : null,
    acceleration_multiplier: derivedSigilType === 'form' ? (payload.acceleration_multiplier ?? null) : null,
    max_speed_multiplier: derivedSigilType === 'form' ? (payload.max_speed_multiplier ?? null) : null,
    base_lifetime_seconds: derivedSigilType === 'form' ? (payload.base_lifetime_seconds ?? null) : null,
  };

  if (previousId && previousId !== sigilId) {
    const { data: conflict } = await supabase
      .from('sigils')
      .select('id')
      .eq('id', sigilId)
      .maybeSingle();

    if (conflict) {
      throw new Error(`A sigil with ID "${sigilId}" already exists.`);
    }

    const { data: inserted, error: insertError } = await supabase
      .from('sigils')
      .insert([sigilRecord])
      .select()
      .single();

    if (insertError) throw new Error(insertError.message);

    const { error: exErr } = await supabase
      .from('training_examples')
      .update({ sigil_id: sigilId })
      .eq('sigil_id', previousId);
    if (exErr) throw new Error(exErr.message);

    const { error: ovErr } = await supabase
      .from('sigil_effect_overrides')
      .update({ sigil_id: sigilId })
      .eq('sigil_id', previousId);
    if (ovErr) throw new Error(ovErr.message);

    const { error: scErr } = await supabase
      .from('schemas')
      .update({ center_slot: sigilId })
      .eq('center_slot', previousId);
    if (scErr) throw new Error(scErr.message);

    const { error: delErr } = await supabase
      .from('sigils')
      .delete()
      .eq('id', previousId);
    if (delErr) throw new Error(delErr.message);

    return inserted;
  }

  const { data: upserted, error: upsertError } = await supabase
    .from('sigils')
    .upsert([sigilRecord], { onConflict: 'id' })
    .select()
    .single();

  if (upsertError) throw new Error(upsertError.message);
  return upserted;
}

/**
 * Invokes the 'create-sigil' Edge Function to validate and register/update a sigil,
 * with a direct Supabase fallback for verified admins if the Edge Function rejects or is unavailable.
 */
export async function createSigilApi(payload: CreateSigilPayload) {
  const { data, error } = await supabase.functions.invoke('create-sigil', {
    body: payload,
  });

  if (error || data?.error) {
    let errorMsg = data?.error || error?.message || 'Failed to create sigil via edge function';
    if (!data?.error && (error as any)?.context?.json) {
      try {
        const body = await (error as any).context.json();
        if (body?.error) errorMsg = body.error;
      } catch { }
    }

    const status = (error as any)?.context?.status;
    const isAdminMismatch =
      status === 403 || errorMsg.toLowerCase().includes('only admins can create or modify sigils');

    if (isAdminMismatch) {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData?.session ?? null;
      if (checkIsAdmin(session?.user ?? null, session)) {
        return await saveSigilDirect(payload);
      }
    }

    throw new Error(errorMsg);
  }

  return data?.data || data;
}

/**
 * Fetches all sigils from Supabase and formats them into AdminSigilItem shape.
 */
export async function fetchRemoteSigils(): Promise<AdminSigilItem[]> {
  const { data, error } = await supabase
    .from('sigils')
    .select('*')
    .order('tier', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch sigils from database: ${error.message}`);
  }

  if (!data) {
    throw new Error('Sigils query returned no data — database may be unreachable.');
  }

  return data.map((row: any) => {
    const isPosition = row.sigil_type === 'position' || row.augmentor_type === 'position';
    const inferredPosType =
      row.position_type ||
      (isPosition
        ? (`${row.id ?? ''} ${row.label ?? ''}`.toLowerCase().includes('station') ? 'station' : 'projection')
        : undefined);
    return {
      id: row.id,
      label: row.label,
      type: row.type,
      sigilType: row.sigil_type,
      element: row.element,
      elementId: row.element_id,
      augmentorType: row.augmentor_type,
      positionType: inferredPosType,
      formType: row.form_type,
      shapeType: row.shape_type ?? undefined,
      radiusTiles: row.radius_tiles !== null && row.radius_tiles !== undefined ? Number(row.radius_tiles) : undefined,
      penetrationCount: row.penetration_count !== null && row.penetration_count !== undefined ? Number(row.penetration_count) : undefined,
      hitDamageMultiplier: row.hit_damage_multiplier !== null && row.hit_damage_multiplier !== undefined ? Number(row.hit_damage_multiplier) : undefined,
      tickDamageMultiplier: row.tick_damage_multiplier !== null && row.tick_damage_multiplier !== undefined ? Number(row.tick_damage_multiplier) : undefined,
      intervalMultiplier: row.interval_multiplier !== null && row.interval_multiplier !== undefined ? Number(row.interval_multiplier) : undefined,
      durationMultiplier: row.duration_multiplier !== null && row.duration_multiplier !== undefined ? Number(row.duration_multiplier) : undefined,
      initialSpeedMultiplier: row.initial_speed_multiplier !== null && row.initial_speed_multiplier !== undefined ? Number(row.initial_speed_multiplier) : undefined,
      accelerationMultiplier: row.acceleration_multiplier !== null && row.acceleration_multiplier !== undefined ? Number(row.acceleration_multiplier) : undefined,
      maxSpeedMultiplier: row.max_speed_multiplier !== null && row.max_speed_multiplier !== undefined ? Number(row.max_speed_multiplier) : undefined,
      baseLifetimeSeconds: row.base_lifetime_seconds !== null && row.base_lifetime_seconds !== undefined ? Number(row.base_lifetime_seconds) : undefined,
      tier: row.tier || 1,
      description: row.description || '',
      coverAsset: row.cover_asset || '/sigils/covers/eff-fire.png',
      textureKey: row.texture_key,
      baseHitDamage: row.base_hit_damage ?? 100,
      createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
      updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
    };
  });
}

/**
 * Fetches all glyphs from Supabase and formats them into AdminGlyphItem shape.
 */
export async function fetchRemoteGlyphs(): Promise<AdminGlyphItem[]> {
  let { data, error } = await supabase
    .from('glyphs')
    .select('*')
    .order('saved_at', { ascending: false });

  if (error) {
    if ((error as any).code === 'PGRST303') {
      console.warn(
        'Clock skew detected with Supabase server (PGRST303: JWT issued at future). ' +
        'Please synchronize your system clock (Windows Settings -> Time & Language -> Date & Time -> "Sync now"). ' +
        'Attempting session refresh...'
      );
      try {
        await supabase.auth.refreshSession();
        const retry = await supabase
          .from('glyphs')
          .select('*')
          .order('saved_at', { ascending: false });
        if (!retry.error && retry.data) {
          data = retry.data;
          error = null;
        }
      } catch (refreshErr) {
        throw new Error(`Failed to refresh Supabase session after clock skew: ${refreshErr}`);
      }
    }
  }

  if (error) {
    throw new Error(`Failed to fetch glyphs from database: ${error.message}`);
  }

  if (!data) {
    throw new Error('Glyphs query returned no data — database may be unreachable.');
  }

  return data.map((row: any) => ({
    id: row.id,
    name: row.name || 'Unnamed Glyph',
    description: row.description || '',
    tier: row.tier || 1,
    element: row.element || 'fire',
    coverAsset: row.cover_asset || row.preview_url || '/sigils/covers/eff-fire.png',
    composition: row.composition || { directions: {}, formAugmentors: {} },
    confidenceScore: row.confidence_score,
    tags: row.tags || [],
    createdAt: row.saved_at ? new Date(row.saved_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
  }));
}

export interface SigilEffectOverride {
  sigilId: string;
  effectType: string;
  tickDamageMult: number;
  durationTicksOverride: number | null;
  intervalTicksOverride: number | null;
  isExcluded: boolean;
}

/**
 * Fetches elements and their effects from Supabase. Throws if the database is unreachable or empty.
 */
export async function fetchElements(): Promise<{ elements: ElementItem[]; effects: ElementEffectItem[] }> {
  const [elementsRes, effectsRes] = await Promise.all([
    supabase.from('elements').select('*').order('id', { ascending: true }),
    supabase.from('element_effects').select('*').order('id', { ascending: true }),
  ]);

  if (elementsRes.error) {
    throw new Error(`[api] Failed to fetch elements from Supabase: ${elementsRes.error.message}`);
  }
  if (!elementsRes.data || elementsRes.data.length === 0) {
    throw new Error('[api] Elements table is empty in Supabase.');
  }
  if (effectsRes.error) {
    throw new Error(`[api] Failed to fetch element_effects from Supabase: ${effectsRes.error.message}`);
  }

  const elements: ElementItem[] = elementsRes.data.map((row: any) => ({
    id: row.id,
    label: row.label,
    primaryColor: row.primary_color,
    secondaryColor: row.secondary_color,
    particleVfxKey: row.particle_vfx_key,
    baseHitDamage: row.base_hit_damage,
  }));

  const effects: ElementEffectItem[] = (effectsRes.data || []).map((row: any) => ({
    id: row.id,
    elementId: row.element_id,
    effectType: row.effect_type,
    baseTickDamage: row.base_tick_damage,
    intervalTicks: row.interval_ticks,
    durationTicks: row.duration_ticks,
    baseMagnitude: row.base_magnitude,
  }));

  return { elements, effects };
}

/**
 * Fetches sigil effect overrides from database.
 */
export async function fetchSigilEffectOverrides(sigilId: string): Promise<SigilEffectOverride[]> {
  try {
    const { data, error } = await supabase
      .from('sigil_effect_overrides')
      .select('*')
      .eq('sigil_id', sigilId);

    if (error) {
      console.warn(`[api] fetchSigilEffectOverrides error for ${sigilId}:`, error);
      return [];
    }

    return (data || []).map((row: any) => ({
      sigilId: row.sigil_id,
      effectType: row.effect_type,
      tickDamageMult: Number(row.tick_damage_mult ?? 1.0),
      durationTicksOverride: row.duration_ticks_override ?? null,
      intervalTicksOverride: row.interval_ticks_override ?? null,
      isExcluded: Boolean(row.is_excluded),
    }));
  } catch {
    return [];
  }
}

/**
 * Fetches all sigil effect overrides across all sigils (grouped by sigilId).
 */
export async function fetchAllSigilEffectOverrides(): Promise<Record<string, SigilEffectOverride[]>> {
  try {
    const { data, error } = await supabase
      .from('sigil_effect_overrides')
      .select('*');

    if (error) {
      console.warn('[api] fetchAllSigilEffectOverrides error:', error);
      return {};
    }

    const grouped: Record<string, SigilEffectOverride[]> = {};
    for (const row of data || []) {
      const ov: SigilEffectOverride = {
        sigilId: row.sigil_id,
        effectType: row.effect_type,
        tickDamageMult: Number(row.tick_damage_mult ?? 1.0),
        durationTicksOverride: row.duration_ticks_override ?? null,
        intervalTicksOverride: row.interval_ticks_override ?? null,
        isExcluded: Boolean(row.is_excluded),
      };
      if (!grouped[ov.sigilId]) grouped[ov.sigilId] = [];
      grouped[ov.sigilId].push(ov);
    }
    return grouped;
  } catch {
    return {};
  }
}

/**
 * Replaces all sigil effect overrides for a given sigil (deletes removed ones, upserts active ones).
 */
export async function syncSigilEffectOverridesForSigil(
  sigilId: string,
  overrides: SigilEffectOverride[]
): Promise<void> {
  const { error: delErr } = await supabase
    .from('sigil_effect_overrides')
    .delete()
    .eq('sigil_id', sigilId);

  if (delErr) {
    console.error('[api] syncSigilEffectOverridesForSigil delete error:', delErr);
    throw delErr;
  }

  if (overrides.length > 0) {
    await saveSigilEffectOverrides(overrides);
  }
}

/**
 * Saves sigil effect overrides to database.
 */
export async function saveSigilEffectOverrides(overrides: SigilEffectOverride[]): Promise<void> {
  if (overrides.length === 0) return;
  const dbRows = overrides.map((ov) => ({
    sigil_id: ov.sigilId,
    effect_type: ov.effectType,
    tick_damage_mult: ov.tickDamageMult,
    duration_ticks_override: ov.durationTicksOverride,
    interval_ticks_override: ov.intervalTicksOverride,
    is_excluded: ov.isExcluded,
  }));
  const { error } = await supabase
    .from('sigil_effect_overrides')
    .upsert(dbRows, { onConflict: 'sigil_id,effect_type' });

  if (error) {
    console.error('[api] saveSigilEffectOverrides error:', error);
    throw error;
  }
}

/**
 * Resolves all inherited elemental effects for a given sigil using the database RPC.
 */
export async function fetchResolvedEffects(sigilId: string) {
  const { data, error } = await supabase.rpc('resolve_sigil_effects', { p_sigil_id: sigilId });
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Fetches all training examples from Supabase database table.
 */
export async function fetchRemoteTrainingExamples(): Promise<TrainingExample[]> {
  const { data, error } = await supabase
    .from('training_examples')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch training examples: ${error.message}`);
  }

  return (data || []).map((row: any) => ({
    id: row.id,
    sigilId: row.sigil_id,
    vec: Array.isArray(row.vec) ? row.vec : [],
    thumb: row.thumb,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    modelIds: row.model_ids || [],
    synced: true,
  }));
}

/**
 * Fetches all master effect definitions from Supabase.
 */
export async function fetchMasterEffects(): Promise<EffectDefinition[]> {
  try {
    const { data, error } = await supabase
      .from('effects')
      .select('*')
      .order('id', { ascending: true });

    if (error) {
      console.warn('[api] fetchMasterEffects DB error:', error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      label: row.label,
      category: row.category,
      targetStat: row.target_stat,
      modifierType: row.modifier_type,
      defaultMagnitude: row.default_magnitude !== null ? Number(row.default_magnitude) : null,
      baseTickDamage: row.base_tick_damage !== null ? Number(row.base_tick_damage) : 0,
      defaultIntervalTicks: Number(row.default_interval_ticks) || 5,
      defaultDurationTicks: Number(row.default_duration_ticks) || 40,
      description: row.description || '',
      attributes: Array.isArray(row.attributes) ? row.attributes : [],
      createdAt: row.created_at,
    }));
  } catch (err) {
    console.error('[api] Failed to fetch master effects:', err);
    return [];
  }
}

/**
 * Creates or updates a master effect definition in Supabase.
 */
export async function saveMasterEffect(effect: EffectDefinition): Promise<void> {
  const payload = {
    id: effect.id.trim().toUpperCase(),
    label: effect.label.trim(),
    category: effect.category,
    target_stat: effect.category === 'STAT_MOD' ? effect.targetStat : null,
    modifier_type: effect.category === 'STAT_MOD' ? effect.modifierType : null,
    default_magnitude: effect.category === 'STAT_MOD' && effect.defaultMagnitude !== null && !isNaN(Number(effect.defaultMagnitude)) ? Number(effect.defaultMagnitude) : null,
    base_tick_damage: effect.category === 'DOT' ? (Number(effect.baseTickDamage) || 0) : 0,
    default_interval_ticks: Math.max(1, Number(effect.defaultIntervalTicks) || 5),
    default_duration_ticks: Math.max(1, Number(effect.defaultDurationTicks) || 40),
    description: effect.description?.trim() || '',
    attributes: effect.attributes ?? [],
  };

  const { error } = await supabase
    .from('effects')
    .upsert(payload, { onConflict: 'id' });

  if (error) {
    console.error('[api] saveMasterEffect error:', error);
    throw error;
  }
}

/**
 * Deletes a master effect definition from Supabase.
 */
export async function deleteMasterEffect(effectId: string): Promise<void> {
  const { error } = await supabase
    .from('effects')
    .delete()
    .eq('id', effectId);

  if (error) {
    console.error('[api] deleteMasterEffect error:', error);
    throw error;
  }
}

