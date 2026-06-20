import { createHash }          from 'crypto';
import { query, transaction }   from '../../db/pool.js';
import { diffVersions }         from './diff.js';
import { buildTimeline }        from './timeline.js';
import { agentQueue }           from '../../agents/shared/agentQueue.js';
import { ApiError }             from '../../utils/apiResponse.js';
import { logger }               from '../../utils/logger.js';

// ── Resolve record_id from patient_id ────────────────────────────────────────
async function resolveRecordId(patientId) {
  const { rows } = await query(
    'SELECT id, version_count FROM medical_records WHERE patient_id = $1',
    [patientId]
  );
  if (!rows.length) throw new ApiError(404, 'Medical record not found');
  return rows[0];
}

// ── Create new version (full implementation) ──────────────────────────────────
export async function createVersion(patientId, doctorId, body) {
  const { expectedVersion, data, visitType, chiefComplaint, isDraft } = body;

  const record   = await resolveRecordId(patientId);
  const recordId = record.id;

  // Compute integrity hash
  const dataHash = createHash('sha256')
    .update(JSON.stringify(data))
    .digest('hex');

  let newVersion;
  try {
    const { rows } = await query(
      `SELECT * FROM create_record_version($1,$2,$3,$4,$5,$6,$7)`,
      [recordId, doctorId, expectedVersion, data, visitType, chiefComplaint ?? null, isDraft ?? false],
      { write: true, userId: doctorId }
    );
    newVersion = rows[0];
  } catch (err) {
    if (err.message?.includes('VERSION_CONFLICT')) {
      throw new ApiError(409, 'Version conflict — please refresh and retry', {
        yourVersion:    expectedVersion,
        currentVersion: await _getCurrentVersionNumber(recordId),
      });
    }
    throw err;
  }

  // Store integrity hash
  await query(
    'UPDATE record_versions SET data_hash = $1 WHERE id = $2',
    [dataHash, newVersion.id],
    { write: true }
  );

  // Compute and store diff against previous version (async, non-blocking)
  _storeDiffAsync(recordId, newVersion.id, newVersion.version_number).catch((err) =>
    logger.warn({ err, versionId: newVersion.id }, 'Diff storage failed — non-fatal')
  );

  // Dispatch AI summary job
  if (!isDraft) {
    await agentQueue.addSummaryJob({
      recordId,
      patientId,
      triggeredBy:   doctorId,
      versionNumber: newVersion.version_number,
    }).catch((err) =>
      logger.warn({ err }, 'Summary job dispatch failed — non-fatal')
    );
  }

  return { ...newVersion, dataHash };
}

// ── Promote draft to committed ────────────────────────────────────────────────
export async function promoteDraft(patientId, doctorId, versionId) {
  const record = await resolveRecordId(patientId);

  const { rows } = await query(
    `SELECT id, version_number, doctor_id, is_draft
     FROM   record_versions
     WHERE  id = $1 AND record_id = $2`,
    [versionId, record.id]
  );
  if (!rows.length) throw new ApiError(404, 'Version not found');

  const version = rows[0];
  if (!version.is_draft) throw new ApiError(400, 'Version is already committed');
  if (version.doctor_id !== doctorId) throw new ApiError(403, 'Only the authoring doctor can promote this draft');

  await query(
    'UPDATE record_versions SET is_draft = FALSE WHERE id = $1',
    [versionId],
    { write: true }
  );

  // Now trigger summary
  await agentQueue.addSummaryJob({
    recordId:      record.id,
    patientId,
    triggeredBy:   doctorId,
    versionNumber: version.version_number,
  }).catch(() => {});

  return { versionId, committed: true };
}

// ── Get diff between two specific versions ────────────────────────────────────
export async function getVersionDiff(patientId, versionIdA, versionIdB) {
  const record = await resolveRecordId(patientId);

  const { rows } = await query(
    `SELECT id, version_number, data, visit_type, created_at
     FROM   record_versions
     WHERE  record_id = $1
       AND  id = ANY($2::uuid[])
       AND  is_draft = FALSE
     ORDER  BY version_number ASC`,
    [record.id, [versionIdA, versionIdB]]
  );

  if (rows.length !== 2) throw new ApiError(404, 'One or both versions not found');

  const [older, newer] = rows;
  const diff = diffVersions(older.data, newer.data);

  return {
    from: { id: older.id, versionNumber: older.version_number, createdAt: older.created_at },
    to:   { id: newer.id, versionNumber: newer.version_number, createdAt: newer.created_at },
    diff,
  };
}

// ── Get full treatment timeline ───────────────────────────────────────────────
export async function getTimeline(patientId, { includeData = false } = {}) {
  const record = await resolveRecordId(patientId);

  const { rows } = await query(
    `SELECT rv.id,
            rv.version_number,
            rv.doctor_id,
            rv.visit_type,
            rv.chief_complaint,
            rv.data,
            rv.data_hash,
            rv.created_at,
            u.full_name AS doctor_name
     FROM   record_versions rv
     JOIN   users u ON u.id = rv.doctor_id
     WHERE  rv.record_id = $1
       AND  rv.is_draft  = FALSE
     ORDER  BY rv.version_number ASC`,
    [record.id]
  );

  const timeline = buildTimeline(rows, { includeDiff: true, includeData });

  return {
    patientId,
    recordId:    record.id,
    ...timeline,
  };
}

// ── Restore (branch) from an older version ────────────────────────────────────
/**
 * Creates a new version whose data is copied from an older version.
 * Does NOT overwrite history — creates a new append.
 */
export async function branchFromVersion(patientId, doctorId, sourceVersionId, { note } = {}) {
  const record = await resolveRecordId(patientId);

  const { rows } = await query(
    `SELECT data, version_number FROM record_versions
     WHERE id = $1 AND record_id = $2 AND is_draft = FALSE`,
    [sourceVersionId, record.id]
  );
  if (!rows.length) throw new ApiError(404, 'Source version not found');

  const source = rows[0];

  // Get current max version
  const currentMax = await _getCurrentVersionNumber(record.id);

  const branchData = {
    ...source.data,
    notes: [
      source.data.notes ?? '',
      `--- Branched from version ${source.version_number} ---`,
      note ?? '',
    ].filter(Boolean).join('\n'),
  };

  const { rows: created } = await query(
    `SELECT * FROM create_record_version($1,$2,$3,$4,$5,$6,$7)`,
    [
      record.id,
      doctorId,
      currentMax,
      branchData,
      source.data.visitType ?? 'follow_up',
      `Branched from v${source.version_number}`,
      false,
    ],
    { write: true, userId: doctorId }
  );

  return { ...created[0], branchedFrom: source.version_number };
}

// ── List drafts for the current doctor ───────────────────────────────────────
export async function listDrafts(doctorId) {
  const { rows } = await query(
    `SELECT rv.id, rv.version_number, rv.record_id,
            rv.visit_type, rv.chief_complaint, rv.created_at,
            mr.patient_id
     FROM   record_versions rv
     JOIN   medical_records mr ON mr.id = rv.record_id
     WHERE  rv.doctor_id = $1 AND rv.is_draft = TRUE
     ORDER  BY rv.created_at DESC
     LIMIT  50`,
    [doctorId]
  );
  return rows;
}

// ── Integrity batch check ─────────────────────────────────────────────────────
export async function verifyIntegrity(patientId) {
  const record = await resolveRecordId(patientId);

  const { rows } = await query(
    `SELECT id, version_number, data, data_hash
     FROM   record_versions
     WHERE  record_id = $1 AND is_draft = FALSE AND data_hash IS NOT NULL
     ORDER  BY version_number`,
    [record.id]
  );

  const results = rows.map((row) => {
    const computed = createHash('sha256')
      .update(JSON.stringify(row.data))
      .digest('hex');
    return {
      versionId:     row.id,
      versionNumber: row.version_number,
      ok:            computed === row.data_hash,
      storedHash:    row.data_hash,
      computedHash:  computed,
    };
  });

  const failed = results.filter((r) => !r.ok);
  if (failed.length > 0) {
    logger.error({ patientId, failed }, 'Integrity check failures detected');
  }

  return {
    totalChecked: results.length,
    passed:       results.filter((r) => r.ok).length,
    failed:       failed.length,
    details:      results,
    clean:        failed.length === 0,
  };
}

// ── Private helpers ───────────────────────────────────────────────────────────
async function _getCurrentVersionNumber(recordId) {
  const { rows } = await query(
    'SELECT COALESCE(MAX(version_number), 0) AS max FROM record_versions WHERE record_id = $1',
    [recordId]
  );
  return rows[0].max;
}

async function _storeDiffAsync(recordId, versionId, versionNumber) {
  if (versionNumber <= 1) return; // no previous version to diff against

  const { rows } = await query(
    `SELECT rv.data FROM record_versions rv
     WHERE  rv.record_id     = $1
       AND  rv.version_number = $2
       AND  rv.is_draft       = FALSE`,
    [recordId, versionNumber - 1]
  );
  if (!rows.length) return;

  const { rows: currRows } = await query(
    `SELECT data FROM record_versions WHERE id = $1`,
    [versionId]
  );
  if (!currRows.length) return;

  const diff = diffVersions(rows[0].data, currRows[0].data);

  // Store diff summary in a lightweight column (add to schema if not present)
  await query(
    `UPDATE record_versions
     SET    data = data || jsonb_build_object('_diff_summary', $1::text)
     WHERE  id  = $2`,
    [diff.summary, versionId],
    { write: true }
  ).catch(() => {}); // Non-fatal — diff summary is a convenience, not critical data
}
