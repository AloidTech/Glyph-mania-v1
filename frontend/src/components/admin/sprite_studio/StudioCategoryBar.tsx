import React from 'react';
import {
  UserIcon,
  FireIcon,
  DropIcon,
  MountainsIcon,
  WindIcon,
  SparkleIcon,
  PackageIcon,
  FolderOpenIcon,
} from '@phosphor-icons/react';
import {
  SpriteAssetCategory,
  PhenomenonShapePreset,
} from '../../../lib/sprites/spriteProcessor';
import { ElementTag } from '../../../lib/stores/spriteStudioSettingsStore';
import './sprite_studio.css';

interface StudioCategoryBarProps {
  assetCategory: SpriteAssetCategory;
  onCategoryChange: (cat: SpriteAssetCategory) => void;
  phenomenonShape: PhenomenonShapePreset;
  onShapeChange: (shape: PhenomenonShapePreset) => void;
  elementTag: ElementTag;
  onElementChange: (el: ElementTag) => void;
  assetNamePrefix: string;
  onPrefixChange: (prefix: string) => void;
}

const SHAPE_OPTIONS: { id: PhenomenonShapePreset; label: string; hint: string }[] = [
  { id: 'SPHERE', label: 'Sphere / Orb', hint: 'Centered radial burst or projectile' },
  { id: 'RING_VORTEX', label: 'Ring Vortex', hint: 'Side-view cylindrical tornado column' },
  { id: 'LANCE_RAY', label: 'Spear / Lance', hint: 'East-facing piercing ray or projectile' },
  { id: 'WALL', label: 'Wall / Barrier', hint: 'Ground-anchored wall barrier (stationary or surging wave)' },
  { id: 'STATIONARY', label: 'Stationary Zone / Wall', hint: 'Ground-baseline anchored barrier' },
];

const ELEMENT_OPTIONS: { id: ElementTag; label: string; color: string }[] = [
  { id: 'fire', label: 'Fire', color: '#ef4444' },
  { id: 'water', label: 'Water', color: '#38bdf8' },
  { id: 'earth', label: 'Earth', color: '#b45309' },
  { id: 'air', label: 'Air', color: '#a5f3fc' },
  { id: 'neutral', label: 'Neutral', color: '#cbd5e1' },
];

export const StudioCategoryBar: React.FC<StudioCategoryBarProps> = ({
  assetCategory,
  onCategoryChange,
  phenomenonShape,
  onShapeChange,
  elementTag,
  onElementChange,
  assetNamePrefix,
  onPrefixChange,
}) => {
  const targetDir =
    assetCategory === 'PHENOMENON'
      ? 'frontend/public/sprites/phenomena/'
      : assetCategory === 'ITEM'
      ? 'frontend/public/sprites/items/'
      : assetCategory === 'CHARACTER'
      ? 'frontend/public/sprites/characters/alex/'
      : 'frontend/public/sprites/';

  const renderElementIcon = (el: ElementTag, color: string) => {
    if (el === 'fire') return <FireIcon size={13} color={color} weight="fill" />;
    if (el === 'water') return <DropIcon size={13} color={color} weight="fill" />;
    if (el === 'earth') return <MountainsIcon size={13} color={color} weight="fill" />;
    if (el === 'air') return <WindIcon size={13} color={color} weight="bold" />;
    return <SparkleIcon size={13} color={color} weight="fill" />;
  };

  return (
    <div className="studio-category-bar">
      {/* Row 1: Workflow Category Switcher & Target Asset Prefix */}
      <div className="studio-category-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#94a3b8', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            Workflow Mode:
          </span>
          <div className="studio-pill-group">
            <button
              type="button"
              onClick={() => onCategoryChange('CHARACTER')}
              className={`studio-pill-btn ${assetCategory === 'CHARACTER' ? 'active-blue' : ''}`}
              title="8-way compass & walk/action cycles anchored at foot baseline"
            >
              <UserIcon size={14} weight="bold" />
              Character
            </button>
            <button
              type="button"
              onClick={() => onCategoryChange('PHENOMENON')}
              className={`studio-pill-btn ${assetCategory === 'PHENOMENON' ? 'active-amber' : ''}`}
              title="Phenomenon spells & VFX spritesheets (Spheres, Vortices, Spears, Walls)"
            >
              <FireIcon size={14} weight="bold" />
              Phenomenon (Spell / VFX)
            </button>
            <button
              type="button"
              onClick={() => onCategoryChange('ITEM')}
              className={`studio-pill-btn ${assetCategory === 'ITEM' ? 'active-green' : ''}`}
              title="Individual items, scrolls, & prop icons centered with crisp alpha"
            >
              <PackageIcon size={14} weight="bold" />
              Item / Prop
            </button>
            <button
              type="button"
              onClick={() => onCategoryChange('GENERAL')}
              className={`studio-pill-btn ${assetCategory === 'GENERAL' ? 'active-purple' : ''}`}
              title="Freeform sprite normalization & scaling"
            >
              <SparkleIcon size={14} weight="bold" />
              General Sprite
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span>Export Prefix:</span>
            <input
              type="text"
              value={assetNamePrefix}
              onChange={(e) => onPrefixChange(e.target.value)}
              placeholder="e.g. fire_sphere"
              className="studio-input"
              style={{ width: 150 }}
            />
          </label>
          <span className="studio-path-badge" title="Target folder for exported runtime assets">
            <FolderOpenIcon size={12} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
            {targetDir}
          </span>
        </div>
      </div>

      {/* Row 2: Phenomenon Shape & Element Presets */}
      {assetCategory === 'PHENOMENON' && (
        <div
          className="studio-well"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#e2b714', textTransform: 'uppercase' }}>
              Pheno Shape:
            </span>
            <div className="studio-pill-group">
              {SHAPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onShapeChange(opt.id)}
                  className={`studio-pill-btn ${phenomenonShape === opt.id ? 'active-amber' : ''}`}
                  title={opt.hint}
                  style={{ padding: '0.32rem 0.65rem', fontSize: '0.74rem' }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>
              Element:
            </span>
            {ELEMENT_OPTIONS.map((el) => (
              <button
                key={el.id}
                type="button"
                onClick={() => onElementChange(el.id)}
                className={`studio-mini-btn ${elementTag === el.id ? 'active' : ''}`}
                style={{
                  borderColor: elementTag === el.id ? el.color : 'rgba(255,255,255,0.14)',
                }}
              >
                {renderElementIcon(el.id, elementTag === el.id ? '#ffffff' : el.color)}
                {el.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
