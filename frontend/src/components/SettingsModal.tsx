import React, { useState, useEffect } from 'react';
import {
  XIcon,
  SpeakerHighIcon,
  SpeakerSimpleXIcon,
  MusicNoteIcon,
  FadersIcon,
  DesktopIcon,
  KeyboardIcon,
  ArrowCounterClockwiseIcon,
} from '@phosphor-icons/react';
import {
  useGameStore,
  DEFAULT_KEYBINDS,
  formatKeybindDisplay,
  type KeybindAction,
} from '../lib/stores/store';

export interface SettingsModalProps {
  /** Custom close handler when opened as an in-scene overlay (e.g. inside Testing Ground). */
  onClose?: () => void;
  /** Initial tab to display ('general' | 'keybinds'). */
  initialTab?: 'general' | 'keybinds';
}

const KEYBIND_ROWS: Array<{
  action: KeybindAction;
  label: string;
  hint: string;
}> = [
  {
    action: 'toggleMiniPad',
    label: 'Open / Close Mini Drawing Pad',
    hint: 'Rolls or unrolls the scroll drawing pad',
  },
  {
    action: 'aimGlyph',
    label: 'Aim Held Glyph',
    hint: 'Raises parchment and enters aim stance',
  },
  {
    action: 'placeGlyph',
    label: 'Place Glyph',
    hint: 'Inscribes active glyph onto the floor',
  },
  {
    action: 'holdCancelGlyph',
    label: 'Cancel Aim / Quick Place',
    hint: 'Cancels active aim or places glyph',
  },
  {
    action: 'pickupGlyph',
    label: 'Pick Up Placed Glyph',
    hint: 'Collects nearby placed glyph',
  },
  {
    action: 'jump',
    label: 'Jump',
    hint: 'Vertical leap (W / Up Arrow also jump)',
  },
  {
    action: 'moveLeft',
    label: 'Move Left',
    hint: 'Horizontal movement West',
  },
  {
    action: 'moveRight',
    label: 'Move Right',
    hint: 'Horizontal movement East',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose: customOnClose,
  initialTab = 'general',
}) => {
  const setScreen = useGameStore((state) => state.setScreen);
  const settings = useGameStore((state) => state.settings);
  const updateSettings = useGameStore((state) => state.updateSettings);
  const updateKeybind = useGameStore((state) => state.updateKeybind);
  const resetKeybinds = useGameStore((state) => state.resetKeybinds);

  const [activeTab, setActiveTab] = useState<'general' | 'keybinds'>(initialTab);
  const [listeningAction, setListeningAction] = useState<KeybindAction | null>(null);

  const keybinds = settings.keybinds ?? DEFAULT_KEYBINDS;

  const handleClose = () => {
    setListeningAction(null);
    if (customOnClose) {
      customOnClose();
    } else {
      setScreen('MAIN_MENU');
    }
  };

  useEffect(() => {
    if (!listeningAction) return;

    const handleCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setListeningAction(null);
        return;
      }

      // Ignore standalone modifier presses
      if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') {
        return;
      }

      const normalizedKey = e.key === ' ' ? ' ' : e.key.length === 1 ? e.key.toLowerCase() : e.key;

      // If another action already uses this key, swap its binding with the previous key of listeningAction
      const previousKey = keybinds[listeningAction];
      const conflictingEntry = (Object.entries(keybinds) as Array<[KeybindAction, string]>).find(
        ([act, val]) => act !== listeningAction && val.toLowerCase() === normalizedKey.toLowerCase()
      );

      if (conflictingEntry) {
        updateSettings({
          keybinds: {
            ...keybinds,
            [conflictingEntry[0]]: previousKey,
            [listeningAction]: normalizedKey,
          },
        });
      } else {
        updateKeybind(listeningAction, normalizedKey);
      }

      setListeningAction(null);
    };

    window.addEventListener('keydown', handleCaptureKey, true);
    return () => window.removeEventListener('keydown', handleCaptureKey, true);
  }, [listeningAction, keybinds, updateKeybind, updateSettings]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div className="modal-overlay" onClick={handleClose} style={{ zIndex: 250 }}>
      {/* Modal Glass Panel */}
      <div
        className="glass-panel animate-fadeIn"
        style={{
          width: '100%',
          maxWidth: 480,
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 'var(--radius-lg)',
          overflow: 'hidden',
          boxShadow:
            '0 12px 60px rgba(0,0,0,0.75), 0 0 80px rgba(50,20,100,0.2), 0 0 0 1px rgba(201,162,39,0.12)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'var(--space-md) var(--space-lg)',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <svg
              viewBox="0 0 20 20"
              width="13"
              height="13"
              aria-hidden="true"
              style={{ color: 'var(--color-accent)', opacity: 0.8 }}
            >
              <polygon points="10,1.5 18.5,10 10,18.5 1.5,10" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="10" cy="10" r="2.5" fill="currentColor" />
            </svg>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '0.82rem',
                fontWeight: 600,
                letterSpacing: '0.2em',
                color: 'var(--color-accent)',
                textShadow: '0 0 20px rgba(201,162,39,0.35)',
                margin: 0,
              }}
            >
              SETTINGS
            </h2>
          </div>

          <button onClick={handleClose} className="btn-icon-ghost" aria-label="Close settings">
            <XIcon size={16} weight="bold" />
          </button>
        </div>

        {/* Section Tabs: General | Keybinds */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
            padding: '10px var(--space-lg) 4px',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setListeningAction(null);
              setActiveTab('general');
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              padding: '8px 12px',
              borderRadius: 8,
              border:
                activeTab === 'general'
                  ? '1px solid rgba(201, 162, 39, 0.65)'
                  : '1px solid rgba(255, 255, 255, 0.08)',
              background:
                activeTab === 'general' ? 'rgba(201, 162, 39, 0.16)' : 'rgba(255, 255, 255, 0.03)',
              color: activeTab === 'general' ? '#fde68a' : '#cbd5e1',
              fontSize: '0.78rem',
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              cursor: 'pointer',
              transition: 'all 0.16s ease',
            }}
          >
            <FadersIcon size={15} weight="duotone" />
            <span>Audio &amp; Display</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('keybinds')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              padding: '8px 12px',
              borderRadius: 8,
              border:
                activeTab === 'keybinds'
                  ? '1px solid rgba(201, 162, 39, 0.65)'
                  : '1px solid rgba(255, 255, 255, 0.08)',
              background:
                activeTab === 'keybinds' ? 'rgba(201, 162, 39, 0.16)' : 'rgba(255, 255, 255, 0.03)',
              color: activeTab === 'keybinds' ? '#fde68a' : '#cbd5e1',
              fontSize: '0.78rem',
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              cursor: 'pointer',
              transition: 'all 0.16s ease',
            }}
          >
            <KeyboardIcon size={16} weight="duotone" />
            <span>Keybinds</span>
          </button>
        </div>

        {/* Tab Body */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-sm)',
            padding: 'var(--space-md) var(--space-lg) var(--space-lg)',
            overflowY: 'auto',
          }}
        >
          {activeTab === 'general' ? (
            <>
              {/* Master Volume */}
              <div className="glass-card">
                <div className="glass-card-header">
                  <div className="glass-card-title">
                    <span style={{ color: 'var(--color-accent)', display: 'flex' }}>
                      <MusicNoteIcon size={18} weight="duotone" />
                    </span>
                    <span>Master Volume</span>
                  </div>
                  <span className="glass-card-value">{Math.round(settings.masterVolume)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={settings.masterVolume}
                  onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })}
                  style={{
                    background: `linear-gradient(to right, rgba(201,162,39,0.85) 0%, rgba(201,162,39,0.85) ${settings.masterVolume}%, rgba(255,255,255,0.1) ${settings.masterVolume}%, rgba(255,255,255,0.1) 100%)`,
                  }}
                />
              </div>

              {/* SFX Volume */}
              <div className="glass-card">
                <div className="glass-card-header">
                  <div className="glass-card-title">
                    <span style={{ color: 'var(--color-accent)', display: 'flex' }}>
                      <FadersIcon size={18} weight="duotone" />
                    </span>
                    <span>SFX Volume</span>
                  </div>
                  <span className="glass-card-value">{Math.round(settings.sfxVolume)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={settings.sfxVolume}
                  onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
                  style={{
                    background: `linear-gradient(to right, rgba(201,162,39,0.85) 0%, rgba(201,162,39,0.85) ${settings.sfxVolume}%, rgba(255,255,255,0.1) ${settings.sfxVolume}%, rgba(255,255,255,0.1) 100%)`,
                  }}
                />
              </div>

              {/* SFX Enabled Toggle */}
              <div className="glass-card">
                <div className="glass-card-header">
                  <div className="glass-card-title">
                    <span
                      style={{
                        color: settings.sfxEnabled ? 'var(--color-accent)' : 'var(--color-text-muted)',
                        display: 'flex',
                        transition: 'color 0.25s',
                      }}
                    >
                      {settings.sfxEnabled ? (
                        <SpeakerHighIcon size={18} weight="duotone" />
                      ) : (
                        <SpeakerSimpleXIcon size={18} weight="duotone" />
                      )}
                    </span>
                    <span>SFX Enabled</span>
                  </div>

                  <button
                    onClick={() => updateSettings({ sfxEnabled: !settings.sfxEnabled })}
                    className={`switch-pill ${settings.sfxEnabled ? 'active' : ''}`}
                    aria-label="Toggle SFX"
                  >
                    <span className="switch-pill-knob" />
                  </button>
                </div>
              </div>

              {/* Display Mode (Fullscreen) */}
              <div className="glass-card">
                <div className="glass-card-header">
                  <div className="glass-card-title">
                    <span style={{ color: 'var(--color-accent)', display: 'flex' }}>
                      <DesktopIcon size={18} weight="duotone" />
                    </span>
                    <span>Fullscreen</span>
                  </div>

                  <button
                    onClick={toggleFullscreen}
                    className="btn-arcane-ghost"
                    style={{ padding: '0.4rem 1rem', width: 'auto' }}
                  >
                    Toggle
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 2,
                }}
              >
                <span style={{ fontSize: '0.75rem', color: 'rgba(203, 213, 225, 0.78)' }}>
                  Click a key badge to rebind · Press <b>Esc</b> to cancel
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setListeningAction(null);
                    resetKeybinds();
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: '1px solid rgba(255,255,255,0.14)',
                    background: 'rgba(255,255,255,0.05)',
                    color: '#e2e8f0',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <ArrowCounterClockwiseIcon size={13} weight="bold" />
                  Reset Defaults
                </button>
              </div>

              {KEYBIND_ROWS.map((row) => {
                const isListening = listeningAction === row.action;
                const currentKey = keybinds[row.action] ?? DEFAULT_KEYBINDS[row.action];

                return (
                  <div
                    key={row.action}
                    className="glass-card"
                    style={{
                      padding: '0.65rem 0.85rem',
                      border: isListening
                        ? '1px solid rgba(251, 191, 36, 0.85)'
                        : undefined,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                        <span
                          style={{
                            fontSize: '0.84rem',
                            fontWeight: 600,
                            color: '#f8fafc',
                          }}
                        >
                          {row.label}
                        </span>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            color: 'rgba(148, 163, 184, 0.88)',
                          }}
                        >
                          {row.hint}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setListeningAction((prev) => (prev === row.action ? null : row.action))
                        }
                        style={{
                          minWidth: 86,
                          padding: '6px 12px',
                          borderRadius: 6,
                          border: isListening
                            ? '1.5px solid #fbbf24'
                            : '1px solid rgba(201, 162, 39, 0.45)',
                          background: isListening
                            ? 'rgba(245, 158, 11, 0.25)'
                            : 'rgba(15, 23, 42, 0.72)',
                          color: isListening ? '#fef08a' : '#fde68a',
                          fontFamily: 'monospace',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          letterSpacing: '0.04em',
                          cursor: 'pointer',
                          flexShrink: 0,
                          boxShadow: isListening
                            ? '0 0 12px rgba(251, 191, 36, 0.35)'
                            : 'inset 0 1px 0 rgba(255,255,255,0.08)',
                        }}
                        aria-label={`Rebind ${row.label}`}
                      >
                        {isListening ? 'Press key…' : formatKeybindDisplay(currentKey)}
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
