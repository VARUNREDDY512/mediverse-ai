-- ============================================================
-- MediChain — 004_rls.sql
-- Row Level Security — DB-layer enforcement
-- ============================================================

-- ── Role setup (safe for Docker and bare-metal) ───────────────
-- Docker creates app_user via POSTGRES_USER env var.
-- This block handles BOTH cases: Docker (role exists) and bare-metal (role doesn't exist).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user LOGIN PASSWORD 'change_in_production';
    RAISE NOTICE 'Created role app_user';
  ELSE
    RAISE NOTICE 'Role app_user already exists — skipping CREATE ROLE';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE medichain TO app_user;
GRANT USAGE   ON SCHEMA  public     TO app_user;

-- Read/write on all tables except audit_log + record_versions (insert-only)
GRANT SELECT, INSERT, UPDATE ON
  users, patient_profiles, doctor_profiles, refresh_tokens,
  medical_records, access_grants, appointments, prescriptions,
  ai_results, doctor_ratings, notifications
TO app_user;

-- record_versions and audit_log: INSERT + SELECT only — no UPDATE, no DELETE
GRANT INSERT ON record_versions TO app_user;
GRANT SELECT ON record_versions TO app_user;
GRANT INSERT ON audit_log       TO app_user;
GRANT SELECT ON audit_log       TO app_user;

REVOKE UPDATE, DELETE ON record_versions FROM app_user;
REVOKE UPDATE, DELETE ON audit_log       FROM app_user;
REVOKE UPDATE, DELETE ON refresh_tokens  FROM app_user;

-- ── Enable RLS ─────────────────────────────────────────────────
ALTER TABLE medical_records  ENABLE ROW LEVEL SECURITY;
ALTER TABLE record_versions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_grants    ENABLE ROW LEVEL SECURITY;
ALTER TABLE prescriptions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications    ENABLE ROW LEVEL SECURITY;

-- ── Medical records: patient owns OR doctor has approved grant ──
CREATE POLICY rls_medical_records ON medical_records
  FOR ALL TO app_user
  USING (
    patient_id = NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID
    OR EXISTS (
      SELECT 1 FROM access_grants ag
      WHERE  ag.record_id  = medical_records.id
        AND  ag.doctor_id  = NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID
        AND  ag.status     = 'approved'
        AND  (ag.expires_at IS NULL OR ag.expires_at > NOW())
    )
  );

-- ── Record versions: owner or doctor with active approved grant ──
CREATE POLICY rls_record_versions ON record_versions
  FOR ALL TO app_user
  USING (
    EXISTS (
      SELECT 1 FROM medical_records mr
      WHERE  mr.id = record_versions.record_id
        AND (
          mr.patient_id = NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID
          OR EXISTS (
            SELECT 1 FROM access_grants ag
            WHERE  ag.record_id = mr.id
              AND  ag.doctor_id = NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID
              AND  ag.status    = 'approved'
              AND  (ag.expires_at IS NULL OR ag.expires_at > NOW())
          )
        )
    )
  );

-- ── Access grants: doctor on the grant or patient who owns the record ──
CREATE POLICY rls_access_grants ON access_grants
  FOR ALL TO app_user
  USING (
    doctor_id = NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID
    OR EXISTS (
      SELECT 1 FROM medical_records mr
      WHERE  mr.id = access_grants.record_id
        AND  mr.patient_id = NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID
    )
  );

-- ── Prescriptions: patient owns record or doctor has active grant ──
CREATE POLICY rls_prescriptions ON prescriptions
  FOR ALL TO app_user
  USING (
    EXISTS (
      SELECT 1 FROM medical_records mr
      WHERE  mr.id = prescriptions.record_id
        AND (
          mr.patient_id = NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID
          OR EXISTS (
            SELECT 1 FROM access_grants ag
            WHERE  ag.record_id = mr.id
              AND  ag.doctor_id = NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID
              AND  ag.status    = 'approved'
              AND  (ag.expires_at IS NULL OR ag.expires_at > NOW())
          )
        )
    )
  );

-- ── Notifications: user only sees their own ────────────────────
CREATE POLICY rls_notifications ON notifications
  FOR ALL TO app_user
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID
  );

-- ── Grant all on sequences ─────────────────────────────────────
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;

-- ── Allow app_user to read pg_largeobject_metadata (needed by some ORMs) ──
GRANT SELECT ON pg_largeobject_metadata TO app_user;
