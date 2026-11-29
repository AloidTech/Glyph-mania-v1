import React, { useEffect, useMemo, useState } from 'react';
import {
  XIcon,
  FolderOpenIcon,
  ArrowsClockwiseIcon,
  GridFourIcon,
  SparkleIcon,
  FireIcon,
  UserIcon,
  PackageIcon,
  SlidersIcon,
} from '@phosphor-icons/react';
import './sprite_studio.css';

export type SpriteManifestDomain = 'PHENOMENON' | 'CHARACTER' | 'ITEM' | 'GENERAL';

export interface SpriteManifestEntry {
  id: string;
  name: string;
  domain: SpriteManifestDomain;
  isAnchor: boolean;
  publicUrl: string;
  configUrl?: string;
  rawSourceUrl?: string;
  width: number;
  height: number;
  cols: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  totalFrames: number;
  assetCategory?: string;
  phenomenonShape?: string;
  layout?: string;
  origin?: { x: number; y: number };
  modifiedAt: string;
  fileSizeBytes: number;
}

export interface SpriteManifestDocument {
  version: number;
  generatedAt: string;
  totalAssets: number;
  entries: SpriteManifestEntry[];
}

interface StudioSavedAssetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadIntoStudio: (entry: SpriteManifestEntry) => Promise<void> | void;
  onOpenInSlicer: (url: string, fileName: string) => void;
}

type DomainFilter = 'ALL' | SpriteManifestDomain | 'ANCHORS';

export const StudioSavedAssetsModal: React.FC<StudioSavedAssetsModalProps> = ({
  isOpen,
  onClose,
  onLoadIntoStudio,
  onOpenInSlicer,
}) => {
  const [manifest, setManifest] = useState<SpriteManifestDocument | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<DomainFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loadingAssetId, setLoadingAssetId] = useState<string | null>(null);

  const fetchManifest = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/sprites/manifest.json?t=${Date.now()}`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} — Run "npm --prefix frontend run generate-sprite-manifest" or start Vite dev server.`);
      }
      const data = (await res.json()) as SpriteManifestDocument;
      setManifest(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load /sprites/manifest.json');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchManifest();
    }
  }, [isOpen]);

  const filteredEntries = useMemo(() => {
    if (!manifest) return [];
    const q = searchQuery.trim().toLowerCase();
    return manifest.entries.filter((entry) => {
      if (filter === 'ANCHORS') {
        if (!entry.isAnchor) return false;
      } else if (filter !== 'ALL') {
        if (entry.isAnchor || entry.domain !== filter) return false;
      }
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.publicUrl.toLowerCase().includes(q) ||
        (entry.phenomenonShape && entry.phenomenonShape.toLowerCase().includes(q))
      );
    });
  }, [manifest, filter, searchQuery]);

  if (!isOpen) return null;

  const renderDomainBadge = (entry: SpriteManifestEntry) => {
    if (entry.isAnchor) {
      return (
        <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(136, 85, 255, 0.2)', color: '#c4b5fd', border: '1px solid rgba(136, 85, 255, 0.4)' }}>
          ANCHOR / RAW
        </span>
      );
    }
    if (entry.domain === 'PHENOMENON') {
      return (
        <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(226, 183, 20, 0.16)', color: '#e2b714', border: '1px solid rgba(226, 183, 20, 0.4)' }}>
          {entry.phenomenonShape ? `PHENO • ${entry.phenomenonShape}` : 'PHENOMENON'}
        </span>
      );
    }
    if (entry.domain === 'CHARACTER') {
      return (
        <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(0, 136, 255, 0.18)', color: '#60a5fa', border: '1px solid rgba(0, 136, 255, 0.4)' }}>
          CHARACTER
        </span>
      );
    }
    if (entry.domain === 'ITEM') {
      return (
        <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(0, 255, 136, 0.16)', color: '#00ff88', border: '1px solid rgba(0, 255, 136, 0.4)' }}>
          ITEM / PROP
        </span>
      );
    }
    return (
      <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(148, 163, 184, 0.18)', color: '#cbd5e1' }}>
        GENERAL
      </span>
    );
  };

  const handleLoadClick = async (entry: SpriteManifestEntry) => {
    setLoadingAssetId(entry.id);
    try {
      await onLoadIntoStudio(entry);
      onClose();
    } finally {
      setLoadingAssetId(null);
    }
  };

  return (
    <div className="studio-modal-backdrop" onClick={onClose}>
      <div className="studio-saved-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="studio-saved-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <FolderOpenIcon size={24} color="#00ff88" weight="bold" />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>
                Saved Project Assets Browser
              </h2>
              <p style={{ margin: 0, fontSize: '0.76rem', color: '#94a3b8' }}>
                Live index from <code style={{ color: '#00ff88' }}>/sprites/manifest.json</code> (auto-updated when files change on disk)
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {manifest && (
              <span className="studio-path-badge">
                {manifest.totalAssets} assets indexed
              </span>
            )}
            <button
              type="button"
              onClick={fetchManifest}
              disabled={isLoading}
              className="studio-mini-btn"
              title="Re-fetch /sprites/manifest.json"
            >
              <ArrowsClockwiseIcon size={14} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 6, display: 'flex' }}
            >
              <XIcon size={20} />
            </button>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="studio-saved-toolbar">
          <div className="studio-pill-group">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`studio-pill-btn ${filter === 'ALL' ? 'active-blue' : ''}`}
            >
              <SparkleIcon size={13} />
              All Assets
            </button>
            <button
              type="button"
              onClick={() => setFilter('PHENOMENON')}
              className={`studio-pill-btn ${filter === 'PHENOMENON' ? 'active-amber' : ''}`}
            >
              <FireIcon size={13} />
              Phenomena
            </button>
            <button
              type="button"
              onClick={() => setFilter('CHARACTER')}
              className={`studio-pill-btn ${filter === 'CHARACTER' ? 'active-blue' : ''}`}
            >
              <UserIcon size={13} />
              Characters
            </button>
            <button
              type="button"
              onClick={() => setFilter('ITEM')}
              className={`studio-pill-btn ${filter === 'ITEM' ? 'active-green' : ''}`}
            >
              <PackageIcon size={13} />
              Items
            </button>
            <button
              type="button"
              onClick={() => setFilter('ANCHORS')}
              className={`studio-pill-btn ${filter === 'ANCHORS' ? 'active-purple' : ''}`}
            >
              <GridFourIcon size={13} />
              Anchors / Raw Grids
            </button>
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search asset name or path..."
            className="studio-input"
            style={{ width: 240 }}
          />
        </div>

        {/* Body */}
        {errorMsg ? (
          <div style={{ padding: '2rem', color: '#fca5a5', textAlign: 'center', fontSize: '0.88rem' }}>
            {errorMsg}
          </div>
        ) : isLoading && !manifest ? (
          <div style={{ padding: '3rem', color: '#94a3b8', textAlign: 'center', fontSize: '0.9rem' }}>
            Loading sprite manifest...
          </div>
        ) : filteredEntries.length === 0 ? (
          <div style={{ padding: '3rem', color: '#94a3b8', textAlign: 'center', fontSize: '0.88rem' }}>
            No matching sprite assets found in this filter.
          </div>
        ) : (
          <div className="studio-saved-grid">
            {filteredEntries.map((entry) => (
              <div key={entry.id} className="studio-asset-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                  {renderDomainBadge(entry)}
                  <span style={{ fontSize: '0.68rem', fontFamily: 'monospace', color: '#94a3b8' }}>
                    {entry.totalFrames} {entry.totalFrames === 1 ? 'frame' : 'frames'}
                  </span>
                </div>

                <div className="studio-asset-thumb-box">
                  <img
                    src={`${entry.publicUrl}?t=${encodeURIComponent(entry.modifiedAt)}`}
                    alt={entry.name}
                    className="studio-asset-thumb-img"
                  />
                </div>

                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#ffffff', wordBreak: 'break-word' }}>
                    {entry.name}
                  </div>
                  <div style={{ fontSize: '0.7rem', fontFamily: 'monospace', color: '#94a3b8', wordBreak: 'break-all', marginTop: 2 }}>
                    {entry.publicUrl}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#cbd5e1', marginTop: 4 }}>
                    {entry.width}×{entry.height} px • {entry.cols}×{entry.rows} grid ({entry.frameWidth}×{entry.frameHeight})
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: 'auto' }}>
                  <button
                    type="button"
                    disabled={loadingAssetId === entry.id}
                    onClick={() => handleLoadClick(entry)}
                    className="studio-mini-btn active"
                    style={{ flex: 1, justifyContent: 'center' }}
                    title="Slice automatically using manifest/config and load frames into Studio"
                  >
                    <SlidersIcon size={13} />
                    {loadingAssetId === entry.id ? 'Loading...' : 'Edit in Studio'}
                  </button>

                  {entry.rawSourceUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenInSlicer(entry.rawSourceUrl!, `${entry.name}_raw_grid.png`);
                        onClose();
                      }}
                      className="studio-mini-btn active-green"
                      title="Open the full-res 1024px raw grid from anchors/ in the Slicer Modal (prevents resampling blur)"
                    >
                      <GridFourIcon size={13} />
                      Edit Raw Grid
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onOpenInSlicer(entry.publicUrl, `${entry.name}.png`);
                      onClose();
                    }}
                    className="studio-mini-btn"
                    title="Inspect and adjust slice boundaries in Import Sheet Modal"
                  >
                    <GridFourIcon size={13} />
                    Slice
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
