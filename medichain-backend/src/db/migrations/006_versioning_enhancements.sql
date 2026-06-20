-- ============================================================
-- MediChain — 006_versioning_enhancements.sql
-- Adds versioning support columns and views
-- ============================================================

-- ── Expose a convenient view for latest version per record ───
CREATE OR REPLACE VIEW record_current_version AS
SELECT DISTINCT ON (record_id)
  rv.id             AS version_id,
  rv.record_id,
  rv.version_number,
  rv.doctor_id,
  rv.visit_type,
  rv.chief_complaint,
  rv.data,
  rv.data_hash,
  rv.created_at,
  mr.patient_id
FROM record_versions rv
JOIN medical_records mr ON mr.id = rv.record_id
WHERE rv.is_draft = FALSE
ORDER BY record_id, version_number DESC;

-- ── View: full version list with doctor info (no PII decryption) ──
CREATE OR REPLACE VIEW record_version_list AS
SELECT
  rv.id,
  rv.record_id,
  rv.version_number,
  rv.doctor_id,
  rv.visit_type,
  rv.chief_complaint,
  rv.is_draft,
  rv.data_hash,
  rv.created_at,
  mr.patient_id,
  dp.specialization AS doctor_specialization
FROM record_versions rv
JOIN medical_records  mr ON mr.id  = rv.record_id
JOIN doctor_profiles  dp ON dp.user_id = rv.doctor_id
WHERE rv.is_draft = FALSE;

-- ── Index: doctor's own drafts (listDrafts query) ─────────────
CREATE INDEX IF NOT EXISTS idx_rv_doctor_drafts
  ON record_versions (doctor_id, created_at DESC)
  WHERE is_draft = TRUE;

-- ── Index: version number range scans ─────────────────────────
CREATE INDEX IF NOT EXISTS idx_rv_record_version_range
  ON record_versions (record_id, version_number)
  WHERE is_draft = FALSE;

-- ── Function: get version at a specific point in time ─────────
CREATE OR REPLACE FUNCTION get_version_at(
  p_record_id UUID,
  p_at        TIMESTAMPTZ
)
RETURNS record_versions
LANGUAGE sql STABLE AS $$
  SELECT *
  FROM   record_versions
  WHERE  record_id  = p_record_id
    AND  is_draft   = FALSE
    AND  created_at <= p_at
  ORDER  BY version_number DESC
  LIMIT  1;
$$;

-- ── Function: version count history (useful for charts) ───────
CREATE OR REPLACE FUNCTION version_counts_by_month(p_record_id UUID)
RETURNS TABLE (month DATE, count BIGINT)
LANGUAGE sql STABLE AS $$
  SELECT
    DATE_TRUNC('month', created_at)::DATE AS month,
    COUNT(*)                              AS count
  FROM  record_versions
  WHERE record_id = p_record_id
    AND is_draft  = FALSE
  GROUP BY 1
  ORDER BY 1;
$$;
