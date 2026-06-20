/**
 * Speaker diarization parser.
 *
 * Splits a raw transcript into doctor and patient speech segments.
 * Works heuristically — no dedicated diarization model needed.
 *
 * Heuristics used:
 *   1. Explicit labels: "Doctor:", "Patient:", "D:", "P:", "Dr.", "डॉक्टर:", "मरीज़:"
 *   2. Question detection: lines ending with '?' are usually doctor questions
 *   3. Medical term density: lines with clinical terms tend to be doctor speech
 *
 * For accurate diarization, integrate pyannote.audio (Python microservice)
 * or AWS Transcribe speaker identification (paid service).
 */

const DOCTOR_LABELS  = ['doctor', 'dr', 'd', 'physician', 'डॉक्टर', 'doctor sahab'];
const PATIENT_LABELS = ['patient', 'p', 'pt', 'मरीज़', 'patient'];

const MEDICAL_TERMS = [
  'prescribed', 'diagnosis', 'medication', 'dosage', 'tablet', 'mg', 'ml',
  'symptoms', 'treatment', 'examination', 'refer', 'follow up', 'injection',
  'blood test', 'investigation', 'allergic', 'contraindicated',
];

/**
 * Parse a raw transcript into labelled speaker turns.
 *
 * @param {string} transcript
 * @returns {{ doctorLines: string[], patientLines: string[], turns: Array }}
 */
export function parseSpeakerTurns(transcript) {
  if (!transcript) return { doctorLines: [], patientLines: [], turns: [] };

  const lines = transcript
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2);

  const turns = lines.map((line) => {
    const speaker = detectSpeaker(line);
    const text    = stripLabel(line);
    return { speaker, text, isQuestion: text.endsWith('?') };
  });

  const doctorLines  = turns.filter((t) => t.speaker === 'doctor').map((t) => t.text);
  const patientLines = turns.filter((t) => t.speaker === 'patient').map((t) => t.text);

  return {
    doctorLines,
    patientLines,
    turns,
    speakerRatio: {
      doctor:  doctorLines.length,
      patient: patientLines.length,
      unknown: turns.filter((t) => t.speaker === 'unknown').length,
    },
  };
}

function detectSpeaker(line) {
  const lower = line.toLowerCase();
  const colonIdx = lower.indexOf(':');

  if (colonIdx > 0 && colonIdx < 20) {
    const label = lower.slice(0, colonIdx).trim();
    if (DOCTOR_LABELS.some((d) => label.includes(d)))  return 'doctor';
    if (PATIENT_LABELS.some((p) => label.includes(p))) return 'patient';
  }

  // Heuristic: questions are usually asked by doctors in clinical contexts
  if (line.endsWith('?')) return 'doctor';

  // Medical term density → likely doctor
  const termCount = MEDICAL_TERMS.filter((t) => lower.includes(t)).length;
  if (termCount >= 2) return 'doctor';

  return 'unknown';
}

function stripLabel(line) {
  const colonIdx = line.indexOf(':');
  if (colonIdx > 0 && colonIdx < 20) {
    const after = line.slice(colonIdx + 1).trim();
    if (after.length > 0) return after;
  }
  return line;
}

/**
 * Extract clinical cues from patient speech.
 */
export function extractPatientCues(patientLines) {
  const text = patientLines.join(' ').toLowerCase();
  return {
    chiefComplaint: findFirstSentenceWith(patientLines, ['pain', 'ache', 'fever', 'cold', 'cough', 'vomit', 'diarr', 'bleed', 'दर्द', 'बुखार']),
    duration:       extractDuration(text),
    severity:       extractSeverity(text),
  };
}

function findFirstSentenceWith(lines, keywords) {
  return lines.find((l) => keywords.some((k) => l.toLowerCase().includes(k))) ?? null;
}

function extractDuration(text) {
  const patterns = [
    /since\s+(last\s+)?(\d+\s+(?:day|week|month|year)s?)/i,
    /for\s+(?:the\s+)?(?:last\s+)?(\d+\s+(?:day|week|month|year)s?)/i,
    /(\d+\s+(?:दिन|हफ़्ते|महीने))/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[0];
  }
  return null;
}

function extractSeverity(text) {
  if (/severe|unbearable|very bad|intense|extreme|10\/10/.test(text)) return 'severe';
  if (/moderate|medium|manageable|6|7|8/.test(text)) return 'moderate';
  if (/mild|slight|little|1|2|3/.test(text)) return 'mild';
  return null;
}
