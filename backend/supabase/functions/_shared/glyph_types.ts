export * from './generated/types/glyph_types.ts';
export * from './generated/types/phenomenon_types.ts';

import type { AugmentorType, Element, FormType, PositionType, SigilKind, SigilType } from './generated/types/glyph_types.ts';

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
  positionType?: PositionType;
  formType?: FormType;
}
