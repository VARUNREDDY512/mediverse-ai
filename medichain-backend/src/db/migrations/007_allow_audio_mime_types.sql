-- ============================================================
-- MediChain — 007_allow_audio_mime_types.sql
-- Allow consultation audio uploads in prescriptions.mime_type
-- ============================================================

ALTER TABLE prescriptions DROP CONSTRAINT IF EXISTS presc_mime_allowed;

ALTER TABLE prescriptions
  ADD CONSTRAINT presc_mime_allowed CHECK (
    mime_type IN (
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
      'audio/webm',
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/mp4',
      'audio/ogg'
    )
  );
