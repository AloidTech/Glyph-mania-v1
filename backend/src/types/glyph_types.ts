export * from '../../../shared/src/types/glyph_types.js';
export * from '../../../shared/src/types/phenomenon_types.js';

import type { AugmentorType, Element, FormType, SigilKind, SigilType } from '../../../shared/src/types/glyph_types.js';

export interface AdminSigilItem {
  id: string;
  label: string;
  type: SigilKind;
  sigilType?: SigilType;
  tier: number;
  description: string;
  svgPath: string;
  coverAsset?: string;
  element?: Element;
  elementId?: string;
  augmentorType?: AugmentorType;
  formType?: FormType;
}
