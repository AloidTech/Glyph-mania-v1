import React from 'react';
import {
  GridFourIcon,
  ArrowsLeftRightIcon,
  ArrowsDownUpIcon,
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  EyedropperIcon,
} from '@phosphor-icons/react';
import { FrameTransformConfig } from '../../../lib/sprites/spriteProcessor';
import './sprite_studio.css';

interface StudioTransformAndPixelBarProps {
  transform: FrameTransformConfig;
  onTransformChange: (partial: Partial<FrameTransformConfig>) => void;
  onResetTransform: () => void;
  isEyedropperActive: boolean;
  onToggleEyedropper: () => void;
  chromaHex: string;
  outputLogicalSize: number;
  onOutputSizeChange: (size: number) => void;
  hardAlphaSnap: boolean;
  onHardAlphaSnapChange: (enabled: boolean) => void;
  alphaSnapThreshold: number;
  onAlphaSnapThresholdChange: (thresh: number) => void;
}

const LOGICAL_SIZES = [64, 128, 256, 512];

export const StudioTransformAndPixelBar: React.FC<StudioTransformAndPixelBarProps> = ({
  transform,
  onTransformChange,
  onResetTransform,
  isEyedropperActive,
  onToggleEyedropper,
  chromaHex,
  outputLogicalSize,
  onOutputSizeChange,
  hardAlphaSnap,
  onHardAlphaSnapChange,
  alphaSnapThreshold,
  onAlphaSnapThresholdChange,
}) => {
  const handleRotate90 = () => {
    const nextRot = ((transform.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270;
    onTransformChange({ rotateDeg: nextRot });
  };

  return (
    <div className="studio-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      <div className="studio-panel-header" style={{ marginBottom: 0 }}>
        <div className="studio-panel-title">
          <GridFourIcon size={18} color="#00ff88" />
          <span>3. Transform, Eyedropper &amp; Output Size</span>
        </div>
        <button
          type="button"
          onClick={onResetTransform}
          className="studio-mini-btn"
          title="Reset flip & rotation on active slot"
        >
          <ArrowCounterClockwiseIcon size={12} />
          Reset
        </button>
      </div>

      {/* Frame Orientation Transforms */}
      <div>
        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: '0.35rem', fontWeight: 600 }}>
          Frame Orientation Transform:
        </div>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => onTransformChange({ flipX: !transform.flipX })}
            className={`studio-mini-btn ${transform.flipX ? 'active' : ''}`}
            title="Mirror frame horizontally (e.g. West <-> East)"
          >
            <ArrowsLeftRightIcon size={13} />
            Flip H
          </button>
          <button
            type="button"
            onClick={() => onTransformChange({ flipY: !transform.flipY })}
            className={`studio-mini-btn ${transform.flipY ? 'active' : ''}`}
            title="Flip frame vertically"
          >
            <ArrowsDownUpIcon size={13} />
            Flip V
          </button>
          <button
            type="button"
            onClick={handleRotate90}
            className={`studio-mini-btn ${transform.rotateDeg !== 0 ? 'active' : ''}`}
            title="Rotate frame 90 degrees clockwise (e.g. orient Spear to East)"
          >
            <ArrowClockwiseIcon size={13} />
            Rotate ({transform.rotateDeg}°)
          </button>
          <button
            type="button"
            onClick={onToggleEyedropper}
            className={`studio-mini-btn ${isEyedropperActive ? 'active-green' : ''}`}
            title="Sample background chroma color directly from preview canvas"
          >
            <EyedropperIcon size={13} />
            {isEyedropperActive ? 'Click Canvas...' : 'Eyedropper'}
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: chromaHex,
                border: '1px solid rgba(255,255,255,0.6)',
                display: 'inline-block',
              }}
            />
          </button>
        </div>
      </div>

      {/* Logical Output Size */}
      <div>
        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: '0.35rem', fontWeight: 600 }}>
          Pixel-Art Downscale Frame Size (Nearest-Neighbor):
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.4rem' }}>
          {LOGICAL_SIZES.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => onOutputSizeChange(sz)}
              className={`studio-mini-btn ${outputLogicalSize === sz ? 'active' : ''}`}
              style={{ justifyContent: 'center', padding: '0.45rem 0' }}
            >
              {sz}×{sz}
            </button>
          ))}
        </div>
      </div>

      {/* Hard Alpha Pixel Snap */}
      <div className="studio-well" style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, color: '#e2e8f0' }}>
            <input
              type="checkbox"
              checked={hardAlphaSnap}
              onChange={(e) => onHardAlphaSnapChange(e.target.checked)}
              style={{ cursor: 'pointer', accentColor: '#00ff88' }}
            />
            Hard Alpha Pixel Snap (0 / 255)
          </label>
          {hardAlphaSnap && (
            <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: '#00ff88', fontWeight: 700 }}>
              Cutoff: {alphaSnapThreshold}
            </span>
          )}
        </div>
        {hardAlphaSnap && (
          <input
            type="range"
            min={16}
            max={240}
            value={alphaSnapThreshold}
            onChange={(e) => onAlphaSnapThresholdChange(Number(e.target.value))}
            style={{ width: '100%', cursor: 'pointer', accentColor: '#00ff88' }}
          />
        )}
        <p style={{ margin: 0, fontSize: '0.7rem', color: '#94a3b8', lineHeight: 1.3 }}>
          Snaps semi-transparent edges to pure opaque/transparent for crisp pixel-art outlines.
        </p>
      </div>
    </div>
  );
};
