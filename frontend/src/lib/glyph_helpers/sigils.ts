import type { Sigil, Element } from '../../types/glyph_types';
import { useAdminSigilsStore } from '../stores/admin_sigils_store';
import {
  isSemanticSigilId,
  buildStandardSigilId,
  type GenericSigilLike,
} from '@shared/glyph/sigil_resolver';

export {
  type GenericSigilLike,
  inferPositionType,
  resolveCanonicalSigil,
  resolveSigilIdToDatabaseId,
  generateSigilId,
  isSemanticSigilId,
  buildStandardSigilId,
} from '@shared/glyph/sigil_resolver';

/**
 * Retrieves the Element of a sigil by looking it up strictly via its ID.
 * If a pool is provided, searches the pool; otherwise queries the central admin sigils store.
 */
export function getSigilElement(
  sigilId: string | null | undefined,
  pool?: (Sigil | GenericSigilLike)[] | Record<string, Sigil | GenericSigilLike>
): Element | undefined {
  if (!sigilId) return undefined;

  if (pool) {
    const candidates: (Sigil | GenericSigilLike)[] = Array.isArray(pool) ? pool : Object.values(pool);
    const matched = candidates.find((s) => s.id === sigilId);
    if (matched && 'element' in matched && matched.element) {
      return matched.element as Element;
    }
    return undefined;
  }

  const matched = useAdminSigilsStore.getState().getSigilById(sigilId);
  return (matched?.element as Element) || undefined;
}

/**
 * Batch migration: finds all sigils with non-semantic IDs (e.g. UUIDs) and re-keys
 * them in the database to the standard semantic format.
 *
 * This updates:
 *   - `sigils.id`
 *   - `training_examples.sigil_id` (foreign key)
 *
 * Returns a summary of what was changed.
 */
export async function standardizeSigilIds(
  supabase: { from: (table: string) => any },
  sigils: { id: string; label: string; type: string; augmentorType?: string }[]
): Promise<{ updated: { oldId: string; newId: string }[]; errors: string[] }> {
  const updated: { oldId: string; newId: string }[] = [];
  const errors: string[] = [];

  const nonSemanticSigils = sigils.filter((s) => !isSemanticSigilId(s.id));

  if (nonSemanticSigils.length === 0) {
    return { updated, errors };
  }

  // Collect all existing semantic IDs to avoid collisions
  const existingIds = new Set(sigils.map((s) => s.id));

  for (const sigil of nonSemanticSigils) {
    const oldId = sigil.id;
    let newId = buildStandardSigilId(sigil.label, sigil.type, sigil.augmentorType, { stable: true });

    // If the stable ID already exists, add a suffix to make it unique
    if (existingIds.has(newId) && newId !== oldId) {
      newId = buildStandardSigilId(sigil.label, sigil.type, sigil.augmentorType);
    }

    if (newId === oldId) continue;
    if (existingIds.has(newId)) {
      errors.push(`Cannot re-key "${oldId}" → "${newId}": ID already exists.`);
      continue;
    }

    try {
      // 1. Update training_examples foreign key first (CASCADE won't auto-update on renames)
      const { error: examplesError } = await supabase
        .from('training_examples')
        .update({ sigil_id: newId })
        .eq('sigil_id', oldId);

      if (examplesError) {
        errors.push(`Failed to update training_examples for "${oldId}": ${examplesError.message}`);
        continue;
      }

      // 2. Insert new sigil row with the new ID, then delete old one (Supabase doesn't support PK updates)
      const { data: existing, error: fetchErr } = await supabase
        .from('sigils')
        .select('*')
        .eq('id', oldId)
        .single();

      if (fetchErr || !existing) {
        errors.push(`Failed to fetch sigil "${oldId}": ${fetchErr?.message ?? 'not found'}`);
        continue;
      }

      const cleanRecord = { ...existing, id: newId };
      delete (cleanRecord as any).svg_path;

      const { error: insertErr } = await supabase
        .from('sigils')
        .insert([cleanRecord]);

      if (insertErr) {
        // Rollback training_examples
        await supabase.from('training_examples').update({ sigil_id: oldId }).eq('sigil_id', newId);
        errors.push(`Failed to insert new sigil "${newId}": ${insertErr.message}`);
        continue;
      }

      const { error: deleteErr } = await supabase
        .from('sigils')
        .delete()
        .eq('id', oldId);

      if (deleteErr) {
        errors.push(`Inserted "${newId}" but failed to delete old "${oldId}": ${deleteErr.message}`);
      }

      existingIds.add(newId);
      existingIds.delete(oldId);
      updated.push({ oldId, newId });
    } catch (err) {
      errors.push(`Unexpected error re-keying "${oldId}": ${err}`);
    }
  }

  return { updated, errors };
}
