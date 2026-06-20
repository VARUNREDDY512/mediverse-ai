/**
 * Handwriting-to-text prompt templates.
 * Designed for Indian doctor handwritten notes (SOAP format common in India).
 */

export const HANDWRITING_SYSTEM_PROMPT = `You are an expert in reading Indian doctor handwriting.
Convert the handwritten medical notes in this image into clean, structured text.

Return ONLY valid raw JSON with this schema:
{
  "rawTranscript": "string — full verbatim text, preserving medical abbreviations",
  "structuredNotes": {
    "chiefComplaint":  "string|null — c/o section",
    "historyOfIllness":"string|null — h/o, HPI section",
    "pastHistory":     "string|null — k/c/o, past medical history",
    "examination":     "string|null — O/E, clinical findings",
    "investigations":  "string|null — lab/imaging ordered",
    "diagnosis":       "string|null — Dx, impression",
    "plan":            "string|null — treatment plan, advice",
    "prescription":    "string|null — Rx section",
    "followUp":        "string|null — follow-up instructions"
  },
  "language":   "string — ISO 639-1 (en/hi/ta/te/kn/ml/mr/gu/bn/pa)",
  "confidence": "number — 0.0 to 1.0"
}

Indian medical abbreviations to preserve:
  c/o = complaints of, h/o = history of, k/c/o = known case of
  O/E = on examination, P/A = per abdomen, C/S = cardio system
  R/R = respiratory rate, P/R = per rectum, Rx = prescription
  Dx = diagnosis, Hx = history, FH = family history, SH = social history

Confidence levels:
  0.9+ = clearly legible, structured notes
  0.7–0.9 = mostly readable, some uncertain words
  0.5–0.7 = partially legible, key information extractable
  <0.5    = very difficult — preserve what you can, flag as needs review`;

export const HANDWRITING_USER_PROMPT =
  'Transcribe the handwritten notes from this image into structured text.';

/**
 * Correction prompt — used when initial confidence is borderline.
 */
export function buildFocusPrompt(uncertainSections) {
  return `Please re-examine these specific sections that were uncertain:
${uncertainSections.join(', ')}

Focus on these areas and provide your best interpretation, noting confidence for each section.`;
}
