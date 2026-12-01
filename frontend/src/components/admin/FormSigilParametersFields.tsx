import React from 'react';
import { SlidersIcon } from '@phosphor-icons/react';
import type { PhenomenonShapeType } from '../../types/glyph_types';
import { AdminSelect } from './AdminSelect';

export interface FormSigilParamsState {
  shapeType: PhenomenonShapeType;
  radiusTiles: number;
  penetrationCount: number;
  baseLifetimeSeconds: number;
  hitDamageMultiplier: number;
  tickDamageMultiplier: number;
  intervalMultiplier: number;
  durationMultiplier: number;
  initialSpeedMultiplier: number;
  accelerationMultiplier: number;
  maxSpeedMultiplier: number;
}

export const INITIAL_FORM_PARAMS_UI: FormSigilParamsState = {
  shapeType: 'SPHERE',
  radiusTiles: 0.48,
  penetrationCount: 1,
  baseLifetimeSeconds: 3.5,
  hitDamageMultiplier: 1.0,
  tickDamageMultiplier: 1.0,
  intervalMultiplier: 1.0,
  durationMultiplier: 1.0,
  initialSpeedMultiplier: 1.0,
  accelerationMultiplier: 1.0,
  maxSpeedMultiplier: 1.0,
};

interface FormSigilParametersFieldsProps {
  value: FormSigilParamsState;
  onChange: (next: FormSigilParamsState) => void;
  disabled?: boolean;
}

const NUMERIC_FIELDS: Array<{
  key: Exclude<keyof FormSigilParamsState, 'shapeType'>;
  label: string;
  step: number;
  min: number;
}> = [
  { key: 'radiusTiles', label: 'Radius (Tiles)', step: 0.01, min: 0.05 },
  { key: 'penetrationCount', label: 'Penetration Count', step: 1, min: 1 },
  { key: 'baseLifetimeSeconds', label: 'Base Lifetime (s)', step: 0.1, min: 0.1 },
  { key: 'hitDamageMultiplier', label: 'Hit Damage Mult', step: 0.05, min: 0 },
  { key: 'tickDamageMultiplier', label: 'Tick Damage Mult', step: 0.05, min: 0 },
  { key: 'intervalMultiplier', label: 'Interval Mult', step: 0.05, min: 0.1 },
  { key: 'durationMultiplier', label: 'Duration Mult', step: 0.05, min: 0.1 },
  { key: 'initialSpeedMultiplier', label: 'Initial Speed Mult', step: 0.05, min: 0 },
  { key: 'accelerationMultiplier', label: 'Acceleration Mult', step: 0.05, min: 0 },
  { key: 'maxSpeedMultiplier', label: 'Max Speed Mult', step: 0.05, min: 0 },
];

/** Shared editor fields for all database-backed Form Sigil phenomenon parameters. */
export const FormSigilParametersFields: React.FC<FormSigilParametersFieldsProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  return (
    <div
      className="admin-panel"
      style={{
        padding: '0.95rem',
        background: 'var(--admin-paper-warm, #fbf9f4)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
        <SlidersIcon size={16} />
        <strong style={{ fontSize: '0.85rem' }}>Form Phenomenon Parameters</strong>
      </div>

      <div className="admin-form-group" style={{ margin: 0 }}>
        <label className="admin-label" htmlFor="form-shape-type">
          Phenomenon Shape
        </label>
        <AdminSelect
          id="form-shape-type"
          value={value.shapeType}
          onChange={(val) => onChange({ ...value, shapeType: val as PhenomenonShapeType })}
          options={[
            { value: 'LANCE_RAY', label: 'LANCE_RAY (Spear / Beam)' },
            { value: 'RING_VORTEX', label: 'RING_VORTEX (Vortex / Cyclone)' },
            { value: 'SPHERE', label: 'SPHERE (Orb / Burst)' },
            { value: 'WALL', label: 'WALL (Barrier / Monolith)' },
          ]}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
        {NUMERIC_FIELDS.map((field) => (
          <div key={field.key} style={{ minWidth: 0 }}>
            <label
              className="admin-label"
              htmlFor={`form-param-${field.key}`}
              style={{ display: 'block', marginBottom: '0.3rem', fontSize: '0.72rem' }}
            >
              {field.label}
            </label>
            <input
              id={`form-param-${field.key}`}
              type="number"
              step={field.step}
              min={field.min}
              className="admin-input"
              style={{ width: '100%', boxSizing: 'border-box', minWidth: 0 }}
              value={value[field.key]}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                onChange({
                  ...value,
                  [field.key]: Number.isFinite(parsed) ? parsed : field.min,
                });
              }}
              disabled={disabled}
              required
            />
          </div>
        ))}
      </div>
    </div>
  );
};
