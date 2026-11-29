import React from 'react';
import {
  SlidersIcon,
  ArrowsClockwiseIcon,
  CheckIcon,
} from '@phosphor-icons/react';
import { SplitButton } from '../../Common/SplitButton';
import {
  NormalizationConfig,
  SpriteAssetCategory,
  PhenomenonShapePreset,
  BoundingBox,
  VerticalAlignMode,
  ScaleFitMode,
  CenterCalculationMode,
} from '../../../lib/sprites/spriteProcessor';
import './sprite_studio.css';

interface StudioAlignmentControlsProps {
  assetCategory: SpriteAssetCategory;
  phenomenonShape: PhenomenonShapePreset;
  normConfig: NormalizationConfig;
  setNormConfig: (
    updater:
      | Partial<NormalizationConfig>
      | ((prev: NormalizationConfig) => Partial<NormalizationConfig>)
  ) => void;
  activeSlotLabel: string;
  activeDirection: string;
  isEvenPaddingLocked: boolean;
  onToggleEvenPadding: () => void;
  onUnlockBaseline: (pct: number) => void;
  autoCrouchScale: boolean;
  onAutoCrouchScaleChange: (v: boolean) => void;
  calculatedReferenceHeight?: number;
  activeRawBounds?: BoundingBox | null;
  calculatedHeight: number;
  calculatedBaseline: number;
  calculatedHeadroom: number;
  calculatedBottomMargin: number;
  toGamePx: (pxVal: number) => number;
  onApplyAll: () => void;
  onApplyLastChange: () => void;
  lastChangedLabel: string;
}

export const StudioAlignmentControls: React.FC<StudioAlignmentControlsProps> = ({
  assetCategory,
  phenomenonShape,
  normConfig,
  setNormConfig,
  activeSlotLabel,
  activeDirection,
  isEvenPaddingLocked,
  onToggleEvenPadding,
  onUnlockBaseline,
  autoCrouchScale,
  onAutoCrouchScaleChange,
  calculatedReferenceHeight,
  activeRawBounds,
  calculatedHeight,
  calculatedBaseline,
  calculatedHeadroom,
  calculatedBottomMargin,
  toGamePx,
  onApplyAll,
  onApplyLastChange,
  lastChangedLabel,
}) => {
  const verticalAlign: VerticalAlignMode = normConfig.verticalAlignMode ?? 'BASELINE';
  const scaleFit: ScaleFitMode = normConfig.scaleFitMode ?? 'FIT_HEIGHT';
  const centerMode: CenterCalculationMode = normConfig.centerCalculationMode ?? 'TORSO_SPINE';
  const verticalCenterPct = normConfig.verticalCenterPercent ?? 50;
  const originX = normConfig.originX ?? 0.5;
  const originY = normConfig.originY ?? (verticalAlign === 'CENTER' ? 0.5 : 0.87);

  return (
    <div className="studio-panel">
      <div className="studio-panel-header">
        <div className="studio-panel-title">
          <SlidersIcon size={18} color="#e2b714" />
          <span>2. Scale, Alignment &amp; Pivot Origin</span>
        </div>
        <SplitButton
          size="sm"
          primaryLabel="Apply to All"
          primaryIcon={<ArrowsClockwiseIcon size={12} />}
          onPrimaryClick={onApplyAll}
          primaryTitle="Broadcast this frame's scale, alignment, and chroma settings to all frames"
          accentColor="rgba(0, 136, 255, 0.65)"
          options={[
            {
              key: 'all-settings',
              label: 'Apply All Settings',
              icon: <ArrowsClockwiseIcon size={12} />,
              description: 'Broadcast every parameter to all slots',
              onClick: onApplyAll,
            },
            {
              key: 'last-change',
              label: 'Apply Last Change',
              icon: <CheckIcon size={12} />,
              description: `Only ${lastChangedLabel}`,
              onClick: onApplyLastChange,
            },
          ]}
        />
      </div>

      {/* Active Slot & Mode Banner */}
      <div className="studio-well" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
        <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Target Frame:</span>
        <span style={{ fontSize: '0.76rem', color: '#00ff88', fontWeight: 700 }}>
          {activeSlotLabel} ({activeDirection})
        </span>
      </div>

      {/* Auto-Detect Crouch/Bend Scale (Characters only) */}
      {assetCategory === 'CHARACTER' && (
        <div
          style={{
            marginBottom: '0.9rem',
            padding: '0.6rem 0.8rem',
            background: 'rgba(0, 136, 255, 0.06)',
            borderRadius: 6,
            border: '1px solid rgba(0, 136, 255, 0.2)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, color: '#e2e8f0' }}>
              <input
                type="checkbox"
                checked={autoCrouchScale}
                onChange={(e) => onAutoCrouchScaleChange(e.target.checked)}
                style={{ cursor: 'pointer', accentColor: '#0088ff' }}
              />
              Auto-Detect Crouch/Bend Scale
            </label>
            {calculatedReferenceHeight && (
              <span style={{ fontSize: '0.7rem', color: '#00ff88', fontFamily: 'monospace' }}>
                Ref: {calculatedReferenceHeight}px
              </span>
            )}
          </div>
          {autoCrouchScale && calculatedReferenceHeight && activeRawBounds && activeRawBounds.height / calculatedReferenceHeight < 0.88 && (
            <div style={{ fontSize: '0.7rem', color: '#facc15', fontWeight: 600 }}>
              Crouch/Bent Pose: {Math.round((activeRawBounds.height / calculatedReferenceHeight) * 100)}% of standing height
            </div>
          )}
        </div>
      )}

      {/* Scale Fit Mode */}
      <div style={{ marginBottom: '0.85rem' }}>
        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: '0.35rem', fontWeight: 600 }}>
          Scale Fit Mode:
        </div>
        <div className="studio-pill-group" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)' }}>
          {[
            { id: 'FIT_HEIGHT' as ScaleFitMode, label: 'Fit H' },
            { id: 'FIT_WIDTH' as ScaleFitMode, label: 'Fit W' },
            { id: 'FIT_CONTAIN' as ScaleFitMode, label: 'Contain' },
            { id: 'NONE_1TO1' as ScaleFitMode, label: '1:1 Raw' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                setNormConfig({
                  scaleFitMode: m.id,
                  preserveCanvasPosition:
                    m.id === 'NONE_1TO1' ? normConfig.preserveCanvasPosition : false,
                })
              }
              className={`studio-pill-btn ${scaleFit === m.id ? 'active-blue' : ''}`}
              style={{ justifyContent: 'center', padding: '0.3rem 0.25rem', fontSize: '0.72rem' }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Target Fill / Size % Slider */}
      {scaleFit !== 'NONE_1TO1' && (
        <div className="studio-slider-row">
          <div className="studio-slider-header">
            <span className="studio-slider-label">
              {assetCategory === 'CHARACTER' ? 'Character Target Height:' : 'Target Fill Size:'}
            </span>
            <span className="studio-slider-value">
              {normConfig.targetHeightPercent}% ({calculatedHeight} px / {toGamePx(calculatedHeight)} game px)
            </span>
          </div>
          <input
            type="range"
            min={25}
            max={98}
            value={normConfig.targetHeightPercent}
            onChange={(e) => setNormConfig({ targetHeightPercent: Number(e.target.value) })}
            style={{ width: '100%', cursor: 'pointer' }}
          />
        </div>
      )}

      {/* Vertical Alignment Mode */}
      <div style={{ marginBottom: '0.85rem' }}>
        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: '0.35rem', fontWeight: 600 }}>
          Vertical Alignment Anchor:
        </div>
        <div className="studio-pill-group" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {[
            { id: 'BASELINE' as VerticalAlignMode, label: 'Foot Baseline' },
            { id: 'CENTER' as VerticalAlignMode, label: 'True Center Y' },
            { id: 'TOP' as VerticalAlignMode, label: 'Top Ceiling' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setNormConfig({ verticalAlignMode: m.id })}
              className={`studio-pill-btn ${verticalAlign === m.id ? 'active-green' : ''}`}
              style={{ justifyContent: 'center', padding: '0.32rem 0.25rem', fontSize: '0.72rem' }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Vertical Position Slider (switches between Baseline Margin vs Vertical Center Y) */}
      {verticalAlign === 'CENTER' ? (
        <div className="studio-slider-row">
          <div className="studio-slider-header">
            <span className="studio-slider-label">Vertical Center Y:</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span className="studio-slider-value" style={{ color: verticalCenterPct === 50 ? '#00ff88' : '#e2b714' }}>
                {verticalCenterPct}%
              </span>
              <button
                type="button"
                onClick={() => setNormConfig({ verticalCenterPercent: 50 })}
                className={`studio-mini-btn ${verticalCenterPct === 50 ? 'active-green' : ''}`}
                style={{ padding: '1px 6px', fontSize: '0.68rem' }}
              >
                Center (50%)
              </button>
            </div>
          </div>
          <input
            type="range"
            min={15}
            max={85}
            value={verticalCenterPct}
            onChange={(e) => setNormConfig({ verticalCenterPercent: Number(e.target.value) })}
            style={{ width: '100%', cursor: 'pointer', accentColor: '#00ff88' }}
          />
        </div>
      ) : (
        <div className="studio-slider-row">
          <div className="studio-slider-header">
            <span className="studio-slider-label">
              {verticalAlign === 'TOP' ? 'Top Margin:' : 'Bottom Ground Margin:'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span className="studio-slider-value">
                {calculatedBottomMargin} px / {toGamePx(calculatedBottomMargin)} game px
              </span>
              {verticalAlign === 'BASELINE' && (
                <>
                  <button
                    type="button"
                    onClick={onToggleEvenPadding}
                    className={`studio-mini-btn ${isEvenPaddingLocked ? 'active-green' : ''}`}
                    style={{ padding: '1px 6px', fontSize: '0.68rem' }}
                  >
                    {isEvenPaddingLocked ? 'Even (locked)' : 'Even'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUnlockBaseline(8)}
                    className="studio-mini-btn"
                    style={{ padding: '1px 6px', fontSize: '0.68rem' }}
                  >
                    8%
                  </button>
                </>
              )}
            </div>
          </div>
          <input
            type="range"
            min={2}
            max={35}
            disabled={isEvenPaddingLocked}
            value={normConfig.bottomBaselinePercent}
            onChange={(e) => setNormConfig({ bottomBaselinePercent: Number(e.target.value) })}
            style={{ width: '100%', cursor: isEvenPaddingLocked ? 'not-allowed' : 'pointer' }}
          />
        </div>
      )}

      {/* Horizontal Centering & Center Detection Mode */}
      <div className="studio-slider-row">
        <div className="studio-slider-header">
          <span className="studio-slider-label">Horizontal Center X:</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span className="studio-slider-value" style={{ color: normConfig.horizontalCenterPercent === 50 ? '#00ff88' : '#e2b714' }}>
              {normConfig.horizontalCenterPercent}%
            </span>
            <button
              type="button"
              onClick={() => setNormConfig({ horizontalCenterPercent: 50 })}
              className={`studio-mini-btn ${normConfig.horizontalCenterPercent === 50 ? 'active-green' : ''}`}
              style={{ padding: '1px 6px', fontSize: '0.68rem' }}
            >
              Center (50%)
            </button>
          </div>
        </div>
        <input
          type="range"
          min={20}
          max={80}
          value={normConfig.horizontalCenterPercent}
          onChange={(e) => setNormConfig({ horizontalCenterPercent: Number(e.target.value) })}
          style={{ width: '100%', cursor: 'pointer' }}
        />
      </div>

      {/* Center Detection Mode */}
      <div style={{ marginBottom: '0.9rem' }}>
        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: '0.35rem', fontWeight: 600 }}>
          Center Calculation Mode:
        </div>
        <div className="studio-pill-group" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {[
            { id: 'TORSO_SPINE' as CenterCalculationMode, label: 'Torso Spine' },
            { id: 'BOUNDING_BOX' as CenterCalculationMode, label: 'Bounding Box' },
            { id: 'CENTER_OF_MASS' as CenterCalculationMode, label: 'Center of Mass' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setNormConfig({ centerCalculationMode: m.id })}
              className={`studio-pill-btn ${centerMode === m.id ? 'active-purple' : ''}`}
              style={{ justifyContent: 'center', padding: '0.3rem 0.25rem', fontSize: '0.72rem' }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Origin / Pivot Readout */}
      <div className="studio-well" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.76rem' }}>
        <div>
          <span style={{ color: '#94a3b8' }}>Phaser Origin Pivot:</span>
          <div style={{ color: '#00ff88', fontFamily: 'monospace', fontWeight: 700 }}>
            ({originX.toFixed(2)}, {originY.toFixed(2)})
          </div>
        </div>
        <div>
          <span style={{ color: '#94a3b8' }}>
            {verticalAlign === 'BASELINE' ? 'Baseline Y / Headroom:' : 'Target Frame Size:'}
          </span>
          <div style={{ color: '#ffcc00', fontFamily: 'monospace', fontWeight: 700 }}>
            {verticalAlign === 'BASELINE'
              ? `${toGamePx(calculatedBaseline)} / ${toGamePx(calculatedHeadroom)} px`
              : `${normConfig.outputLogicalSize}×${normConfig.outputLogicalSize} px`}
          </div>
        </div>
        {assetCategory === 'PHENOMENON' && (
          <div style={{ gridColumn: 'span 2', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '0.35rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#94a3b8' }}>Active Shape Preset:</span>
            <span style={{ color: '#e2b714', fontFamily: 'monospace', fontWeight: 700 }}>
              {phenomenonShape}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
