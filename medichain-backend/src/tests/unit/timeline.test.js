// src/tests/unit/timeline.test.js
import { describe, it, expect } from '@jest/globals';
import { buildTimeline } from '../../domains/versions/timeline.js';

const makeVersion = (n, data, visitType = 'follow_up') => ({
  id:             `ver-${n}`,
  version_number: n,
  doctor_id:      'doc-1',
  doctor_name:    'enc-Dr-Smith',
  visit_type:     visitType,
  chief_complaint:'Test',
  data,
  data_hash:      null,
  created_at:     new Date(Date.now() + n * 86400000).toISOString(),
});

const V1_DATA = {
  diagnosis:   'Hypertension',
  symptoms:    ['headache'],
  medications: [{ name: 'Amlodipine', dosage: '5mg', frequency: 'OD' }],
  vitals:      { heartRate: 78, bloodPressure: '140/90' },
  notes:       'Initial visit',
};

const V2_DATA = {
  ...V1_DATA,
  diagnosis:   'Hypertension Stage 2',
  medications: [
    { name: 'Amlodipine', dosage: '10mg', frequency: 'OD' },
    { name: 'Metoprolol', dosage: '25mg', frequency: 'BD' },
  ],
  vitals:      { heartRate: 80, bloodPressure: '150/95' },
  notes:       'Dose increased.',
};

const V3_DATA = {
  ...V2_DATA,
  symptoms:    ['headache', 'dizziness'],
  vitals:      { heartRate: 75, bloodPressure: '135/85', weight: 72 },
  notes:       'Improvement noted.',
};

describe('buildTimeline', () => {
  it('returns empty timeline for empty input', () => {
    const t = buildTimeline([]);
    expect(t.entries).toHaveLength(0);
    expect(t.totalVersions).toBe(0);
    expect(t.dateRange).toBeNull();
  });

  it('builds correct entry count', () => {
    const t = buildTimeline([
      makeVersion(1, V1_DATA, 'initial'),
      makeVersion(2, V2_DATA),
      makeVersion(3, V3_DATA),
    ]);
    expect(t.entries).toHaveLength(3);
    expect(t.totalVersions).toBe(3);
  });

  it('marks only the last entry as isLatest', () => {
    const t = buildTimeline([
      makeVersion(1, V1_DATA, 'initial'),
      makeVersion(2, V2_DATA),
      makeVersion(3, V3_DATA),
    ]);
    const latestEntries = t.entries.filter((e) => e.isLatest);
    expect(latestEntries).toHaveLength(1);
    expect(latestEntries[0].versionNumber).toBe(3);
  });

  it('first entry has changeType "initial"', () => {
    const t = buildTimeline([makeVersion(1, V1_DATA, 'initial')]);
    expect(t.entries[0].changeType).toBe('initial');
  });

  it('detects major_update when both diagnosis and medications change', () => {
    const t = buildTimeline([
      makeVersion(1, V1_DATA, 'initial'),
      makeVersion(2, V2_DATA),
    ]);
    expect(t.entries[1].changeType).toBe('major_update');
  });

  it('includes date range spanning all versions', () => {
    const versions = [
      makeVersion(1, V1_DATA, 'initial'),
      makeVersion(3, V3_DATA),
    ];
    const t = buildTimeline(versions);
    expect(t.dateRange.first).toBe(versions[0].created_at);
    expect(t.dateRange.last).toBe(versions[1].created_at);
  });

  it('generates changeSummary strings on each entry', () => {
    const t = buildTimeline([
      makeVersion(1, V1_DATA, 'initial'),
      makeVersion(2, V2_DATA),
    ]);
    t.entries.forEach((e) => {
      expect(typeof e.changeSummary).toBe('string');
      expect(e.changeSummary.length).toBeGreaterThan(0);
    });
  });

  it('includes first_visit key event', () => {
    const t = buildTimeline([makeVersion(1, V1_DATA, 'initial')]);
    const firstVisit = t.keyEvents.find((e) => e.type === 'first_visit');
    expect(firstVisit).toBeDefined();
  });

  it('flags emergency visits as key events', () => {
    const t = buildTimeline([
      makeVersion(1, V1_DATA, 'initial'),
      makeVersion(2, V2_DATA, 'emergency'),
    ]);
    const emergency = t.keyEvents.find((e) => e.type === 'emergency');
    expect(emergency).toBeDefined();
  });

  it('builds medication history with current flag on open periods', () => {
    const t = buildTimeline([
      makeVersion(1, V1_DATA, 'initial'),
      makeVersion(2, V2_DATA),
      makeVersion(3, V3_DATA),
    ]);
    const amlodipine = t.medicationHistory.find((m) => m.name === 'Amlodipine');
    expect(amlodipine).toBeDefined();
    const currentPeriod = amlodipine.periods.find((p) => p.isCurrent);
    expect(currentPeriod).toBeDefined();
  });

  it('does not include clinical data when includeData is false', () => {
    const t = buildTimeline([makeVersion(1, V1_DATA, 'initial')], { includeData: false });
    t.entries.forEach((e) => expect(e.data).toBeUndefined());
  });

  it('includes clinical data when includeData is true', () => {
    const t = buildTimeline([makeVersion(1, V1_DATA, 'initial')], { includeData: true });
    expect(t.entries[0].data).toEqual(V1_DATA);
  });

  it('handles out-of-order version input correctly', () => {
    const t = buildTimeline([
      makeVersion(3, V3_DATA),
      makeVersion(1, V1_DATA, 'initial'),
      makeVersion(2, V2_DATA),
    ]);
    // Should be sorted ascending
    expect(t.entries.map((e) => e.versionNumber)).toEqual([1, 2, 3]);
  });
});
