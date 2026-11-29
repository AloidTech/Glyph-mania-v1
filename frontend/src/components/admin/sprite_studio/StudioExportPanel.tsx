import React from 'react';
import {
  DownloadSimpleIcon,
  RowsIcon,
  ColumnsIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import {
  SpriteAssetCategory,
  SheetExportLayout,
} from '../../../lib/sprites/spriteProcessor';
import './sprite_studio.css';

interface StudioExportPanelProps {
  assetCategory: SpriteAssetCategory;
  assetNamePrefix: string;
  sheetExportLayout: SheetExportLayout;
  onLayoutChange: (layout: SheetExportLayout) => void;
  exportGridCols: number;
  onGridColsChange: (cols: number) => void;
  activeDirection: string;
  outputLogicalSize: number;
  hasActiveNormalized: boolean;
  hasActiveDownscaled: boolean;
  loadedCount: number;
  onDownloadActive1024: () => void;
  onDownloadActiveLogical: () => void;
  onBatchExportIndividual: () => void;
  onDownloadSpriteSheet: () => void;
}

export const StudioExportPanel: React.FC<StudioExportPanelProps> = ({
  assetCategory,
  assetNamePrefix,
  sheetExportLayout,
  onLayoutChange,
  exportGridCols,
  onGridColsChange,
  activeDirection,
  outputLogicalSize,
  hasActiveNormalized,
  hasActiveDownscaled,
  loadedCount,
  onDownloadActive1024,
  onDownloadActiveLogical,
  onBatchExportIndividual,
  onDownloadSpriteSheet,
}) => {
  const safePrefix = (assetNamePrefix || '').trim() || 'sprite';

  return (
    <div className="studio-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {/* Export Layout Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Game Ready Exports ({assetCategory})</div>
          <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
            Exports <code style={{ color: '#00ff88' }}>{safePrefix}_spritesheet.png</code> &amp; Phaser JSON config
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div className="studio-pill-group">
            <button
              type="button"
              onClick={() => onLayoutChange('HORIZONTAL_STRIP')}
              className={`studio-pill-btn ${sheetExportLayout === 'HORIZONTAL_STRIP' ? 'active-blue' : ''}`}
              style={{ padding: '0.3rem 0.55rem', fontSize: '0.72rem' }}
              title="Single horizontal strip (N x 1)"
            >
              <RowsIcon size={13} />
              Strip
            </button>
            <button
              type="button"
              onClick={() => onLayoutChange('VERTICAL_STRIP')}
              className={`studio-pill-btn ${sheetExportLayout === 'VERTICAL_STRIP' ? 'active-blue' : ''}`}
              style={{ padding: '0.3rem 0.55rem', fontSize: '0.72rem' }}
              title="Single vertical strip (1 x N)"
            >
              <ColumnsIcon size={13} />
              Vertical
            </button>
            <button
              type="button"
              onClick={() => onLayoutChange('PACKED_GRID')}
              className={`studio-pill-btn ${sheetExportLayout === 'PACKED_GRID' ? 'active-blue' : ''}`}
              style={{ padding: '0.3rem 0.55rem', fontSize: '0.72rem' }}
              title="Packed grid (e.g. 5x2 or 4x2)"
            >
              <SquaresFourIcon size={13} />
              Grid
            </button>
          </div>

          {sheetExportLayout === 'PACKED_GRID' && (
            <label style={{ fontSize: '0.72rem', color: '#cbd5e1', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              Cols:
              <input
                type="number"
                min={1}
                max={16}
                value={exportGridCols}
                onChange={(e) => onGridColsChange(Math.max(1, Number(e.target.value)))}
                className="studio-input"
                style={{ width: 52, padding: '0.24rem 0.4rem' }}
              />
            </label>
          )}
        </div>
      </div>

      {/* Action Buttons Row */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={onDownloadActive1024}
          disabled={!hasActiveNormalized}
          className="studio-mini-btn"
          style={{
            opacity: hasActiveNormalized ? 1 : 0.45,
            cursor: hasActiveNormalized ? 'pointer' : 'not-allowed',
            padding: '0.48rem 0.8rem',
          }}
          title={`Download 1024 Anchor PNG (${activeDirection})`}
        >
          <DownloadSimpleIcon size={15} />
          1024 Anchor
        </button>

        <button
          type="button"
          onClick={onDownloadActiveLogical}
          disabled={!hasActiveDownscaled}
          className="studio-mini-btn"
          style={{
            opacity: hasActiveDownscaled ? 1 : 0.45,
            cursor: hasActiveDownscaled ? 'pointer' : 'not-allowed',
            padding: '0.48rem 0.8rem',
          }}
          title={`Download ${outputLogicalSize}px Sprite PNG (${activeDirection})`}
        >
          <DownloadSimpleIcon size={15} />
          {outputLogicalSize} Sprite
        </button>

        <button
          type="button"
          onClick={onBatchExportIndividual}
          disabled={loadedCount === 0}
          className="studio-mini-btn"
          style={{
            opacity: loadedCount > 0 ? 1 : 0.45,
            cursor: loadedCount > 0 ? 'pointer' : 'not-allowed',
            padding: '0.48rem 0.8rem',
            borderColor: 'rgba(0, 136, 255, 0.4)',
            color: '#60a5fa',
          }}
          title="Download each loaded frame/item as its own standalone PNG"
        >
          <DownloadSimpleIcon size={15} />
          Export {loadedCount} Individual PNG{loadedCount === 1 ? '' : 's'}
        </button>

        <button
          type="button"
          onClick={onDownloadSpriteSheet}
          disabled={loadedCount === 0}
          style={{
            padding: '0.5rem 1rem',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.82rem',
            cursor: loadedCount > 0 ? 'pointer' : 'not-allowed',
            opacity: loadedCount > 0 ? 1 : 0.5,
            background: '#00ff88',
            color: '#000',
            fontWeight: 700,
            border: 'none',
            borderRadius: 6,
          }}
          title="Export compiled Phaser 3 sprite sheet PNG & config JSON"
        >
          <DownloadSimpleIcon size={16} weight="bold" />
          Export Sheet + JSON
        </button>
      </div>
    </div>
  );
};
