-- ============================================================
-- MediChain — 001_init_schema.sql
-- Run once to create all tables, types, and base constraints
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ── Custom ENUM types ─────────────────────────────────────────
CREATE TYPE user_role       AS ENUM ('patient','doctor','admin');
CREATE TYPE grant_status    AS ENUM ('pending','approved','revoked','expired');
CREATE TYPE appt_status     AS ENUM ('pending','confirmed','completed','cancelled','no_show');
CREATE TYPE scan_status     AS ENUM ('pending','processing','complete','failed');
CREATE TYPE ai_result_type  AS ENUM ('ocr','summary','transcript');
CREATE TYPE notif_type      AS ENUM (
  'access_request','access_approved','access_revoked',
  'appointment_booked','appointment_confirmed',
  'new_version','ai_complete','system'
);
CREATE TYPE audit_action AS ENUM (
  'user_register','user_login','user_logout',
  'record_read','record_version_create',
  'access_request','access_approve','access_revoke',
  'prescription_upload','prescription_read',
  'ai_job_submit','ai_job_complete','ai_job_fail',
  'appointment_create','appointment_update','admin_action'
);

-- ── users ─────────────────────────────────────────────────────
CREATE TABLE users (
  id               UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  role             user_role    NOT NULL,
  email            TEXT         NOT NULL,           -- AES-256-GCM encrypted
  email_hash       TEXT         NOT NULL UNIQUE,    -- SHA-256 for lookup
  full_name        TEXT         NOT NULL,           -- encrypted
  phone            TEXT,                            -- encrypted
  password_hash    TEXT         NOT NULL,
  email_verified   BOOLEAN      NOT NULL DEFAULT FALSE,
  is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  last_login_at    TIMESTAMPTZ,
  CONSTRAINT users_name_size  CHECK (octet_length(full_name) < 512),
  CONSTRAINT users_email_size CHECK (octet_length(email)     < 512)
);

-- ── patient_profiles ──────────────────────────────────────────
CREATE TABLE patient_profiles (
  id               UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id          UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date_of_birth    DATE,
  gender           VARCHAR(20),
  profile_image_key TEXT,
  emergency_contact_name  TEXT,
  emergency_contact_phone TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pp_user_unique UNIQUE (user_id)
);

-- ── doctor_profiles ───────────────────────────────────────────
CREATE TABLE doctor_profiles (
  id                   UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id              UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  specialization       VARCHAR(100) NOT NULL,
  specialization_code  VARCHAR(50),
  license_number       VARCHAR(100) NOT NULL,
  license_verified     BOOLEAN      NOT NULL DEFAULT FALSE,
  years_experience     SMALLINT,
  hospital_affiliation TEXT,
  bio                  TEXT,
  consultation_fee     NUMERIC(10,2),
  avg_rating           NUMERIC(3,2) NOT NULL DEFAULT 0.00,
  total_ratings        INTEGER      NOT NULL DEFAULT 0,
  available_from       TIME,
  available_to         TIME,
  available_days       SMALLINT[],
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT dp_user_unique    UNIQUE (user_id),
  CONSTRAINT dp_license_unique UNIQUE (license_number),
  CONSTRAINT dp_rating_range   CHECK  (avg_rating BETWEEN 0 AND 5)
);

-- ── refresh_tokens ────────────────────────────────────────────
CREATE TABLE refresh_tokens (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT        NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked     BOOLEAN     NOT NULL DEFAULT FALSE,
  revoked_at  TIMESTAMPTZ,
  ip_address  INET,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── medical_records ───────────────────────────────────────────
CREATE TABLE medical_records (
  id                 UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  patient_id         UUID        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  blood_type         VARCHAR(5),
  allergies          TEXT[],
  chronic_conditions TEXT[],
  version_count      INTEGER     NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT mr_patient_unique UNIQUE (patient_id)
);

-- ── record_versions (partitioned by year) ────────────────────
CREATE TABLE record_versions (
  id              UUID        NOT NULL DEFAULT uuid_generate_v4(),
  record_id       UUID        NOT NULL REFERENCES medical_records(id) ON DELETE RESTRICT,
  version_number  INTEGER     NOT NULL,
  doctor_id       UUID        NOT NULL REFERENCES users(id)           ON DELETE RESTRICT,
  data            JSONB       NOT NULL,
  data_hash       TEXT,
  data_domain     VARCHAR(50) NOT NULL DEFAULT 'full',
  visit_type      VARCHAR(50),
  chief_complaint TEXT,
  is_draft        BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, created_at),
  CONSTRAINT rv_version_positive CHECK (version_number > 0),
  CONSTRAINT rv_data_not_empty   CHECK (data != '{}'::jsonb)
) PARTITION BY RANGE (created_at);

CREATE TABLE record_versions_2024
  PARTITION OF record_versions FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
CREATE TABLE record_versions_2025
  PARTITION OF record_versions FOR VALUES FROM ('2025-01-01') TO ('2026-01-01');
CREATE TABLE record_versions_2026
  PARTITION OF record_versions FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');
CREATE TABLE record_versions_default
  PARTITION OF record_versions DEFAULT;

CREATE UNIQUE INDEX uq_rv_record_version ON record_versions (record_id, version_number, created_at);

-- ── access_grants ─────────────────────────────────────────────
CREATE TABLE access_grants (
  id             UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_id      UUID         NOT NULL REFERENCES users(id)          ON DELETE CASCADE,
  record_id      UUID         NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
  requested_by   UUID         NOT NULL REFERENCES users(id),
  appointment_id UUID,
  status         grant_status NOT NULL DEFAULT 'pending',
  reason         TEXT,
  requested_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  responded_at   TIMESTAMPTZ,
  expires_at     TIMESTAMPTZ,
  revoked_at     TIMESTAMPTZ,
  revoked_by     UUID         REFERENCES users(id)
);

CREATE UNIQUE INDEX uq_ag_active_grant
  ON access_grants (doctor_id, record_id)
  WHERE status IN ('pending','approved');

-- ── appointments ──────────────────────────────────────────────
CREATE TABLE appointments (
  id                  UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  patient_id          UUID        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  doctor_id           UUID        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  scheduled_at        TIMESTAMPTZ NOT NULL,
  duration_mins       SMALLINT    NOT NULL DEFAULT 30,
  status              appt_status NOT NULL DEFAULT 'pending',
  appointment_type    VARCHAR(50) NOT NULL DEFAULT 'in_person',
  reason              TEXT,
  meeting_url         TEXT,
  post_visit_version_id UUID,
  confirmed_at        TIMESTAMPTZ,
  cancelled_at        TIMESTAMPTZ,
  cancelled_by        UUID        REFERENCES users(id),
  cancellation_reason TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT appt_not_self CHECK (patient_id != doctor_id)
);

-- ── prescriptions ─────────────────────────────────────────────
CREATE TABLE prescriptions (
  id                UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  record_id         UUID        NOT NULL REFERENCES medical_records(id) ON DELETE RESTRICT,
  uploaded_by       UUID        NOT NULL REFERENCES users(id),
  version_id        UUID,
  s3_key            TEXT        NOT NULL UNIQUE,
  s3_bucket         TEXT        NOT NULL,
  file_name         TEXT        NOT NULL,
  file_size_bytes   INTEGER,
  mime_type         TEXT        NOT NULL,
  scan_status       scan_status NOT NULL DEFAULT 'pending',
  scan_started_at   TIMESTAMPTZ,
  scan_completed_at TIMESTAMPTZ,
  scan_job_id       TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT presc_mime_allowed CHECK (
    mime_type IN ('image/jpeg','image/png','image/webp','application/pdf')
  )
);

-- ── ai_results ────────────────────────────────────────────────
CREATE TABLE ai_results (
  id                UUID           PRIMARY KEY DEFAULT uuid_generate_v4(),
  prescription_id   UUID           REFERENCES prescriptions(id)   ON DELETE SET NULL,
  record_id         UUID           REFERENCES medical_records(id)  ON DELETE SET NULL,
  result_type       ai_result_type NOT NULL,
  output            JSONB          NOT NULL,
  confidence_score  NUMERIC(4,3),
  model_name        TEXT           NOT NULL,
  model_version     TEXT           NOT NULL DEFAULT '1.0',
  prompt_tokens     INTEGER,
  completion_tokens INTEGER,
  latency_ms        INTEGER,
  job_id            TEXT           NOT NULL UNIQUE,
  attempt_number    SMALLINT       NOT NULL DEFAULT 1,
  error_message     TEXT,
  created_at        TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  CONSTRAINT air_confidence_range CHECK (
    confidence_score IS NULL OR confidence_score BETWEEN 0 AND 1
  ),
  CONSTRAINT air_has_target CHECK (
    prescription_id IS NOT NULL OR record_id IS NOT NULL
  )
);

-- ── doctor_ratings ────────────────────────────────────────────
CREATE TABLE doctor_ratings (
  id             UUID     PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_id      UUID     NOT NULL REFERENCES users(id)         ON DELETE CASCADE,
  patient_id     UUID     NOT NULL REFERENCES users(id)         ON DELETE CASCADE,
  appointment_id UUID     NOT NULL REFERENCES appointments(id)  ON DELETE CASCADE,
  rating         SMALLINT NOT NULL,
  review         TEXT,
  is_anonymous   BOOLEAN  NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT dr_one_per_appt UNIQUE (appointment_id),
  CONSTRAINT dr_rating_range CHECK (rating BETWEEN 1 AND 5)
);

-- ── notifications ─────────────────────────────────────────────
CREATE TABLE notifications (
  id           UUID       PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type         notif_type NOT NULL,
  title        TEXT       NOT NULL,
  body         TEXT       NOT NULL,
  payload      JSONB,
  is_read      BOOLEAN    NOT NULL DEFAULT FALSE,
  read_at      TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── audit_log (partitioned by month) ─────────────────────────
CREATE TABLE audit_log (
  id          UUID         NOT NULL DEFAULT uuid_generate_v4(),
  actor_id    UUID         REFERENCES users(id) ON DELETE SET NULL,
  action      audit_action NOT NULL,
  target_type TEXT         NOT NULL,
  target_id   UUID,
  ip_address  INET,
  user_agent  TEXT,
  request_id  TEXT,
  old_data    JSONB,
  new_data    JSONB,
  source      TEXT         NOT NULL DEFAULT 'app',
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE audit_log_2025_q1 PARTITION OF audit_log
  FOR VALUES FROM ('2025-01-01') TO ('2025-04-01');
CREATE TABLE audit_log_2025_q2 PARTITION OF audit_log
  FOR VALUES FROM ('2025-04-01') TO ('2025-07-01');
CREATE TABLE audit_log_2025_q3 PARTITION OF audit_log
  FOR VALUES FROM ('2025-07-01') TO ('2025-10-01');
CREATE TABLE audit_log_2025_q4 PARTITION OF audit_log
  FOR VALUES FROM ('2025-10-01') TO ('2026-01-01');
CREATE TABLE audit_log_2026_q1 PARTITION OF audit_log
  FOR VALUES FROM ('2026-01-01') TO ('2026-04-01');
CREATE TABLE audit_log_2026_q2 PARTITION OF audit_log
  FOR VALUES FROM ('2026-04-01') TO ('2026-07-01');
CREATE TABLE audit_log_default  PARTITION OF audit_log DEFAULT;

-- ── create_record_version stored function ────────────────────
CREATE OR REPLACE FUNCTION create_record_version(
  p_record_id        UUID,
  p_doctor_id        UUID,
  p_expected_version INTEGER,
  p_data             JSONB,
  p_visit_type       VARCHAR(50)  DEFAULT NULL,
  p_chief_complaint  TEXT         DEFAULT NULL,
  p_is_draft         BOOLEAN      DEFAULT FALSE
)
RETURNS record_versions
LANGUAGE plpgsql AS $$
DECLARE
  v_current_max  INTEGER;
  v_new_version  INTEGER;
  v_new_row      record_versions;
BEGIN
  PERFORM id FROM medical_records WHERE id = p_record_id FOR UPDATE;

  SELECT COALESCE(MAX(version_number), 0)
  INTO   v_current_max
  FROM   record_versions
  WHERE  record_id = p_record_id;

  IF v_current_max != p_expected_version THEN
    RAISE EXCEPTION 'VERSION_CONFLICT: expected %, found %',
      p_expected_version, v_current_max
      USING ERRCODE = 'P0001';
  END IF;

  v_new_version := v_current_max + 1;

  INSERT INTO record_versions (
    record_id, version_number, doctor_id,
    data, visit_type, chief_complaint, is_draft
  ) VALUES (
    p_record_id, v_new_version, p_doctor_id,
    p_data, p_visit_type, p_chief_complaint, p_is_draft
  )
  RETURNING * INTO v_new_row;

  RETURN v_new_row;
END;
$$;
