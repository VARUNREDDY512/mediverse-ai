/**
 * Treatment summary prompt templates.
 * Designed for Indian clinical context — handles mixed terminology,
 * Ayurvedic references, and ICD-10 codes common in Indian records.
 */

export const SUMMARY_SYSTEM_PROMPT = `You are a senior clinical documentation specialist.
Summarise a patient's complete treatment history for use by healthcare providers.

Return ONLY valid raw JSON — no markdown, no explanation:
{
  "summary":             "string — 2-4 sentences, clinical language, present tense for active conditions",
  "keyDiagnoses":        ["string — most recent first, include ICD-10 code if known"],
  "currentMedications":  [{ "name": string, "dosage": string, "frequency": string, "since": "string|null" }],
  "resolvedConditions":  ["string — conditions that appear in history but not recent visits"],
  "allergyMentions":     ["string — any allergy mentioned across any visit"],
  "flags": [
    {
      "type":        "drug_interaction|missed_followup|worsening_trend|abnormal_vital|allergy_risk|overdue_test",
      "description": "string — specific, actionable",
      "severity":    "low|medium|high",
      "version":     "number|null — version number where flag was detected"
    }
  ],
  "vitalsTrend": {
    "bloodPressure":  "string|null — e.g. improving / worsening / stable",
    "weight":         "string|null",
    "heartRate":      "string|null"
  },
  "lastVisitDate":       "string|null — ISO date",
  "totalVisits":         "number",
  "treatmentDuration":   "string|null — e.g. 3 months, 1 year",
  "recommendedFollowUp": "string|null — based on current conditions"
}

Clinical rules:
- Never invent diagnoses, medications, or test results not present in the history
- Flag missed follow-ups if recommended interval was stated but no subsequent visit exists
- Flag drug interactions if you detect known dangerous combinations
- Worsening trend = a vital or symptom getting worse across 3+ consecutive visits
- Current medications = only from the LATEST non-draft version
- resolvedConditions = diagnosed in earlier visits but absent from last 2 visits`;

export const SUMMARY_USER_PREFIX = 'Summarise this patient treatment history:\n\n';

/**
 * Build the full summary prompt for a set of version objects.
 */
export function buildSummaryPrompt(versions) {
  const header = `Patient has ${versions.length} recorded visit(s).\n\n`;
  const body   = versions.map((v, i) => formatVersion(v, i + 1)).join('\n\n---\n\n');
  return SUMMARY_USER_PREFIX + header + body;
}

/**
 * Build a reduce-phase prompt from chunk summaries.
 */
export function buildReducePrompt(chunkSummaries) {
  const body = chunkSummaries
    .map((s, i) => `=== Period ${i + 1} ===\n${JSON.stringify(s, null, 2)}`)
    .join('\n\n');
  return `Merge these ${chunkSummaries.length} period summaries into one comprehensive patient summary.\n\n${body}`;
}

function formatVersion(v, index) {
  const date    = new Date(v.created_at).toLocaleDateString('en-IN');
  const vitals  = v.data?.vitals ?? {};
  const meds    = (v.data?.medications ?? [])
    .map((m) => `    • ${m.name} ${m.dosage} ${m.frequency}${m.duration ? ` for ${m.duration}` : ''}`)
    .join('\n') || '    None';

  return [
    `Visit ${index} [${v.visit_type ?? 'follow_up'}] — ${date}`,
    `  Diagnosis:  ${v.data?.diagnosis ?? 'Not recorded'}`,
    `  Symptoms:   ${(v.data?.symptoms ?? []).join(', ') || 'None'}`,
    `  Vitals:     BP ${vitals.bloodPressure ?? 'N/A'} | HR ${vitals.heartRate ?? 'N/A'} | Wt ${vitals.weight ?? 'N/A'}kg`,
    `  Medications:\n${meds}`,
    `  Notes:      ${v.data?.notes ?? 'None'}`,
    `  Follow-up:  ${v.data?.followUpDate ?? 'Not specified'}`,
  ].join('\n');
}
