/**
 * Treatment version diff engine.
 *
 * Computes a structured diff between two clinical JSONB payloads.
 * Output is safe to store, display in the UI, and audit.
 *
 * Supports:
 *  - scalar field changes  (diagnosis, notes, follow_up_date)
 *  - array additions / removals (symptoms, icd_codes)
 *  - medication changes    (added, removed, modified by name)
 *  - vitals delta          (numeric change + direction)
 */

// ── Change types ──────────────────────────────────────────────
export const CHANGE = {
  ADDED:    'added',
  REMOVED:  'removed',
  MODIFIED: 'modified',
  UNCHANGED:'unchanged',
};

/**
 * @param {Object} prev  - data payload from version N-1
 * @param {Object} curr  - data payload from version N
 * @returns {VersionDiff}
 */
export function diffVersions(prev, curr) {
  if (!prev) {
    // First version — everything is "added"
    return {
      type:        'initial',
      changes:     [],
      summary:     'Initial treatment record',
      hasChanges:  true,
    };
  }

  const changes = [];

  // ── Scalar fields ─────────────────────────────────────────
  for (const field of ['diagnosis', 'notes', 'followUpDate']) {
    const p = prev[field] ?? null;
    const c = curr[field] ?? null;
    if (p !== c) {
      changes.push({
        field,
        type:     CHANGE.MODIFIED,
        previous: p,
        current:  c,
      });
    }
  }

  // ── Symptoms (string array) ───────────────────────────────
  const prevSymptoms = new Set(prev.symptoms ?? []);
  const currSymptoms = new Set(curr.symptoms ?? []);

  for (const s of currSymptoms) {
    if (!prevSymptoms.has(s)) {
      changes.push({ field: 'symptoms', type: CHANGE.ADDED,   value: s });
    }
  }
  for (const s of prevSymptoms) {
    if (!currSymptoms.has(s)) {
      changes.push({ field: 'symptoms', type: CHANGE.REMOVED, value: s });
    }
  }

  // ── ICD codes ─────────────────────────────────────────────
  const prevIcd = new Set(prev.icdCodes ?? []);
  const currIcd = new Set(curr.icdCodes ?? []);
  for (const c of currIcd) {
    if (!prevIcd.has(c)) changes.push({ field: 'icdCodes', type: CHANGE.ADDED,   value: c });
  }
  for (const c of prevIcd) {
    if (!currIcd.has(c)) changes.push({ field: 'icdCodes', type: CHANGE.REMOVED, value: c });
  }

  // ── Medications (match by name) ───────────────────────────
  const prevMeds = _indexByName(prev.medications ?? []);
  const currMeds = _indexByName(curr.medications ?? []);

  for (const [name, med] of Object.entries(currMeds)) {
    if (!prevMeds[name]) {
      changes.push({ field: 'medications', type: CHANGE.ADDED, medication: med });
    } else {
      const medDiff = _diffMedication(prevMeds[name], med);
      if (medDiff.length > 0) {
        changes.push({
          field:      'medications',
          type:       CHANGE.MODIFIED,
          name,
          subChanges: medDiff,
        });
      }
    }
  }
  for (const [name, med] of Object.entries(prevMeds)) {
    if (!currMeds[name]) {
      changes.push({ field: 'medications', type: CHANGE.REMOVED, medication: med });
    }
  }

  // ── Vitals (numeric delta) ────────────────────────────────
  const prevVitals = prev.vitals ?? {};
  const currVitals = curr.vitals ?? {};
  for (const key of ['heartRate', 'temperature', 'weight', 'height', 'oxygenSat']) {
    const p = prevVitals[key];
    const c = currVitals[key];
    if (p !== undefined && c !== undefined && p !== c) {
      changes.push({
        field:     `vitals.${key}`,
        type:      CHANGE.MODIFIED,
        previous:  p,
        current:   c,
        delta:     +(c - p).toFixed(2),
        direction: c > p ? 'increased' : 'decreased',
      });
    } else if (p === undefined && c !== undefined) {
      changes.push({ field: `vitals.${key}`, type: CHANGE.ADDED,   current: c });
    } else if (p !== undefined && c === undefined) {
      changes.push({ field: `vitals.${key}`, type: CHANGE.REMOVED, previous: p });
    }
  }

  // Blood pressure — string comparison
  if (prevVitals.bloodPressure !== currVitals.bloodPressure) {
    if (currVitals.bloodPressure) {
      changes.push({
        field:     'vitals.bloodPressure',
        type:      CHANGE.MODIFIED,
        previous:  prevVitals.bloodPressure ?? null,
        current:   currVitals.bloodPressure,
      });
    }
  }

  return {
    type:       'delta',
    changes,
    hasChanges: changes.length > 0,
    summary:    _buildSummary(changes),
    counts: {
      total:      changes.length,
      added:      changes.filter((c) => c.type === CHANGE.ADDED).length,
      removed:    changes.filter((c) => c.type === CHANGE.REMOVED).length,
      modified:   changes.filter((c) => c.type === CHANGE.MODIFIED).length,
    },
  };
}

/**
 * Build a human-readable one-line summary of changes.
 */
function _buildSummary(changes) {
  if (!changes.length) return 'No clinical changes';

  const parts = [];
  const diagChange = changes.find((c) => c.field === 'diagnosis');
  if (diagChange) parts.push(`Diagnosis updated`);

  const medAdded   = changes.filter((c) => c.field === 'medications' && c.type === CHANGE.ADDED).length;
  const medRemoved = changes.filter((c) => c.field === 'medications' && c.type === CHANGE.REMOVED).length;
  const medMod     = changes.filter((c) => c.field === 'medications' && c.type === CHANGE.MODIFIED).length;
  if (medAdded)   parts.push(`${medAdded} medication${medAdded > 1 ? 's' : ''} added`);
  if (medRemoved) parts.push(`${medRemoved} medication${medRemoved > 1 ? 's' : ''} removed`);
  if (medMod)     parts.push(`${medMod} medication${medMod > 1 ? 's' : ''} modified`);

  const vitalsChanged = changes.filter((c) => c.field.startsWith('vitals.')).length;
  if (vitalsChanged) parts.push(`${vitalsChanged} vital${vitalsChanged > 1 ? 's' : ''} updated`);

  const symptomsAdded   = changes.filter((c) => c.field === 'symptoms' && c.type === CHANGE.ADDED).length;
  const symptomsRemoved = changes.filter((c) => c.field === 'symptoms' && c.type === CHANGE.REMOVED).length;
  if (symptomsAdded)   parts.push(`${symptomsAdded} symptom${symptomsAdded > 1 ? 's' : ''} added`);
  if (symptomsRemoved) parts.push(`${symptomsRemoved} symptom${symptomsRemoved > 1 ? 's' : ''} resolved`);

  return parts.join(', ') || `${changes.length} field${changes.length > 1 ? 's' : ''} changed`;
}

function _indexByName(meds) {
  return Object.fromEntries(meds.map((m) => [m.name?.toLowerCase(), m]));
}

function _diffMedication(prev, curr) {
  const subChanges = [];
  for (const key of ['dosage', 'frequency', 'duration', 'notes']) {
    if ((prev[key] ?? null) !== (curr[key] ?? null)) {
      subChanges.push({ field: key, previous: prev[key] ?? null, current: curr[key] ?? null });
    }
  }
  return subChanges;
}
