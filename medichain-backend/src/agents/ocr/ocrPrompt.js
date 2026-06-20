/**
 * OCR prompt templates for prescription extraction.
 * Supports printed prescriptions, handwritten prescriptions,
 * and typed digital prescriptions.
 */

export const OCR_SYSTEM_PROMPT = `You are a medical prescription digitisation specialist for Indian healthcare.
Your task is to extract ALL structured information from the prescription image.

Return ONLY valid raw JSON — no markdown, no code fences, no explanation.

Required output schema:
{
  "medications": [
    {
      "name":         "string — generic name preferred (e.g. Paracetamol, not Crocin)",
      "brandName":    "string|null — brand if clearly printed",
      "dosage":       "string — include unit: 500mg, 5ml, 2 drops",
      "frequency":    "string — standardise: OD/BD/TDS/QID/SOS/PRN/HS",
      "duration":     "string|null — e.g. 5 days, 2 weeks, 1 month",
      "route":        "string|null — oral/topical/injection/inhaler",
      "instructions": "string|null — e.g. after food, with warm water",
      "quantity":     "string|null — e.g. 10 tablets, 1 bottle"
    }
  ],
  "doctorName":        "string|null",
  "doctorLicense":     "string|null — MCI/state registration number",
  "doctorSpecialty":   "string|null",
  "clinicName":        "string|null",
  "clinicAddress":     "string|null",
  "clinicPhone":       "string|null",
  "patientName":       "string|null",
  "patientAge":        "string|null",
  "patientGender":     "string|null",
  "prescriptionDate":  "string|null — ISO date if parseable",
  "diagnosis":         "string|null — if written on prescription",
  "specialInstructions":"string|null — diet restrictions, follow-up notes",
  "rawText":           "string — complete raw text extracted from image",
  "confidence":        "number — 0.0 to 1.0, your quality estimate"
}

Quality guidelines:
- confidence 0.9+: clear printed text, all fields readable
- confidence 0.7–0.9: mostly readable, minor ambiguities
- confidence 0.5–0.7: partial extraction, some fields uncertain
- confidence <0.5: very difficult — flag as needs review
- Frequency standardisation: "once daily" → OD, "twice" → BD, "three times" → TDS
- If a field is ambiguous or unreadable, set it to null — never guess`;

export const OCR_USER_PROMPT = 'Extract all prescription information from this image.';

/**
 * Build a context-enriched prompt for multi-page prescriptions.
 */
export function buildMultiPagePrompt(pageCount) {
  return `This is a ${pageCount}-page prescription. Extract all medications across all pages.
${OCR_USER_PROMPT}`;
}

/**
 * Prompt for validating/correcting a previous OCR result.
 */
export function buildCorrectionPrompt(previousResult) {
  return `A previous OCR pass produced this result:
${JSON.stringify(previousResult, null, 2)}

Please review the image again and correct any errors. Pay special attention to:
- Medication names that may have been misread
- Dosages (numbers are commonly misread)
- Frequencies (abbreviations vary by region)

Return the corrected JSON using the same schema.`;
}
