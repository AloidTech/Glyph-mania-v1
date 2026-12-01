// AUTO-GENERATED FROM shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync:shared

/**
 * @file glyph_solidity.ts
 * @description Glyph Solidity & Validation Rules System (Single Source of Truth).
 * Pure business logic shared by the frontend client, Node backend, and Supabase Edge Functions:
 * - Checks whether a glyph structure is complete ("solid") according to game tier requirements.
 * - Extracts compositions and accuracy maps from semantic ML analysis.
 * - Validates effector presence, cardinal direction anchors, and diagonal form augmentors.
 */

import type {
  GlyphBase,
  GlyphComposition,
  Sigil,
  FormType,
  PositionType,
  Element,
  BoundingBox,
  SlotSolidityAnalysis,
  SlotAccuracies,
  SlotErrorDetail,
  SolidityAnalysis,
  SolidityOptions,
  SolidityCompositionAnalysis,
  CanvasSigilError,
} from '../types/glyph_types.ts';
import { inferPositionType, resolveCanonicalSigil, type GenericSigilLike } from './sigil_resolver.ts';

export type {
  SlotSolidityAnalysis,
  SlotAccuracies,
  SlotErrorDetail,
  SolidityAnalysis,
  SolidityOptions,
  SolidityCompositionAnalysis,
  CanvasSigilError,
};

export type SigilLookupPool = Record<string, Sigil | GenericSigilLike> | (Sigil | GenericSigilLike)[];

/** Normalizes confidence to 0..1 range (handling both 0.85 and 85%). */
function normalizeConf(conf?: number | null): number | undefined {
  if (conf === undefined || conf === null || Number.isNaN(conf)) return undefined;
  return conf > 1 ? conf / 100 : conf;
}

/**
 * Detailed analysis of glyph solidity.
 * A glyph is "solid" when:
 *  1. Central effector slot is filled and accuracy >= 35%.
 *  2. At least 1 cardinal position slot (1-4) is filled with one uniform PositionType ('projection' or 'station') and accuracy >= 25%.
 *  3. All 4 diagonal form slots are filled with one uniform FormType and accuracy >= 35%.
 */
export function analyzeSolidity(
  glyph: GlyphBase,
  sigilLookup: SigilLookupPool,
  accuracies?: SlotAccuracies,
  options?: SolidityOptions
): SolidityAnalysis {
  const comp = glyph.composition;
  const reasons: string[] = [];
  const lowAccuracySlots: string[] = [];
  const recordedAccuracies: Record<string, number> = {};
  const slotErrors: Record<string, SlotErrorDetail[]> = {};
  const ACCURACY_THRESHOLD = 0.35;
  const allowStrokeShortcut = options?.allowStrokeShortcut ?? true;

  const addSlotError = (slotKey: string, type: SlotErrorDetail['type'], message: string) => {
    if (!slotErrors[slotKey]) slotErrors[slotKey] = [];
    slotErrors[slotKey].push({ type, message });
  };

  const slots: SlotSolidityAnalysis = {
    effector: false,
    directions: {
      top: false,
      right: false,
      bottom: false,
      left: false,
    },
    formAugmentors: {
      topLeft: false,
      topRight: false,
      bottomLeft: false,
      bottomRight: false,
    },
  };

  if (!comp) {
    return {
      isSolid: false,
      slots,
      reasons: ['No composition provided'],
      lowAccuracySlots,
      accuracies: recordedAccuracies,
      slotErrors,
    };
  }

  // Client-side convenience shortcut when re-saving a glyph that already carries vector strokes.
  // Server endpoints disable this (`allowStrokeShortcut: false`) so clients cannot bypass slot rules.
  if (allowStrokeShortcut && Array.isArray(comp.strokes) && comp.strokes.length > 0) {
    const hasElement = Boolean(glyph.element || comp.effector?.element);
    if (!hasElement) {
      return {
        isSolid: false,
        slots,
        reasons: ['Glyph must have a valid elemental affinity'],
        formType: null,
        lowAccuracySlots,
        accuracies: recordedAccuracies,
        slotErrors,
      };
    }
    const allSlotsTrue: SlotSolidityAnalysis = {
      effector: true,
      directions: { top: true, right: true, bottom: true, left: true },
      formAugmentors: { topLeft: true, topRight: true, bottomLeft: true, bottomRight: true },
    };
    return {
      isSolid: true,
      slots: allSlotsTrue,
      reasons: [],
      formType: null,
      lowAccuracySlots: [],
      accuracies: {},
      slotErrors: {},
    };
  }

  // Lookup helper supporting Array or Record and canonical aliasing
  const getSigil = (id?: string): (Sigil | GenericSigilLike) | undefined => {
    if (!id) return undefined;
    return resolveCanonicalSigil<GenericSigilLike>(id, sigilLookup as GenericSigilLike[] | Record<string, GenericSigilLike>);
  };

  const readSigilType = (s: Sigil | GenericSigilLike): string | undefined =>
    ('sigilType' in s ? s.sigilType : undefined) ?? ('sigil_type' in s ? (s as GenericSigilLike).sigil_type : undefined);

  const readAugmentorType = (s: Sigil | GenericSigilLike): string | undefined =>
    ('augmentorType' in s ? s.augmentorType : undefined) ?? ('augmentor_type' in s ? (s as GenericSigilLike).augmentor_type : undefined);

  const readFormType = (s: Sigil | GenericSigilLike): FormType | undefined =>
    (('formType' in s ? s.formType : undefined) ?? ('form_type' in s ? (s as GenericSigilLike).form_type : undefined)) as FormType | undefined;

  const readElementId = (s: Sigil | GenericSigilLike): string | undefined =>
    ('elementId' in s ? s.elementId : undefined) ?? ('element_id' in s ? (s as GenericSigilLike).element_id : undefined);

  // 1. Validate Central Effector
  if (!comp.effector || !comp.effector.sigilId) {
    reasons.push('Missing central Effector');
    addSlotError('effector', 'missing', 'Missing central Effector');
  } else {
    const effectorSigil = getSigil(comp.effector.sigilId);
    if (!effectorSigil) {
      reasons.push(`Unknown effector sigil: ${comp.effector.sigilId}`);
      addSlotError('effector', 'type_mismatch', `Unknown effector sigil: ${comp.effector.sigilId}`);
    } else {
      const sigilType = readSigilType(effectorSigil);
      if (effectorSigil.type !== 'effector' && sigilType !== 'effector') {
        reasons.push(`Sigil in center is not an effector (type: ${sigilType || effectorSigil.type})`);
        addSlotError(
          'effector',
          'type_mismatch',
          `Center requires an Effector sigil, but found ${sigilType || effectorSigil.type}.`
        );
      } else if (!('element' in effectorSigil && effectorSigil.element) && !readElementId(effectorSigil) && !comp.effector.element && !glyph.element) {
        reasons.push('Effector must specify a valid elemental affinity');
        addSlotError('effector', 'type_mismatch', 'Effector has no assigned element.');
      } else {
        slots.effector = true;
      }
    }
  }

  // Check Effector Accuracy
  const effectorConf = normalizeConf(accuracies?.effector ?? comp.effector?.confidence);
  if (effectorConf !== undefined) {
    recordedAccuracies.effector = effectorConf;
    if (effectorConf < ACCURACY_THRESHOLD) {
      lowAccuracySlots.push('effector');
      reasons.push(`Effector accuracy is too low (${(effectorConf * 100).toFixed(1)}% < ${ACCURACY_THRESHOLD * 100}%)`);
      addSlotError(
        'effector',
        'low_accuracy',
        `Effector recognition accuracy is low (${(effectorConf * 100).toFixed(0)}%). Refine strokes.`
      );
    }
  }

  // 2. Validate Cardinal Directions (top, right, bottom, left) — 1 to 4 filled slots, uniform PositionType
  const dirKeys = ['top', 'right', 'bottom', 'left'] as const;
  let filledCardinalCount = 0;
  const positionTypeCount: Record<string, number> = {};

  for (const dir of dirKeys) {
    const slot = comp.directions?.[dir];
    if (!slot || !slot.sigilId) continue;
    const sigil = getSigil(slot.sigilId);
    if (!sigil) continue;
    const sigilType = readSigilType(sigil);
    const augmentorType = readAugmentorType(sigil);
    if (sigilType === 'position' || (sigil.type === 'augmentor' && augmentorType === 'position')) {
      const posType = slot.positionType ?? inferPositionType(sigil);
      positionTypeCount[posType] = (positionTypeCount[posType] ?? 0) + 1;
    }
  }

  let targetPositionType: PositionType | null = null;
  for (const [pt, count] of Object.entries(positionTypeCount)) {
    if (!targetPositionType || count > (positionTypeCount[targetPositionType] ?? 0)) {
      targetPositionType = pt as PositionType;
    }
  }

  for (const dir of dirKeys) {
    const slot = comp.directions?.[dir];
    if (!slot || !slot.sigilId) {
      // Partial cardinals (1-3 slots) are valid; individual empty cardinal slots are not errors
      continue;
    }

    filledCardinalCount++;

    const sigil = getSigil(slot.sigilId);
    if (!sigil) {
      reasons.push(`Unknown sigil for direction ${dir}: ${slot.sigilId}`);
      addSlotError(dir, 'type_mismatch', `Unknown sigil: ${slot.sigilId}`);
      continue;
    }

    const sigilType = readSigilType(sigil);
    const augmentorType = readAugmentorType(sigil);
    const isPositionSigil = sigilType === 'position' || (sigil.type === 'augmentor' && augmentorType === 'position');
    if (!isPositionSigil) {
      reasons.push(`Sigil in ${dir} is not a position augmentor`);
      addSlotError(
        dir,
        'type_mismatch',
        `Position anchor requires a Projection or Station sigil, but found ${sigilType || sigil.type}.`
      );
      continue;
    }

    const resolvedPosType: PositionType = slot.positionType ?? inferPositionType(sigil);
    if (targetPositionType && targetPositionType !== resolvedPosType) {
      reasons.push(
        `Position mismatch: slot ${dir} has ${resolvedPosType}, but expected uniform ${targetPositionType}`
      );
      addSlotError(
        dir,
        'position_mismatch',
        `Mixed position sigils detected. Use either all Projection or all Station anchors.`
      );
      continue;
    }

    slots.directions[dir] = true;

    // Check Direction Accuracy
    const dirConf = normalizeConf((accuracies as Record<string, number>)?.[dir] ?? slot.confidence);
    if (dirConf !== undefined) {
      recordedAccuracies[dir] = dirConf;
      if (dirConf < ACCURACY_THRESHOLD - 0.10) {
        lowAccuracySlots.push(dir);
        reasons.push(`${dir} anchor accuracy is too low (${(dirConf * 100).toFixed(1)}% < ${(ACCURACY_THRESHOLD - 0.10) * 100}%)`);
        addSlotError(
          dir,
          'low_accuracy',
          `${dir.charAt(0).toUpperCase() + dir.slice(1)} anchor accuracy is low (${(dirConf * 100).toFixed(0)}%).`
        );
      }
    }
  }

  if (filledCardinalCount === 0) {
    reasons.push('At least one cardinal position anchor (Projection or Station) is required');
    addSlotError('top', 'missing', 'Draw at least one Projection or Station anchor in a cardinal slot.');
  }

  // 3. Validate Diagonal Form Augmentors (topLeft, topRight, bottomLeft, bottomRight)
  const formKeys = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const;
  const formTypeCount: Record<string, number> = {};
  let validFormCount = 0;

  for (const f of formKeys) {
    const slot = comp.formAugmentors?.[f];
    if (!slot || !slot.sigilId) continue;
    const sigil = getSigil(slot.sigilId);
    if (!sigil) continue;
    const sigilType = readSigilType(sigil);
    const augmentorType = readAugmentorType(sigil);
    if (sigilType === 'form' || (sigil.type === 'augmentor' && augmentorType === 'form')) {
      const ft = readFormType(sigil);
      if (ft) {
        formTypeCount[ft] = (formTypeCount[ft] ?? 0) + 1;
        validFormCount++;
      }
    }
  }

  let targetFormType: FormType | null = null;
  let maxFormCount = 0;
  let hasMajorityTie = false;
  for (const [ft, count] of Object.entries(formTypeCount)) {
    if (count > maxFormCount) {
      maxFormCount = count;
      targetFormType = ft as FormType;
      hasMajorityTie = false;
    } else if (count === maxFormCount) {
      hasMajorityTie = true;
    }
  }
  const hasStrictFormMajority = !hasMajorityTie && maxFormCount > validFormCount / 2;

  for (const f of formKeys) {
    const slot = comp.formAugmentors?.[f];
    if (!slot || !slot.sigilId) {
      reasons.push(`Missing diagonal form augmentor: ${f}`);
      addSlotError(f, 'missing', `Missing form augmentor: ${f}`);
      continue;
    }

    const sigil = getSigil(slot.sigilId);
    if (!sigil) {
      reasons.push(`Unknown sigil for form slot ${f}: ${slot.sigilId}`);
      addSlotError(f, 'type_mismatch', `Unknown sigil: ${slot.sigilId}`);
      continue;
    }

    const sigilType = readSigilType(sigil);
    const augmentorType = readAugmentorType(sigil);
    const isFormSigil = sigilType === 'form' || (sigil.type === 'augmentor' && augmentorType === 'form');
    if (!isFormSigil) {
      reasons.push(`Sigil in ${f} is not a form augmentor`);
      addSlotError(f, 'type_mismatch', `Form slot requires a Form augmentor, but found ${sigilType || sigil.type}.`);
      continue;
    }

    const currentFormType = readFormType(sigil);
    if (!currentFormType) {
      reasons.push(`Form augmentor in ${f} has no formType specified`);
      addSlotError(f, 'form_mismatch', `Form sigil is not recognised`);
      continue;
    }

    // If there is no strict majority (e.g. 2-2 tie), flag mismatched corners;
    // otherwise majority wins and the minority corner does not block solidity.
    if (!hasStrictFormMajority && targetFormType && currentFormType !== targetFormType) {
      reasons.push(
        `Form mismatch: slot ${f} has ${currentFormType}, no majority form type resolved`
      );
      addSlotError(
        f,
        'form_mismatch',
        `Mixed form types with no majority. Use at least 3 matching corners.`
      );
      continue;
    }

    slots.formAugmentors[f] = true;

    // Check Form Accuracy
    const formConf = normalizeConf((accuracies as Record<string, number>)?.[f] ?? slot.confidence);
    if (formConf !== undefined) {
      recordedAccuracies[f] = formConf;
      if (formConf < ACCURACY_THRESHOLD) {
        lowAccuracySlots.push(f);
        reasons.push(`${f} form accuracy is too low (${(formConf * 100).toFixed(1)}% < ${ACCURACY_THRESHOLD * 100}%)`);
        addSlotError(
          f,
          'low_accuracy',
          `Corner form accuracy is low (${(formConf * 100).toFixed(0)}%).`
        );
      }
    }
  }

  // Solidity Verdict: effector, at least 1 valid cardinal anchor, all 4 corner forms, and no accuracy/mismatch errors
  const isSolidVerdict =
    slots.effector &&
    Object.values(slots.directions).some(Boolean) &&
    Object.values(slots.formAugmentors).every(Boolean) &&
    lowAccuracySlots.length === 0 &&
    reasons.length === 0;

  return {
    isSolid: isSolidVerdict,
    slots,
    reasons,
    formType: targetFormType,
    positionType: targetPositionType,
    lowAccuracySlots,
    accuracies: recordedAccuracies,
    slotErrors,
  };
}

/**
 * Returns full SolidityAnalysis for a glyph.
 */
export function isSolid(
  glyph: GlyphBase,
  sigilLookup: SigilLookupPool,
  accuracies?: SlotAccuracies,
  options?: SolidityOptions
): SolidityAnalysis {
  return analyzeSolidity(glyph, sigilLookup, accuracies, options);
}

// ==========================================
// Shared Helpers for Glyph Composition Analysis
// ==========================================

/**
 * Universal Sigil ID resolver that maps labels, aliases, and cardinal symbols to canonical IDs.
 */
export function defaultResolveSigilId(
  label: string | null | undefined,
  sigils: (Sigil | GenericSigilLike)[]
): string | undefined {
  if (!label) return undefined;
  const resolved = resolveCanonicalSigil<GenericSigilLike>(label, sigils as GenericSigilLike[]);
  return resolved ? resolved.id : label;
}

/**
 * Converts a composition analysis from ML recognition into a standardized GlyphComposition object.
 */
export function buildCompositionFromAnalysis(
  analysis: SolidityCompositionAnalysis,
  resolveSigilId: (label?: string | null) => string | undefined,
  element?: Element
): GlyphComposition {
  const buildDirSlot = (crop?: SolidityCompositionAnalysis['semanticCrops'][string]) => {
    if (!crop?.dataUrl) return undefined;
    const rawLabel = crop.recognition.label || 'Projection';
    const sigilId = crop.recognition.sigilId || resolveSigilId(rawLabel);
    const hay = `${sigilId ?? ''} ${rawLabel}`.toLowerCase();
    const positionType: PositionType = hay.includes('station') ? 'station' : 'projection';
    return {
      sigilId,
      label: rawLabel,
      positionType,
      confidence: crop.recognition.confidence ?? 0.88,
      customCrop: crop.dataUrl,
    };
  };

  return {
    effector: {
      sigilId: analysis.semanticCrops.effector?.recognition.sigilId || resolveSigilId(analysis.semanticCrops.effector?.recognition.label),
      label: analysis.semanticCrops.effector?.recognition.label || undefined,
      element,
      confidence: analysis.semanticCrops.effector?.recognition.confidence ?? undefined,
      customCrop: analysis.semanticCrops.effector?.dataUrl || undefined,
    },
    directions: {
      top: buildDirSlot(analysis.semanticCrops.top),
      right: buildDirSlot(analysis.semanticCrops.right),
      bottom: buildDirSlot(analysis.semanticCrops.bottom),
      left: buildDirSlot(analysis.semanticCrops.left),
    },
    formAugmentors: {
      topLeft: analysis.semanticCrops.topLeft?.dataUrl
        ? {
          sigilId: analysis.semanticCrops.topLeft.recognition.sigilId || resolveSigilId(analysis.semanticCrops.topLeft.recognition.label),
          label: analysis.semanticCrops.topLeft.recognition.label || 'Form Augmentor',
          confidence: analysis.semanticCrops.topLeft.recognition.confidence ?? undefined,
          customCrop: analysis.semanticCrops.topLeft.dataUrl,
        }
        : undefined,
      topRight: analysis.semanticCrops.topRight?.dataUrl
        ? {
          sigilId: analysis.semanticCrops.topRight.recognition.sigilId || resolveSigilId(analysis.semanticCrops.topRight.recognition.label),
          label: analysis.semanticCrops.topRight.recognition.label || 'Form Augmentor',
          confidence: analysis.semanticCrops.topRight.recognition.confidence ?? undefined,
          customCrop: analysis.semanticCrops.topRight.dataUrl,
        }
        : undefined,
      bottomLeft: analysis.semanticCrops.bottomLeft?.dataUrl
        ? {
          sigilId: analysis.semanticCrops.bottomLeft.recognition.sigilId || resolveSigilId(analysis.semanticCrops.bottomLeft.recognition.label),
          label: analysis.semanticCrops.bottomLeft.recognition.label || 'Form Augmentor',
          confidence: analysis.semanticCrops.bottomLeft.recognition.confidence ?? undefined,
          customCrop: analysis.semanticCrops.bottomLeft.dataUrl,
        }
        : undefined,
      bottomRight: analysis.semanticCrops.bottomRight?.dataUrl
        ? {
          sigilId: analysis.semanticCrops.bottomRight.recognition.sigilId || resolveSigilId(analysis.semanticCrops.bottomRight.recognition.label),
          label: analysis.semanticCrops.bottomRight.recognition.label || 'Form Augmentor',
          confidence: analysis.semanticCrops.bottomRight.recognition.confidence ?? undefined,
          customCrop: analysis.semanticCrops.bottomRight.dataUrl,
        }
        : undefined,
    },
  };
}

/**
 * Extracts a slot key -> confidence percentage map from a composition analysis.
 */
export function buildAccuraciesFromAnalysis(
  analysis: SolidityCompositionAnalysis
): Record<string, number> {
  const accuracies: Record<string, number> = {};

  if (analysis.semanticCrops.effector?.recognition.confidence != null) {
    accuracies.effector = analysis.semanticCrops.effector.recognition.confidence;
  }

  const dirKeys = ['top', 'right', 'bottom', 'left'] as const;
  for (const key of dirKeys) {
    const conf = analysis.semanticCrops[key]?.recognition.confidence;
    if (conf != null) accuracies[key] = conf;
  }

  const formKeys = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const;
  for (const key of formKeys) {
    const conf = analysis.semanticCrops[key]?.recognition.confidence;
    if (conf != null) accuracies[key] = conf;
  }

  return accuracies;
}

/**
 * All-in-one helper: builds composition and accuracy map, then analyzes solidity.
 */
export function checkSolidityFromAnalysis(
  analysis: SolidityCompositionAnalysis,
  sigils: (Sigil | GenericSigilLike)[],
  resolveSigilId: (label?: string | null) => string | undefined,
  opts?: { tier?: number; element?: Element; allowStrokeShortcut?: boolean }
): SolidityAnalysis {
  const comp = buildCompositionFromAnalysis(analysis, resolveSigilId, opts?.element);
  const accuracies = buildAccuraciesFromAnalysis(analysis);
  return isSolid(
    {
      id: 'preview',
      tier: opts?.tier ?? 1,
      composition: comp,
      element: opts?.element,
    },
    sigils,
    accuracies,
    opts?.allowStrokeShortcut !== undefined ? { allowStrokeShortcut: opts.allowStrokeShortcut } : undefined
  );
}

/**
 * Extracts all faulty sigils and their canvas bounding boxes from semantic analysis & solidity result.
 */
export function getCanvasSigilErrors(
  analysis: SolidityCompositionAnalysis | null | undefined,
  solidity: SolidityAnalysis | null | undefined
): CanvasSigilError[] {
  if (!analysis) return [];
  const results: CanvasSigilError[] = [];

  const unionBBox = (bboxes: BoundingBox[]) => {
    if (bboxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
    const minX = Math.min(...bboxes.map((b) => b.x));
    const minY = Math.min(...bboxes.map((b) => b.y));
    const maxX = Math.max(...bboxes.map((b) => b.x + b.width));
    const maxY = Math.max(...bboxes.map((b) => b.y + b.height));
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  };

  const getSlotError = (slotKey: string, slotCrop: any, fallbackTitle: string): CanvasSigilError | null => {
    const slotErrors = solidity?.slotErrors?.[slotKey] || [];
    const nonMissingError = slotErrors.find((e) => e.type !== 'missing');

    const label = slotCrop?.recognition?.label;
    const conf = slotCrop?.recognition?.confidence;

    if (nonMissingError) {
      return {
        key: slotKey,
        title: fallbackTitle,
        label: label || 'Sigil',
        errorType: nonMissingError.type,
        message: nonMissingError.message,
        confidence: conf,
        bbox: { x: 0, y: 0, width: 0, height: 0 },
      };
    }

    // Check if user drew a symbol in this slot, but it was unrecognized by ML
    if (!label && slotCrop?.dataUrl) {
      return {
        key: slotKey,
        title: fallbackTitle,
        label: 'Unrecognized',
        errorType: 'unrecognized',
        message: `Unrecognized symbol in ${fallbackTitle.toLowerCase()}.`,
        confidence: null,
        bbox: { x: 0, y: 0, width: 0, height: 0 },
      };
    }

    return null;
  };

  // 1. Effector
  if (analysis.spatial?.effectorComponents && analysis.spatial.effectorComponents.length > 0) {
    const err = getSlotError('effector', analysis.semanticCrops?.effector, 'Effector');
    if (err) {
      err.bbox = unionBBox(analysis.spatial.effectorComponents.map((c) => c.bbox));
      results.push(err);
    }
  }

  // 2. Directions & Cardinal Length Proportionality Check
  const effBBox =
    analysis.effectorBBox ||
    (analysis.spatial?.effectorComponents?.length
      ? unionBBox(analysis.spatial.effectorComponents.map((c) => c.bbox))
      : null);
  const effSpan = effBBox ? Math.max(effBBox.width, effBBox.height) : 0;

  const formKeys = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const;
  const missingForms = formKeys.filter((f) => {
    const comps = analysis.spatial?.forms?.[f];
    return !comps || comps.length === 0;
  });

  const adjacentForms: Record<'top' | 'right' | 'bottom' | 'left', (typeof formKeys)[number][]> = {
    top: ['topLeft', 'topRight'],
    bottom: ['bottomLeft', 'bottomRight'],
    left: ['topLeft', 'bottomLeft'],
    right: ['topRight', 'bottomRight'],
  };

  const dirKeys = ['top', 'right', 'bottom', 'left'] as const;
  for (const d of dirKeys) {
    const crop = analysis.spatial?.directions?.[d];
    if (crop) {
      const title = d.charAt(0).toUpperCase() + d.slice(1) + ' Anchor';
      const err = getSlotError(d, analysis.semanticCrops?.[d], title);
      if (err) {
        err.bbox = crop.bbox;
        results.push(err);
      } else if (effSpan >= 30) {
        const arrowLength = d === 'top' || d === 'bottom' ? crop.bbox.height : crop.bbox.width;
        const hasMissingAdjacentForm = adjacentForms[d].some((f) => missingForms.includes(f));
        const isTooShort = arrowLength < effSpan * 0.45;

        if (isTooShort && hasMissingAdjacentForm) {
          results.push({
            key: `${d}-too-short`,
            title,
            label: 'Anchor Too Short',
            errorType: 'cardinal_too_short',
            message: `${title} arrow is too short (${Math.round(arrowLength)}px vs ${Math.round(effSpan)}px effector). Extend it closer to the center to frame the missing corner form.`,
            confidence: null,
            bbox: crop.bbox,
          });
        }
      }
    }
  }

  // 3. Forms
  for (const f of formKeys) {
    const comps = analysis.spatial?.forms?.[f];
    if (comps && comps.length > 0) {
      const title = f.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());
      const err = getSlotError(f, analysis.semanticCrops?.[f], title);
      if (err) {
        err.bbox = unionBBox(comps.map((c) => c.bbox));
        results.push(err);
      }
    }
  }

  // 4. Missing Slot Errors (individual popups for empty/unfulfilled required slots)
  if (solidity?.slotErrors) {
    const cx = analysis.spatial?.center?.x ?? 250;
    const cy = analysis.spatial?.center?.y ?? 250;
    const region = analysis.spatial?.region;
    const r = region ? Math.max(90, Math.min(region.right - region.left, region.bottom - region.top) * 0.42) : 130;

    const canonicalSlots: Record<string, { title: string; x: number; y: number }> = {
      effector: { title: 'Center Effector', x: cx, y: cy },
      top: { title: 'North Anchor', x: cx, y: cy - r * 0.8 },
      bottom: { title: 'South Anchor', x: cx, y: cy + r * 0.8 },
      left: { title: 'West Anchor', x: cx - r * 0.8, y: cy },
      right: { title: 'East Anchor', x: cx + r * 0.8, y: cy },
      topLeft: { title: 'Northwest Form', x: cx - r * 0.6, y: cy - r * 0.6 },
      topRight: { title: 'Northeast Form', x: cx + r * 0.6, y: cy - r * 0.6 },
      bottomLeft: { title: 'Southwest Form', x: cx - r * 0.6, y: cy + r * 0.6 },
      bottomRight: { title: 'Southeast Form', x: cx + r * 0.6, y: cy + r * 0.6 },
    };

    for (const [slotKey, errors] of Object.entries(solidity.slotErrors)) {
      if (results.some((res) => res.key === slotKey)) continue;
      const missingErr = errors.find((e) => e.type === 'missing');
      if (missingErr) {
        const slotInfo = canonicalSlots[slotKey] || {
          title: slotKey.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase()),
          x: cx,
          y: cy,
        };
        results.push({
          key: slotKey,
          title: slotInfo.title,
          label: 'Missing Slot',
          errorType: 'missing',
          message: missingErr.message,
          confidence: null,
          bbox: {
            x: Math.round(slotInfo.x - 22),
            y: Math.round(slotInfo.y - 22),
            width: 44,
            height: 44,
          },
        });
      }
    }
  }

  return results;
}
