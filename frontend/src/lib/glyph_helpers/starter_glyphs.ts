/**
 * @file starter_glyphs.ts
 * @description Default Sanctuary glyphs used to seed an empty hotbar.
 * Lives in lib/ (not in a component) so stores and Phaser scenes can import it
 * without creating component <-> store import cycles.
 */

import type { WorkshopGlyph } from '../../types/glyph_types';

export const STARTER_TESTING_GLYPHS: WorkshopGlyph[] = [
  {
    id: 'starter-fire-dash',
    name: 'Ignis Dash',
    description: 'High-velocity piercing flame projectile.',
    element: 'fire',
    tier: 1,
    author: 'Sanctuary',
    isPublic: true,
    createdAt: 'Default',
    confidenceScore: 0.98,
    coverAsset: '/sigils/svg/eff-fire.svg',
    composition: {
      effector: { sigilId: 'eff-fire', label: 'Fire Effector', element: 'fire' },
      directions: {
        right: { sigilId: 'pos-right', label: 'East' },
      },
      formAugmentors: {
        topLeft: { sigilId: 'form-dash', label: 'Dash', formType: 'dash' },
      },
      strokes: [],
    },
  },
  {
    id: 'starter-water-vortex',
    name: 'Aqua Vortex',
    description: 'Whirling vortex drawing surrounding energy inward.',
    element: 'water',
    tier: 1,
    author: 'Sanctuary',
    isPublic: true,
    createdAt: 'Default',
    confidenceScore: 0.95,
    coverAsset: '/sigils/svg/eff-water.svg',
    composition: {
      effector: { sigilId: 'eff-water', label: 'Water Effector', element: 'water' },
      directions: {
        top: { sigilId: 'pos-up', label: 'North' },
        bottom: { sigilId: 'pos-down', label: 'South' },
      },
      formAugmentors: {
        topLeft: { sigilId: 'form-whirl', label: 'Whirl', formType: 'whirl' },
      },
      strokes: [],
    },
  },
  {
    id: 'starter-earth-aegis',
    name: 'Terra Aegis',
    description: 'Dense earthen bastion focused along cardinal anchors.',
    element: 'earth',
    tier: 1,
    author: 'Sanctuary',
    isPublic: true,
    createdAt: 'Default',
    confidenceScore: 0.92,
    coverAsset: '/sigils/svg/eff-earth.svg',
    composition: {
      effector: { sigilId: 'eff-earth', label: 'Earth Effector', element: 'earth' },
      directions: {
        top: { sigilId: 'pos-up', label: 'North' },
        right: { sigilId: 'pos-right', label: 'East' },
        bottom: { sigilId: 'pos-down', label: 'South' },
        left: { sigilId: 'pos-left', label: 'West' },
      },
      formAugmentors: {
        topLeft: { sigilId: 'form-compress', label: 'Compress', formType: 'compress' },
      },
      strokes: [],
    },
  },
  {
    id: 'starter-air-gale',
    name: 'Zephyr Gale',
    description: 'Swift atmospheric burst propelling caster in chosen heading.',
    element: 'air',
    tier: 1,
    author: 'Sanctuary',
    isPublic: true,
    createdAt: 'Default',
    confidenceScore: 0.91,
    coverAsset: '/sigils/svg/eff-air.svg',
    composition: {
      effector: { sigilId: 'eff-air', label: 'Air Effector', element: 'air' },
      directions: {
        top: { sigilId: 'pos-up', label: 'North' },
        right: { sigilId: 'pos-right', label: 'East' },
      },
      formAugmentors: {
        topLeft: { sigilId: 'form-dash', label: 'Dash', formType: 'dash' },
      },
      strokes: [],
    },
  },
  {
    id: 'starter-fire-orb',
    name: 'Ignis Orb',
    description: 'Blazing fireball projectile with trailing ember wake.',
    element: 'fire',
    tier: 1,
    author: 'Sanctuary',
    isPublic: true,
    createdAt: 'Default',
    confidenceScore: 0.96,
    coverAsset: '/sigils/svg/eff-fire.svg',
    composition: {
      effector: { sigilId: 'eff-fire', label: 'Fire Effector', element: 'fire' },
      directions: {
        right: { sigilId: 'pos-right', label: 'East' },
      },
      formAugmentors: {
        topLeft: { sigilId: 'form-condense', label: 'Condense', formType: 'condense' },
      },
      strokes: [],
    },
  },
  {
    id: 'starter-fire-beacon',
    name: 'Ignis Beacon',
    description: 'Stationary hovering plasma sphere pulsating with heat.',
    element: 'fire',
    tier: 1,
    author: 'Sanctuary',
    isPublic: true,
    createdAt: 'Default',
    confidenceScore: 0.94,
    coverAsset: '/sigils/svg/eff-fire.svg',
    composition: {
      effector: { sigilId: 'eff-fire', label: 'Fire Effector', element: 'fire' },
      directions: {
        top: { sigilId: 'pos-up', label: 'North' },
        right: { sigilId: 'pos-right', label: 'East' },
        bottom: { sigilId: 'pos-down', label: 'South' },
        left: { sigilId: 'pos-left', label: 'West' },
      },
      formAugmentors: {
        topLeft: { sigilId: 'form-condense', label: 'Condense', formType: 'condense' },
      },
      strokes: [],
    },
  },
  {
    id: 'starter-air-tornado',
    name: 'Tempest Vortex',
    description: 'Horizontal swirling wind vortex launched from the parchment toward targets.',
    element: 'air',
    tier: 1,
    author: 'Sanctuary',
    isPublic: true,
    createdAt: 'Default',
    confidenceScore: 0.93,
    coverAsset: '/sigils/svg/eff-air.svg',
    composition: {
      effector: { sigilId: 'eff-air', label: 'Air Effector', element: 'air' },
      directions: {
        right: { sigilId: 'pos-right', label: 'East' },
      },
      formAugmentors: {
        topLeft: { sigilId: 'form-whirl', label: 'Whirl', formType: 'whirl' },
      },
      strokes: [],
    },
  },
  {
    id: 'starter-earth-rampart-wave',
    name: 'Terra Surge Wall',
    description: 'Advancing basalt fortress wave compressed to plow enemies back.',
    element: 'earth',
    tier: 1,
    author: 'Sanctuary',
    isPublic: true,
    createdAt: 'Default',
    confidenceScore: 0.92,
    coverAsset: '/sigils/svg/eff-earth.svg',
    composition: {
      effector: { sigilId: 'eff-earth', label: 'Earth Effector', element: 'earth' },
      directions: {
        right: { sigilId: 'pos-right', label: 'East' },
      },
      formAugmentors: {
        topLeft: { sigilId: 'form-compress', label: 'Compress', formType: 'compress' },
      },
      strokes: [],
    },
  },
];
