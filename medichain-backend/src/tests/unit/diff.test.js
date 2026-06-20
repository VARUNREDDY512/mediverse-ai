// src/tests/unit/diff.test.js
import { describe, it, expect } from '@jest/globals';
import { diffVersions, CHANGE } from '../../domains/versions/diff.js';

const BASE = {
  diagnosis:   'Hypertension Stage 1',
  symptoms:    ['headache', 'dizziness'],
  medications: [
    { name: 'Amlodipine', dosage: '5mg',  frequency: 'OD' },
    { name: 'Metoprolol', dosage: '25mg', frequency: 'BD' },
  ],
  notes:  'Monitor BP weekly.',
  vitals: { bloodPressure: '140/90', heartRate: 82, weight: 74 },
};

describe('diffVersions — initial version', () => {
  it('returns type "initial" when prev is null', () => {
    const diff = diffVersions(null, BASE);
    expect(diff.type).toBe('initial');
    expect(diff.hasChanges).toBe(true);
  });
});

describe('diffVersions — no changes', () => {
  it('reports hasChanges: false when data is identical', () => {
    const diff = diffVersions(BASE, { ...BASE });
    expect(diff.hasChanges).toBe(false);
    expect(diff.changes).toHaveLength(0);
  });
});

describe('diffVersions — scalar field change', () => {
  it('detects diagnosis change', () => {
    const curr = { ...BASE, diagnosis: 'Hypertension Stage 2' };
    const diff = diffVersions(BASE, curr);
    const change = diff.changes.find((c) => c.field === 'diagnosis');
    expect(change).toBeDefined();
    expect(change.type).toBe(CHANGE.MODIFIED);
    expect(change.previous).toBe('Hypertension Stage 1');
    expect(change.current).toBe('Hypertension Stage 2');
  });

  it('detects notes change', () => {
    const curr = { ...BASE, notes: 'BP now controlled. Reduce dosage.' };
    const diff = diffVersions(BASE, curr);
    const change = diff.changes.find((c) => c.field === 'notes');
    expect(change?.type).toBe(CHANGE.MODIFIED);
  });
});

describe('diffVersions — symptoms', () => {
  it('detects added symptom', () => {
    const curr = { ...BASE, symptoms: [...BASE.symptoms, 'chest pain'] };
    const diff = diffVersions(BASE, curr);
    const added = diff.changes.find((c) => c.field === 'symptoms' && c.type === CHANGE.ADDED);
    expect(added?.value).toBe('chest pain');
  });

  it('detects removed symptom', () => {
    const curr = { ...BASE, symptoms: ['headache'] }; // dizziness removed
    const diff = diffVersions(BASE, curr);
    const removed = diff.changes.find((c) => c.field === 'symptoms' && c.type === CHANGE.REMOVED);
    expect(removed?.value).toBe('dizziness');
  });

  it('detects both add and remove in same update', () => {
    const curr = { ...BASE, symptoms: ['headache', 'nausea'] }; // dizziness → nausea
    const diff = diffVersions(BASE, curr);
    const added   = diff.changes.filter((c) => c.field === 'symptoms' && c.type === CHANGE.ADDED);
    const removed = diff.changes.filter((c) => c.field === 'symptoms' && c.type === CHANGE.REMOVED);
    expect(added).toHaveLength(1);
    expect(removed).toHaveLength(1);
  });
});

describe('diffVersions — medications', () => {
  it('detects new medication added', () => {
    const curr = {
      ...BASE,
      medications: [...BASE.medications, { name: 'Aspirin', dosage: '75mg', frequency: 'OD' }],
    };
    const diff  = diffVersions(BASE, curr);
    const added = diff.changes.find((c) => c.field === 'medications' && c.type === CHANGE.ADDED);
    expect(added?.medication.name).toBe('Aspirin');
  });

  it('detects medication removed', () => {
    const curr = { ...BASE, medications: [BASE.medications[0]] }; // Metoprolol removed
    const diff  = diffVersions(BASE, curr);
    const removed = diff.changes.find((c) => c.field === 'medications' && c.type === CHANGE.REMOVED);
    expect(removed?.medication.name).toBe('Metoprolol');
  });

  it('detects dosage change within a medication', () => {
    const curr = {
      ...BASE,
      medications: [
        { name: 'Amlodipine', dosage: '10mg', frequency: 'OD' }, // dosage changed
        BASE.medications[1],
      ],
    };
    const diff    = diffVersions(BASE, curr);
    const modded  = diff.changes.find((c) => c.field === 'medications' && c.type === CHANGE.MODIFIED);
    expect(modded).toBeDefined();
    expect(modded.subChanges.find((s) => s.field === 'dosage')).toBeTruthy();
  });
});

describe('diffVersions — vitals', () => {
  it('detects heart rate increase with direction', () => {
    const curr = { ...BASE, vitals: { ...BASE.vitals, heartRate: 96 } };
    const diff  = diffVersions(BASE, curr);
    const change = diff.changes.find((c) => c.field === 'vitals.heartRate');
    expect(change?.delta).toBe(14);
    expect(change?.direction).toBe('increased');
  });

  it('detects weight decrease', () => {
    const curr = { ...BASE, vitals: { ...BASE.vitals, weight: 70 } };
    const diff  = diffVersions(BASE, curr);
    const change = diff.changes.find((c) => c.field === 'vitals.weight');
    expect(change?.direction).toBe('decreased');
  });

  it('detects new vital added', () => {
    const curr = { ...BASE, vitals: { ...BASE.vitals, oxygenSat: 98 } };
    const diff  = diffVersions(BASE, curr);
    const change = diff.changes.find((c) => c.field === 'vitals.oxygenSat');
    expect(change?.type).toBe(CHANGE.ADDED);
  });
});

describe('diffVersions — summary', () => {
  it('produces readable summary string', () => {
    const curr = {
      ...BASE,
      diagnosis:   'Hypertension Stage 2',
      medications: [
        ...BASE.medications,
        { name: 'Aspirin', dosage: '75mg', frequency: 'OD' },
      ],
    };
    const diff = diffVersions(BASE, curr);
    expect(typeof diff.summary).toBe('string');
    expect(diff.summary.length).toBeGreaterThan(0);
    expect(diff.summary).toContain('Diagnosis');
  });

  it('counts change types correctly', () => {
    const curr = {
      ...BASE,
      diagnosis:   'Updated diagnosis',
      medications: [{ name: 'NewMed', dosage: '10mg', frequency: 'OD' }],
    };
    const diff = diffVersions(BASE, curr);
    expect(diff.counts.modified).toBeGreaterThanOrEqual(1); // diagnosis
    expect(diff.counts.added).toBeGreaterThanOrEqual(1);    // NewMed
    expect(diff.counts.removed).toBeGreaterThanOrEqual(2);  // old meds
  });
});
