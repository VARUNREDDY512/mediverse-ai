/**
 * Section parser for Indian doctor handwritten notes.
 *
 * Handles SOAP format variations commonly used in India:
 *   - Full words: "Complaints of", "History of", "On Examination"
 *   - Abbreviations: c/o, h/o, k/c/o, O/E, Dx, Rx
 *   - Mixed languages: Hindi/English code-switching
 */

const SECTION_PATTERNS = {
  chiefComplaint: [
    /c\/o[:\s]+/i,
    /chief\s+complaint[s]?[:\s]+/i,
    /complaints?\s+of[:\s]+/i,
    /presenting\s+complaint[s]?[:\s]+/i,
  ],
  historyOfIllness: [
    /h\/o[:\s]+/i,
    /history\s+of[:\s]+/i,
    /hpi[:\s]+/i,
    /present\s+illness[:\s]+/i,
  ],
  pastHistory: [
    /k\/c\/o[:\s]+/i,
    /known\s+case\s+of[:\s]+/i,
    /past\s+history[:\s]+/i,
    /pmh[:\s]+/i,
  ],
  examination: [
    /o\/e[:\s]+/i,
    /on\s+examination[:\s]+/i,
    /examination[:\s]+/i,
    /clinical\s+findings[:\s]+/i,
  ],
  investigations: [
    /investigations?[:\s]+/i,
    /inv[:\s]+/i,
    /labs?[:\s]+/i,
    /advised[:\s]+/i,
  ],
  diagnosis: [
    /dx[:\s]+/i,
    /diagnosis[:\s]+/i,
    /impression[:\s]+/i,
    /provisional\s+diagnosis[:\s]+/i,
  ],
  prescription: [
    /rx[:\s]+/i,
    /prescription[:\s]+/i,
    /medicines?[:\s]+/i,
    /drugs?[:\s]+/i,
  ],
  followUp: [
    /follow.?up[:\s]+/i,
    /review\s+after[:\s]+/i,
    /next\s+visit[:\s]+/i,
    /sic[:\s]+/i,
  ],
};

/**
 * Parse raw transcribed text into SOAP sections.
 *
 * @param {string} text - Raw transcribed text
 * @returns {Object} Structured sections
 */
export function parseSections(text) {
  if (!text) return {};

  const lines  = text.split('\n').filter((l) => l.trim());
  const result = {};

  for (const [section, patterns] of Object.entries(SECTION_PATTERNS)) {
    for (const pattern of patterns) {
      // Find line matching the pattern
      const matchedIdx = lines.findIndex((l) => pattern.test(l));
      if (matchedIdx === -1) continue;

      // Content: rest of this line + following lines until next section
      const matchedLine    = lines[matchedIdx];
      const inlineContent  = matchedLine.replace(pattern, '').trim();
      const continuations  = [];

      for (let i = matchedIdx + 1; i < lines.length; i++) {
        const isNewSection = Object.values(SECTION_PATTERNS)
          .some((pats) => pats.some((p) => p.test(lines[i])));
        if (isNewSection) break;
        continuations.push(lines[i].trim());
      }

      const fullContent = [inlineContent, ...continuations]
        .filter(Boolean)
        .join(' ')
        .trim();

      if (fullContent) {
        result[section] = fullContent;
        break; // found this section, move to next
      }
    }
  }

  return result;
}

/**
 * Extract prescription lines from Rx section.
 * Returns array of medication-like strings.
 */
export function extractRxLines(rxText) {
  if (!rxText) return [];

  return rxText
    .split(/\n|;|\d+\)/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3 && /[a-zA-Z]/.test(l));
}

/**
 * Detect the primary language of the text.
 * Basic heuristic based on Unicode ranges.
 */
export function detectScript(text) {
  const devanagari = (text.match(/[\u0900-\u097F]/g) ?? []).length;
  const tamil      = (text.match(/[\u0B80-\u0BFF]/g) ?? []).length;
  const telugu     = (text.match(/[\u0C00-\u0C7F]/g) ?? []).length;
  const kannada    = (text.match(/[\u0C80-\u0CFF]/g) ?? []).length;
  const malayalam  = (text.match(/[\u0D00-\u0D7F]/g) ?? []).length;
  const bengali    = (text.match(/[\u0980-\u09FF]/g) ?? []).length;
  const latin      = (text.match(/[a-zA-Z]/g) ?? []).length;

  const counts = { hi: devanagari, ta: tamil, te: telugu, kn: kannada, ml: malayalam, bn: bengali, en: latin };
  return Object.entries(counts).sort(([, a], [, b]) => b - a)[0][0];
}
