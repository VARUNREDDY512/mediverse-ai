-- ============================================================
-- MediChain — 003_triggers.sql
-- Audit log triggers + version_count + doctor rating avg
-- ============================================================

-- ── Audit: record_versions INSERT ────────────────────────────
CREATE OR REPLACE FUNCTION trg_audit_record_versions()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO audit_log (
    actor_id, action, target_type, target_id, new_data, source
  ) VALUES (
    NEW.doctor_id,
    'record_version_create',
    'record_version',
    NEW.id,
    jsonb_build_object(
      'version_number', NEW.version_number,
      'record_id',      NEW.record_id,
      'doctor_id',      NEW.doctor_id,
      'visit_type',     NEW.visit_type,
      'data_hash',      NEW.data_hash,
      'is_draft',       NEW.is_draft
    ),
    'db_trigger'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER audit_on_version_insert
  AFTER INSERT ON record_versions
  FOR EACH ROW EXECUTE FUNCTION trg_audit_record_versions();

-- ── Audit: access_grants INSERT / UPDATE ─────────────────────
CREATE OR REPLACE FUNCTION trg_audit_access_grants()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE v_action audit_action;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'access_request';
  ELSIF NEW.status = 'approved' THEN
    v_action := 'access_approve';
  ELSIF NEW.status = 'revoked' THEN
    v_action := 'access_revoke';
  ELSE
    v_action := 'access_request';
  END IF;

  INSERT INTO audit_log (
    actor_id, action, target_type, target_id, old_data, new_data, source
  ) VALUES (
    COALESCE(NEW.revoked_by, NEW.requested_by),
    v_action,
    'access_grant',
    NEW.id,
    CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END,
    jsonb_build_object(
      'status',     NEW.status,
      'doctor_id',  NEW.doctor_id,
      'record_id',  NEW.record_id
    ),
    'db_trigger'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER audit_on_grant_change
  AFTER INSERT OR UPDATE ON access_grants
  FOR EACH ROW EXECUTE FUNCTION trg_audit_access_grants();

-- ── version_count maintenance ─────────────────────────────────
CREATE OR REPLACE FUNCTION trg_increment_version_count()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  UPDATE medical_records
  SET    version_count = version_count + 1
  WHERE  id = NEW.record_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER inc_version_count_on_insert
  AFTER INSERT ON record_versions
  FOR EACH ROW
  WHEN (NEW.is_draft = FALSE)
  EXECUTE FUNCTION trg_increment_version_count();

-- ── Doctor avg_rating maintenance ─────────────────────────────
CREATE OR REPLACE FUNCTION trg_update_doctor_rating()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  UPDATE doctor_profiles
  SET    avg_rating    = (
           SELECT ROUND(AVG(rating)::NUMERIC, 2)
           FROM   doctor_ratings WHERE doctor_id = NEW.doctor_id
         ),
         total_ratings = (
           SELECT COUNT(*) FROM doctor_ratings WHERE doctor_id = NEW.doctor_id
         ),
         updated_at    = NOW()
  WHERE  user_id = NEW.doctor_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_rating_on_insert
  AFTER INSERT ON doctor_ratings
  FOR EACH ROW EXECUTE FUNCTION trg_update_doctor_rating();

-- ── updated_at auto-stamp ────────────────────────────────────
CREATE OR REPLACE FUNCTION trg_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

CREATE TRIGGER set_updated_at_users
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION trg_set_updated_at();

CREATE TRIGGER set_updated_at_appointments
  BEFORE UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION trg_set_updated_at();
