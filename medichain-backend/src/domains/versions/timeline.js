/**
 * Treatment timeline builder.
 *
 * Takes a list of record versions (oldest → newest) and builds
 * a full annotated timeline with diffs between each consecutive pair.
 *
 * Used by:
 *  - GET /api/records/:patientId/timeline
 *  - Summary AI agent (feeds the timeline into the LLM prompt)
 *  - Frontend timeline component
 */
import { diffVersions } from './diff.js';

/**
 * @param {Array}  versions  - Sorted ASC by version_number
 * @param {Object} options
 * @param {boolean} options.includeDiff   - Attach full diff object to each entry
 * @param {boolean} options.includeData   - Attach raw clinical data to each entry
 * @returns {Timeline}
 */
export function buildTimeline(versions, { includeDiff = true, includeData = false } = {}) {
  if (!versions.length) {
    return { entries: [], totalVersions: 0, dateRange: null, keyEvents: [] };
  }

  // Ensure ascending order
  const sorted = [...versions].sort((a, b) => a.version_number - b.version_number);

  const entries = sorted.map((version, idx) => {
    const prev     = idx > 0 ? sorted[idx - 1].data : null;
    const diff     = diffVersions(prev, version.data);
    const isLatest = idx === sorted.length - 1;

    const entry = {
      versionNumber: version.version_number,
      versionId:     version.id,
      doctorId:      version.doctor_id,
      doctorName:    version.doctor_name ?? null,
      visitType:     version.visit_type,
      chiefComplaint:version.chief_complaint ?? null,
      createdAt:     version.created_at,
      isLatest,
      changeSummary: diff.summary,
      changeType:    _classifyChangeType(diff, version, idx),
      flags:         _extractFlags(version.data),
    };

    if (includeDiff)  entry.diff = diff;
    if (includeData)  entry.data = version.data;

    return entry;
  });

  const keyEvents = _extractKeyEvents(entries);

  return {
    entries,
    totalVersions: sorted.length,
    dateRange: {
      first: sorted[0].created_at,
      last:  sorted[sorted.length - 1].created_at,
    },
    keyEvents,
    medicationHistory: _buildMedicationHistory(sorted),
  };
}

/**
 * Build a deduplicated, time-sorted medication history across all versions.
 */
function _buildMedicationHistory(versions) {
  const history = new Map(); // name → { periods: [{startVersion, endVersion, dosage, frequency}] }

  versions.forEach((version, idx) => {
    const meds = version.data?.medications ?? [];
    meds.forEach((med) => {
      const key = med.name?.toLowerCase();
      if (!key) return;

      if (!history.has(key)) {
        history.set(key, { name: med.name, periods: [] });
      }

      const entry    = history.get(key);
      const lastPeriod = entry.periods[entry.periods.length - 1];

      if (lastPeriod && lastPeriod.endVersion === null &&
          lastPeriod.dosage === med.dosage && lastPeriod.frequency === med.frequency) {
        // Same medication, same dose — extend the period
        return;
      }

      // Close previous period if open
      if (lastPeriod && lastPeriod.endVersion === null) {
        lastPeriod.endVersion    = version.version_number - 1;
        lastPeriod.endVersionAt  = versions[idx - 1]?.created_at ?? null;
      }

      // Open new period
      entry.periods.push({
        startVersion:   version.version_number,
        startVersionAt: version.created_at,
        endVersion:     null,
        endVersionAt:   null,
        dosage:         med.dosage,
        frequency:      med.frequency,
        duration:       med.duration ?? null,
      });
    });
  });

  // Close all still-open periods at the latest version
  const latestVersion = versions[versions.length - 1];
  history.forEach((entry) => {
    const lastPeriod = entry.periods[entry.periods.length - 1];
    if (lastPeriod && lastPeriod.endVersion === null) {
      lastPeriod.isCurrent = true;
    }
  });

  return Array.from(history.values());
}

/**
 * Extract clinically significant events (first diagnosis, major medication changes, etc.)
 */
function _extractKeyEvents(entries) {
  const events = [];

  entries.forEach((entry) => {
    // First visit
    if (entry.versionNumber === 1) {
      events.push({
        type:      'first_visit',
        label:     'First recorded visit',
        versionId: entry.versionId,
        date:      entry.createdAt,
      });
    }

    // Emergency visits
    if (entry.visitType === 'emergency') {
      events.push({
        type:      'emergency',
        label:     'Emergency visit',
        versionId: entry.versionId,
        date:      entry.createdAt,
        detail:    entry.chiefComplaint,
      });
    }

    // Flags
    if (entry.flags.length > 0) {
      events.push({
        type:      'flag',
        label:     `Clinical flag: ${entry.flags.join(', ')}`,
        versionId: entry.versionId,
        date:      entry.createdAt,
      });
    }
  });

  return events;
}

function _extractFlags(data) {
  const flags = [];
  if (!data) return flags;

  // Flag high BP
  if (data.vitals?.bloodPressure) {
    const [sys] = (data.vitals.bloodPressure).split('/').map(Number);
    if (sys >= 180) flags.push('hypertensive_crisis');
    else if (sys >= 140) flags.push('high_bp');
  }

  // Flag high heart rate
  if (data.vitals?.heartRate > 100) flags.push('tachycardia');
  if (data.vitals?.heartRate < 50)  flags.push('bradycardia');

  // Flag low oxygen
  if (data.vitals?.oxygenSat < 92) flags.push('low_oxygen');

  // Flag from explicit notes keywords
  const notesLower = (data.notes ?? '').toLowerCase();
  if (notesLower.includes('allerg'))  flags.push('allergy_mentioned');
  if (notesLower.includes('referral')) flags.push('referral');
  if (notesLower.includes('urgent'))   flags.push('urgent');

  return flags;
}

function _classifyChangeType(diff, version, idx) {
  if (idx === 0) return 'initial';
  if (version.visit_type === 'emergency') return 'emergency';
  if (!diff.hasChanges) return 'no_change';

  const hasMedChange  = diff.changes.some((c) => c.field === 'medications');
  const hasDiagChange = diff.changes.some((c) => c.field === 'diagnosis');

  if (hasDiagChange && hasMedChange) return 'major_update';
  if (hasDiagChange || hasMedChange) return 'clinical_update';
  if (diff.changes.some((c) => c.field.startsWith('vitals'))) return 'vitals_update';
  return 'minor_update';
}
