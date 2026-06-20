/**
 * OCR output parser and validator.
 *
 * LLMs sometimes return malformed JSON, add markdown fences,
 * or miss required fields. This module normalises all of that.
 */

import { logger } from '../../utils/logger.js';

const FREQUENCY_MAP = {
  'once daily': 'OD', 'once a day': 'OD', '1-0-0': 'OD', 'od': 'OD',
  'twice daily': 'BD', 'twice a day': 'BD', 'two times': 'BD', 'bd': 'BD', '1-0-1': 'BD',
  'three times': 'TDS', 'thrice daily': 'TDS', 'tds': 'TDS', '1-1-1': 'TDS',
  'every 8 hours': 'TDS', 'q8h': 'TDS', 'q6h': 'QID',
  'four times':  'QID', 'qid': 'QID', '1-1-1-1': 'QID',
  'at night':    'HS',  'bedtime': 'HS', 'hs': 'HS',
  'as needed':   'SOS', 'when required': 'PRN', 'prn': 'PRN', 'sos': 'SOS',
};

/**
 * Parse raw LLM text output into a validated OCR result object.
 *
 * @param {string} rawText - Raw text from LLM
 * @param {string} source  - Model that produced it
 * @returns {Object} Parsed and normalised OCR result
 */
export function parseOcrOutput(rawText, source) {
  let parsed;

  // Strip markdown fences
  const clean = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g,      '')
    .trim();

  try {
    parsed = JSON.parse(clean);
  } catch {
    // Try to extract JSON from mixed text (model added explanation before/after)
    const match = clean.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        logger.warn({ source, length: rawText.length }, 'OCR JSON parse failed — using fallback');
        return buildPartialResult(rawText, source);
      }
    } else {
      return buildPartialResult(rawText, source);
    }
  }

  return normalise(parsed, source);
}

/**
 * Normalise a parsed OCR object — fill defaults, standardise fields.
 */
function normalise(parsed, source) {
  const medications = (parsed.medications ?? []).map(normaliseMedication);

  return {
    medications,
    doctorName:          cleanString(parsed.doctorName),
    doctorLicense:       cleanString(parsed.doctorLicense),
    doctorSpecialty:     cleanString(parsed.doctorSpecialty),
    clinicName:          cleanString(parsed.clinicName),
    clinicAddress:       cleanString(parsed.clinicAddress),
    clinicPhone:         cleanString(parsed.clinicPhone),
    patientName:         cleanString(parsed.patientName),
    patientAge:          cleanString(parsed.patientAge),
    patientGender:       cleanString(parsed.patientGender),
    prescriptionDate:    normaliseDate(parsed.prescriptionDate),
    diagnosis:           cleanString(parsed.diagnosis),
    specialInstructions: cleanString(parsed.specialInstructions),
    rawText:             parsed.rawText ?? '',
    confidence:          clampConfidence(parsed.confidence),
    source,
    parsedAt:            new Date().toISOString(),
    medicationCount:     medications.length,
    requiresManualReview: (parsed.confidence ?? 1) < 0.5,
  };
}

function normaliseMedication(med) {
  const freq = med.frequency ?? '';
  return {
    name:         cleanString(med.name) ?? 'Unknown',
    brandName:    cleanString(med.brandName),
    dosage:       cleanString(med.dosage) ?? 'unknown',
    frequency:    standardiseFrequency(freq),
    duration:     cleanString(med.duration),
    route:        cleanString(med.route) ?? 'oral',
    instructions: cleanString(med.instructions),
    quantity:     cleanString(med.quantity),
  };
}

function standardiseFrequency(raw) {
  if (!raw) return 'OD';
  const lower = raw.toLowerCase().trim();
  for (const [key, std] of Object.entries(FREQUENCY_MAP)) {
    if (lower.includes(key)) return std;
  }
  return raw.toUpperCase(); // preserve as-is if no match
}

function normaliseDate(raw) {
  if (!raw) return null;
  try {
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : d.toISOString().split('T')[0];
  } catch {
    return null;
  }
}

function cleanString(val) {
  if (val === null || val === undefined || val === '') return null;
  const s = String(val).trim();
  return s === 'null' || s === 'N/A' || s === 'n/a' || s === '-' ? null : s;
}

function clampConfidence(val) {
  const n = parseFloat(val);
  if (isNaN(n)) return 0.5;
  return Math.max(0, Math.min(1, n));
}

/**
 * Build a partial result when full JSON parsing fails.
 * At minimum we preserve the raw text for manual review.
 */
function buildPartialResult(rawText, source) {
  return {
    medications:         [],
    rawText,
    confidence:          0.3,
    source,
    requiresManualReview:true,
    parseError:          true,
    parsedAt:            new Date().toISOString(),
    medicationCount:     0,
  };
}

const HEADER_LINE =
  /^(MEDICHAIN|TEST PRESCRIPTION|PATIENT|NAME:|DOB:|GENDER:|PRESCRIPTION|DATE:|NOTES:|DOCTOR|DR\.|DEA:|OFFICIAL|RX\)|MEDICATIONS\s*\(?)/i;

/**
 * Heuristic extraction when Tier 0 (Tesseract) reads text but returns no structured meds.
 * Matches common Rx lines: "1. METFORMIN 500mg - … [QUANTITY: 60]".
 */
export function extractMedicationsFromPlainText(text) {
  if (!text?.trim()) return [];
  const meds = [];
  const seen = new Set();
  const durationRe = /\bfor\s+(\d+)\s*(days?|weeks?|months?)\b/i;

  for (const raw of text.split(/\n/)) {
    let line = raw.trim();
    if (line.length < 6) continue;
    if (HEADER_LINE.test(line) && !/\d+\s*(?:mg|ml|mcg)\b/i.test(line)) continue;

    line = line.replace(/^\d+\.?\s*/, '');
    const qtyMatch = line.match(/\[?\s*QUANTITY:\s*(\d+)\s*\]?/i);
    const quantity = qtyMatch ? String(qtyMatch[1]) : null;
    const body = line.replace(/\[?\s*QUANTITY:\s*\d+\s*\]?/gi, '').trim();

    const dosageMatch = body.match(/\b(\d+(?:\.\d+)?\s*(?:mg|ml|mcg|g|iu))\b/i);
    if (!dosageMatch) continue;

    const dosageNorm = dosageMatch[1].replace(/\s+/g, '');
    const idx = body.toLowerCase().indexOf(dosageMatch[0].toLowerCase());
    let name = body.slice(0, idx).trim().replace(/^[-–—,\s]+/, '').trim();
    if (name.length < 2) continue;

    const dedupe = `${name.toUpperCase()}|${dosageNorm}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);

    const afterDos = body.slice(idx + dosageMatch[0].length);
    const durationMatch = body.match(durationRe);
    const duration = durationMatch ? `${durationMatch[1]} ${durationMatch[2]}` : null;
    let instructions = null;
    const dash = afterDos.indexOf('-');
    if (dash >= 0) instructions = afterDos.slice(dash + 1).trim() || null;

    const freqHint = (afterDos.trim() || body).replace(/^\s*[-–—]\s*/, '');

    meds.push(
      normaliseMedication({
        name,
        dosage: dosageNorm,
        frequency: freqHint,
        duration,
        instructions,
        quantity,
      })
    );
  }
  return meds;
}
