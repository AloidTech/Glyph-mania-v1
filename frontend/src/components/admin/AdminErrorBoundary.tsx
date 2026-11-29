import React from 'react';
import { WarningCircleIcon, ArrowCounterClockwiseIcon, TrashIcon } from '@phosphor-icons/react';

interface AdminErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
}

interface AdminErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class AdminErrorBoundary extends React.Component<
  AdminErrorBoundaryProps,
  AdminErrorBoundaryState
> {
  constructor(props: AdminErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error: Error): AdminErrorBoundaryState {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AdminErrorBoundary] Caught rendering error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: AdminErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  private handleTryAgain = (): void => {
    this.setState({ hasError: false, error: null });
  };

  private handleResetStudioCache = (): void => {
    try {
      window.localStorage.removeItem('glyph_mania_sprite_studio_settings_v1');
    } catch {
      // Ignore storage failures
    }
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        style={{
          maxWidth: 680,
          margin: '3rem auto',
          padding: '1.75rem',
          borderRadius: 12,
          background: '#161622',
          border: '1px solid rgba(248, 113, 113, 0.45)',
          color: '#f8fafc',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.75rem' }}>
          <WarningCircleIcon size={26} weight="fill" color="#f87171" />
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#ffffff' }}>
            Admin Panel Rendering Error
          </h2>
        </div>

        <p style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', color: '#cbd5e1', lineHeight: 1.5 }}>
          An unexpected error prevented this view from rendering cleanly. You can retry without reloading,
          or clear cached Sprite Studio settings and reload.
        </p>

        {this.state.error?.message && (
          <pre
            style={{
              margin: '0 0 1.25rem 0',
              padding: '0.75rem 0.9rem',
              borderRadius: 8,
              background: '#0b0c14',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#fca5a5',
              fontSize: '0.8rem',
              fontFamily: 'monospace',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              maxHeight: 200,
              overflowY: 'auto',
            }}
          >
            {this.state.error.message}
          </pre>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={this.handleTryAgain}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderRadius: 8,
              border: 'none',
              background: '#0088ff',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '0.85rem',
              cursor: 'pointer',
            }}
          >
            <ArrowCounterClockwiseIcon size={16} weight="bold" />
            Try Again
          </button>

          <button
            type="button"
            onClick={this.handleResetStudioCache}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderRadius: 8,
              border: '1px solid rgba(248, 113, 113, 0.45)',
              background: 'rgba(248, 113, 113, 0.14)',
              color: '#fca5a5',
              fontWeight: 700,
              fontSize: '0.85rem',
              cursor: 'pointer',
            }}
          >
            <TrashIcon size={16} weight="bold" />
            Reset Sprite Studio Cache &amp; Reload
          </button>
        </div>
      </div>
    );
  }
}
