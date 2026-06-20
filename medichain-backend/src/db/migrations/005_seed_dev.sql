-- ============================================================
-- MediChain — 005_seed_dev.sql
-- Dev seed data — DO NOT run in production
-- Passwords are all: Test1234!@  (bcrypt hash below)
-- ============================================================

DO $$
BEGIN
  IF current_database() = 'medichain_prod' THEN
    RAISE EXCEPTION 'Seed data must not be loaded in production!';
  END IF;
END $$;

-- Admin user
INSERT INTO users (id, role, email, email_hash, full_name, password_hash, is_active, email_verified)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'admin',
  'encrypted_admin_email',
  'admin_email_hash_placeholder',
  'encrypted_admin_name',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/VvBn.aFC2', -- Test1234!@
  TRUE,
  TRUE
);

-- Patient user
INSERT INTO users (id, role, email, email_hash, full_name, password_hash, is_active, email_verified)
VALUES (
  '00000000-0000-0000-0000-000000000002',
  'patient',
  'encrypted_patient_email',
  'patient_email_hash_placeholder',
  'encrypted_patient_name',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/VvBn.aFC2',
  TRUE,
  TRUE
);
INSERT INTO patient_profiles (user_id) VALUES ('00000000-0000-0000-0000-000000000002');
INSERT INTO medical_records  (patient_id, blood_type) VALUES ('00000000-0000-0000-0000-000000000002', 'O+');

-- Doctor user
INSERT INTO users (id, role, email, email_hash, full_name, password_hash, is_active, email_verified)
VALUES (
  '00000000-0000-0000-0000-000000000003',
  'doctor',
  'encrypted_doctor_email',
  'doctor_email_hash_placeholder',
  'encrypted_doctor_name',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/VvBn.aFC2',
  TRUE,
  TRUE
);
INSERT INTO doctor_profiles
  (user_id, specialization, license_number, license_verified, consultation_fee, years_experience,
   available_from, available_to, available_days)
VALUES
  ('00000000-0000-0000-0000-000000000003',
   'General Practice', 'MCI-2024-GP-001', TRUE, 500.00, 5,
   '09:00', '17:00', ARRAY[1,2,3,4,5]);
