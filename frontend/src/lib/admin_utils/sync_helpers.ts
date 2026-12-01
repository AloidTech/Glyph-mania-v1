import toast from 'react-hot-toast';
import { createSigilApi, saveGlyphApi } from '../apis/api';
import { useAdminSigilsStore } from '../stores/admin_sigils_store';
import { useAdminGlyphsStore } from '../stores/admin_glyphs_store';
import { useWorkshopDraftStore } from '../stores/workshop_draft_store';

export interface SyncSigilInput {
  id: string;
  previousId?: string;
  label: string;
  description?: string;
  tier?: number;
  svgPath?: string;
  coverAsset?: string;
  textureKey?: string;
  type: 'effector' | 'augmentor';
  sigilType?: 'effector' | 'form' | 'position';
  element?: any;
  elementId?: string;
  augmentorType?: any;
  positionType?: 'projection' | 'station';
  formType?: any;
  shapeType?: 'SPHERE' | 'RING_VORTEX' | 'LANCE_RAY' | 'WALL';
  radiusTiles?: number;
  penetrationCount?: number;
  hitDamageMultiplier?: number;
  tickDamageMultiplier?: number;
  intervalMultiplier?: number;
  durationMultiplier?: number;
  initialSpeedMultiplier?: number;
  accelerationMultiplier?: number;
  maxSpeedMultiplier?: number;
  baseLifetimeSeconds?: number;
  baseHitDamage?: number;
}

export interface SyncGlyphInput {
  id: string;
  name: string;
  description?: string;
  element?: any;
  tier?: number;
  composition: any;
  isPublic?: boolean;
  coverAsset?: string;
  previewUrl?: string;
}

/**
 * Syncs a sigil draft to the Supabase database via the create-sigil edge function.
 * On success, clears the draft from the local store and reloads remote sigils.
 */
export async function syncSigil(sigil: SyncSigilInput): Promise<boolean> {
  const toastId = toast.loading(`Saving "${sigil.label}" to database…`);
  try {
    const derivedSigilType =
      sigil.sigilType || (sigil.type === 'effector' ? 'effector' : sigil.augmentorType === 'position' ? 'position' : 'form');

    await createSigilApi({
      id: sigil.id,
      previous_id: sigil.previousId && sigil.previousId !== sigil.id ? sigil.previousId : undefined,
      label: sigil.label.trim(),
      description: (sigil.description || '').trim(),
      tier: sigil.tier || 1,
      cover_asset: sigil.coverAsset || '/sigils/covers/eff-fire.png',
      texture_key: sigil.textureKey || sigil.label.toLowerCase().replace(/[^a-z0-9]/g, '-'),
      type: sigil.type,
      sigil_type: derivedSigilType,
      element: derivedSigilType === 'effector' ? (sigil.element || 'fire') : null,
      element_id: derivedSigilType === 'effector'
        ? (sigil.elementId || (sigil.element ? String(sigil.element).toUpperCase() : 'FIRE'))
        : null,
      augmentor_type: derivedSigilType === 'effector' ? null : derivedSigilType,
      position_type:
        derivedSigilType === 'position'
          ? (sigil.positionType || (`${sigil.id} ${sigil.label}`.toLowerCase().includes('station') ? 'station' : 'projection'))
          : null,
      form_type: derivedSigilType === 'form' ? (sigil.formType || 'dash') : null,
      base_hit_damage: derivedSigilType === 'effector' ? (sigil.baseHitDamage ?? 100) : 100,
      shape_type: derivedSigilType === 'form' ? (sigil.shapeType ?? null) : null,
      radius_tiles: derivedSigilType === 'form' ? (sigil.radiusTiles ?? null) : null,
      penetration_count: derivedSigilType === 'form' ? (sigil.penetrationCount ?? null) : null,
      hit_damage_multiplier: derivedSigilType === 'form' ? (sigil.hitDamageMultiplier ?? null) : null,
      tick_damage_multiplier: derivedSigilType === 'form' ? (sigil.tickDamageMultiplier ?? null) : null,
      interval_multiplier: derivedSigilType === 'form' ? (sigil.intervalMultiplier ?? null) : null,
      duration_multiplier: derivedSigilType === 'form' ? (sigil.durationMultiplier ?? null) : null,
      initial_speed_multiplier: derivedSigilType === 'form' ? (sigil.initialSpeedMultiplier ?? null) : null,
      acceleration_multiplier: derivedSigilType === 'form' ? (sigil.accelerationMultiplier ?? null) : null,
      max_speed_multiplier: derivedSigilType === 'form' ? (sigil.maxSpeedMultiplier ?? null) : null,
      base_lifetime_seconds: derivedSigilType === 'form' ? (sigil.baseLifetimeSeconds ?? null) : null,
      coverImageBase64: sigil.coverAsset?.startsWith('data:image') ? sigil.coverAsset : undefined,
    });

    // Clear draft from store so unsaved/draft status is cleared
    if (sigil.previousId && sigil.previousId !== sigil.id) {
      useAdminSigilsStore.getState().clearDraft(sigil.previousId);
    }
    useAdminSigilsStore.getState().clearDraft(sigil.id);

    // Reload remote sigils so state is updated
    await useAdminSigilsStore.getState().loadRemoteSigils();

    toast.dismiss(toastId);
    toast.success(`"${sigil.label}" saved to remote database!`);
    return true;
  } catch (err: any) {
    toast.dismiss(toastId);
    console.error('Error syncing sigil:', err);
    const msg = String(err?.message || err || '');
    if (msg.toLowerCase().includes('unauthorized') || msg.includes('401')) {
      toast(`"${sigil.label}" saved locally as draft (Sign in to sync to cloud)`, { icon: '📝' });
    } else if (msg.includes('Failed to send a request') || msg.includes('FunctionsHttpError') || msg.includes('404')) {
      toast(`"${sigil.label}" saved locally as draft (Server unavailable)`, { icon: '📝' });
    } else {
      toast.error(`Sync failed: ${msg}`);
    }
    return false;
  }
}

/**
 * Syncs a glyph draft to the Supabase database via the save-glyph edge function.
 * On success, clears the draft from the local store and reloads remote glyphs.
 */
export async function syncGlyph(glyph: SyncGlyphInput): Promise<boolean> {
  const toastId = toast.loading(`Saving "${glyph.name}" to database…`);
  try {
    await saveGlyphApi({
      id: glyph.id,
      name: glyph.name.trim(),
      description: (glyph.description || '').trim(),
      element: glyph.element || 'fire',
      tier: glyph.tier || 1,
      isPublic: Boolean(glyph.isPublic),
      composition: glyph.composition || { directions: {}, formAugmentors: {} },
      coverImageBase64: glyph.coverAsset || glyph.previewUrl,
    });

    // Clear draft from admin store so unsaved/draft status is cleared
    useAdminGlyphsStore.getState().clearDraft(glyph.id);

    // Clear workshop draft if this matches or if currently set
    const wsStore = useWorkshopDraftStore.getState();
    if (wsStore.workshopDraft && (wsStore.workshopDraft.id === glyph.id || !glyph.id)) {
      wsStore.clearWorkshopDraft();
    }

    // Reload remote glyphs so state is updated
    await useAdminGlyphsStore.getState().loadRemoteGlyphs();

    toast.dismiss(toastId);
    toast.success(`"${glyph.name}" saved to remote database!`);
    return true;
  } catch (err: any) {
    toast.dismiss(toastId);
    console.error('Error syncing glyph:', err);
    const msg = String(err?.message || err || '');
    if (msg.toLowerCase().includes('unauthorized') || msg.includes('401')) {
      toast(`"${glyph.name}" saved locally as draft (Sign in to sync to cloud)`, { icon: '📝' });
    } else if (msg.includes('Failed to send a request') || msg.includes('FunctionsHttpError') || msg.includes('404')) {
      toast(`"${glyph.name}" saved locally as draft (Server unavailable)`, { icon: '📝' });
    } else {
      toast.error(`Sync failed: ${msg}`);
    }
    return false;
  }
}
