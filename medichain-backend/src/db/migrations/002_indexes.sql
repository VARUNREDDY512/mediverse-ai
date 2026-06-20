-- ============================================================
-- MediChain — 002_indexes.sql
-- ============================================================

-- users
CREATE INDEX idx_users_role    ON users (role);
CREATE INDEX idx_users_active  ON users (is_active) WHERE is_active = TRUE;

-- doctor_profiles
CREATE INDEX idx_dp_specialization ON doctor_profiles
  USING GIN (specialization gin_trgm_ops);
CREATE INDEX idx_dp_rating         ON doctor_profiles (avg_rating DESC);
CREATE INDEX idx_dp_spec_rating    ON doctor_profiles (specialization_code, avg_rating DESC)
  WHERE license_verified = TRUE;

-- record_versions — covering index for latest-version lookup
CREATE INDEX idx_rv_record_latest ON record_versions
  (record_id, version_number DESC)
  INCLUDE (doctor_id, created_at, visit_type, data_hash)
  WHERE is_draft = FALSE;

-- record_versions — expression indexes on JSONB fields
CREATE INDEX idx_rv_diagnosis  ON record_versions ((data->>'diagnosis'))
  WHERE is_draft = FALSE;
CREATE INDEX idx_rv_medications ON record_versions USING GIN ((data->'medications'))
  WHERE is_draft = FALSE;

-- access_grants — partial index on active approved grants (hot path)
CREATE INDEX idx_ag_active_lookup ON access_grants (doctor_id, record_id)
  INCLUDE (expires_at, status)
  WHERE status = 'approved';

CREATE INDEX idx_ag_record_status ON access_grants (record_id, status);

-- appointments
CREATE INDEX idx_appt_doctor_upcoming ON appointments
  (doctor_id, scheduled_at)
  INCLUDE (patient_id, status, appointment_type)
  WHERE status IN ('pending','confirmed');

CREATE INDEX idx_appt_patient ON appointments
  (patient_id, scheduled_at DESC);

-- prescriptions
CREATE INDEX idx_presc_record      ON prescriptions (record_id, created_at DESC);
CREATE INDEX idx_presc_scan_pending ON prescriptions (scan_status)
  WHERE scan_status IN ('pending','processing');

-- ai_results
CREATE INDEX idx_air_prescription ON ai_results (prescription_id, result_type);
CREATE INDEX idx_air_record        ON ai_results (record_id, result_type);

-- notifications — composite covering index for unread bell
CREATE INDEX idx_notif_user_unread ON notifications
  (user_id, created_at DESC)
  INCLUDE (type, title, is_read)
  WHERE is_read = FALSE;

-- audit_log
CREATE INDEX idx_al_actor_time  ON audit_log (actor_id, created_at DESC);
CREATE INDEX idx_al_target      ON audit_log (target_type, target_id, created_at DESC);
CREATE INDEX idx_al_action_time ON audit_log (action, created_at DESC);

-- refresh_tokens
CREATE INDEX idx_rt_user_active ON refresh_tokens (user_id)
  WHERE revoked = FALSE;
CREATE INDEX idx_rt_expiry      ON refresh_tokens (expires_at)
  WHERE revoked = FALSE;
