// src/tests/unit/agents.test.js
import { describe, it, expect, jest, beforeEach } from '@jest/globals';

// ── ocrParser ────────────────────────────────────────────────
import { parseOcrOutput } from '../../agents/ocr/ocrParser.js';

describe('ocrParser.parseOcrOutput', () => {
  it('parses clean JSON output', () => {
    const json = JSON.stringify({
      medications: [{ name: 'Paracetamol', dosage: '500mg', frequency: 'TDS', duration: '5 days' }],
      doctorName: 'Dr. Sharma',
      confidence: 0.92,
      rawText: 'Rx: Paracetamol 500mg TDS x 5 days',
    });
    const result = parseOcrOutput(json, 'gemini-flash');
    expect(result.medications).toHaveLength(1);
    expect(result.medications[0].name).toBe('Paracetamol');
    expect(result.confidence).toBe(0.92);
    expect(result.source).toBe('gemini-flash');
  });

  it('strips markdown fences before parsing', () => {
    const wrapped = '```json\n{"medications":[],"confidence":0.8,"rawText":"test"}\n```';
    const result  = parseOcrOutput(wrapped, 'gpt-4o-vision');
    expect(result.medications).toEqual([]);
    expect(result.confidence).toBe(0.8);
  });

  it('returns partial result when JSON is malformed', () => {
    const result = parseOcrOutput('Not valid JSON at all', 'gemini-flash');
    expect(result.parseError).toBe(true);
    expect(result.confidence).toBeLessThan(0.5);
    expect(result.requiresManualReview).toBe(true);
  });

  it('normalises frequency abbreviations', () => {
    const json = JSON.stringify({
      medications: [{ name: 'Ibuprofen', dosage: '400mg', frequency: 'three times daily', duration: null }],
      confidence: 0.85,
      rawText: 'Ibuprofen 400mg three times daily',
    });
    const result = parseOcrOutput(json, 'tesseract');
    expect(result.medications[0].frequency).toBe('TDS');
  });

  it('clamps confidence to 0-1 range', () => {
    const json = JSON.stringify({ medications: [], confidence: 1.5, rawText: 'x' });
    expect(parseOcrOutput(json, 'test').confidence).toBeLessThanOrEqual(1);
    const json2 = JSON.stringify({ medications: [], confidence: -0.2, rawText: 'x' });
    expect(parseOcrOutput(json2, 'test').confidence).toBeGreaterThanOrEqual(0);
  });
});

// ── sectionParser ────────────────────────────────────────────
import { parseSections, detectScript } from '../../agents/handwriting/sectionParser.js';

describe('sectionParser.parseSections', () => {
  it('extracts c/o section', () => {
    const text = 'c/o fever and cough since 3 days\nh/o no significant history\nDx: URTI\nRx: Paracetamol 500mg TDS';
    const sections = parseSections(text);
    expect(sections.chiefComplaint).toContain('fever');
    expect(sections.diagnosis).toContain('URTI');
  });

  it('handles "On examination" pattern', () => {
    const text = 'O/E: PR 88/min, BP 130/85\nDx: Hypertension';
    const sections = parseSections(text);
    expect(sections.examination).toContain('88');
  });

  it('returns empty object for empty input', () => {
    expect(parseSections('')).toEqual({});
    expect(parseSections(null)).toEqual({});
  });
});

describe('sectionParser.detectScript', () => {
  it('detects English', () => {
    expect(detectScript('Hello this is English text')).toBe('en');
  });

  it('detects Devanagari (Hindi)', () => {
    expect(detectScript('यह हिंदी में लिखा गया है')).toBe('hi');
  });
});

// ── diarizationParser ────────────────────────────────────────
import { parseSpeakerTurns, extractPatientCues } from '../../agents/transcription/diarizationParser.js';

describe('diarizationParser.parseSpeakerTurns', () => {
  it('splits doctor and patient lines by label', () => {
    const transcript = 'Doctor: What brings you here today?\nPatient: I have chest pain since yesterday.\nDoctor: How severe is the pain?';
    const result = parseSpeakerTurns(transcript);
    expect(result.doctorLines).toHaveLength(2);
    expect(result.patientLines).toHaveLength(1);
    expect(result.patientLines[0]).toContain('chest pain');
  });

  it('identifies questions as doctor speech', () => {
    const transcript = 'How long have you had this pain?\nSince last night.';
    const result = parseSpeakerTurns(transcript);
    expect(result.doctorLines.length).toBeGreaterThanOrEqual(1);
  });

  it('handles empty transcript', () => {
    const result = parseSpeakerTurns('');
    expect(result.doctorLines).toEqual([]);
    expect(result.patientLines).toEqual([]);
  });
});

describe('extractPatientCues', () => {
  it('extracts chief complaint with pain keyword', () => {
    const lines = ['I have pain in my chest', 'It started yesterday'];
    const cues  = extractPatientCues(lines);
    expect(cues.chiefComplaint).toContain('pain');
  });

  it('extracts duration', () => {
    const lines = ['I have had this fever for 3 days'];
    const cues  = extractPatientCues(lines);
    expect(cues.duration).toBeTruthy();
  });
});

// ── flagExtractor ─────────────────────────────────────────────
import { extractFlags } from '../../agents/summary/flagExtractor.js';

const makeVersion = (n, data) => ({
  id:             `v${n}`,
  version_number: n,
  visit_type:     'follow_up',
  data,
  created_at:     new Date(Date.now() - (10 - n) * 30 * 86400000).toISOString(),
});

describe('flagExtractor.extractFlags', () => {
  it('returns empty array for empty versions', () => {
    expect(extractFlags([])).toEqual([]);
  });

  it('detects hypertensive crisis flag', () => {
    const versions = [makeVersion(1, {
      diagnosis: 'Hypertension',
      symptoms: [],
      medications: [],
      vitals: { bloodPressure: '185/110', heartRate: 90 },
    })];
    const flags = extractFlags(versions);
    const crisis = flags.find((f) => f.type === 'abnormal_vital' && f.description.includes('crisis'));
    expect(crisis).toBeDefined();
    expect(crisis.severity).toBe('high');
  });

  it('detects drug interaction (warfarin + aspirin)', () => {
    const versions = [makeVersion(1, {
      diagnosis: 'AF',
      symptoms: [],
      medications: [
        { name: 'Warfarin', dosage: '5mg', frequency: 'OD' },
        { name: 'Aspirin',  dosage: '75mg', frequency: 'OD' },
      ],
      vitals: {},
    })];
    const flags = extractFlags(versions);
    const interaction = flags.find((f) => f.type === 'drug_interaction');
    expect(interaction).toBeDefined();
    expect(interaction.severity).toBe('high');
  });

  it('detects rising BP trend over 3 visits', () => {
    const versions = [
      makeVersion(1, { vitals: { bloodPressure: '130/85' }, medications: [], symptoms: [] }),
      makeVersion(2, { vitals: { bloodPressure: '145/90' }, medications: [], symptoms: [] }),
      makeVersion(3, { vitals: { bloodPressure: '160/95' }, medications: [], symptoms: [] }),
    ];
    const flags = extractFlags(versions);
    const trend = flags.find((f) => f.type === 'worsening_trend');
    expect(trend).toBeDefined();
    expect(trend.description).toContain('rising');
  });

  it('detects missed follow-up', () => {
    const pastDate = new Date(Date.now() - 90 * 86400000).toISOString().split('T')[0];
    const versions = [
      makeVersion(1, { vitals: {}, medications: [], symptoms: [], followUpDate: pastDate }),
      makeVersion(2, { vitals: {}, medications: [], symptoms: [] }),
    ];
    const flags = extractFlags(versions);
    const missed = flags.find((f) => f.type === 'missed_followup');
    expect(missed).toBeDefined();
  });
});

// ── chunkStrategy ────────────────────────────────────────────
import { needsChunking, chunkVersions, estimateSummaryCost } from '../../agents/summary/chunkStrategy.js';

const makeVersionArray = (n) =>
  Array.from({ length: n }, (_, i) => makeVersion(i + 1, { vitals: {}, medications: [], symptoms: [] }));

describe('chunkStrategy', () => {
  it('needsChunking returns false for small histories', () => {
    expect(needsChunking(makeVersionArray(5))).toBe(false);
  });

  it('needsChunking returns true for large histories', () => {
    expect(needsChunking(makeVersionArray(30))).toBe(true);
  });

  it('chunkVersions produces correct number of chunks for fixed strategy', async () => {
    const versions = makeVersionArray(40);
    const chunks   = await chunkVersions(versions, 'fixed');
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.flat()).toHaveLength(40);
  });

  it('estimateSummaryCost returns 0 for ollama', () => {
    expect(estimateSummaryCost(makeVersionArray(10), 'ollama-llama3')).toBe(0);
  });

  it('estimateSummaryCost returns non-zero for claude-sonnet', () => {
    expect(estimateSummaryCost(makeVersionArray(10), 'claude-sonnet')).toBeGreaterThan(0);
  });
});

// ── modelRouter ───────────────────────────────────────────────
import { AGENT_TIERS, runWithEscalation, estimateCost } from '../../agents/shared/modelRouter.js';

describe('modelRouter', () => {
  it('defines tiers for all 4 agent types', () => {
    expect(AGENT_TIERS.ocr).toBeDefined();
    expect(AGENT_TIERS.handwriting).toBeDefined();
    expect(AGENT_TIERS.transcription).toBeDefined();
    expect(AGENT_TIERS.summary).toBeDefined();
  });

  it('first tier for all agents has zero cost (free local model)', () => {
    for (const tiers of Object.values(AGENT_TIERS)) {
      expect(tiers[0].costPer1kTokens ?? tiers[0].costPerMinute ?? 0).toBe(0);
    }
  });

  it('runWithEscalation returns first tier result when confidence is high', async () => {
    const runner = jest.fn().mockResolvedValue({ confidence: 0.95, source: 'tesseract' });
    const { result, tier, escalations } = await runWithEscalation(
      'ocr', runner, (r) => r.confidence
    );
    expect(result.confidence).toBe(0.95);
    expect(tier.id).toBe('tesseract');
    expect(escalations).toBe(0);
    expect(runner).toHaveBeenCalledTimes(1);
  });

  it('runWithEscalation escalates when confidence is below threshold', async () => {
    const runner = jest.fn()
      .mockResolvedValueOnce({ confidence: 0.5, source: 'tesseract' }) // tier 0 fails threshold
      .mockResolvedValueOnce({ confidence: 0.85, source: 'gemini-flash' }); // tier 1 passes
    const { result, tier, escalations } = await runWithEscalation(
      'ocr', runner, (r) => r.confidence
    );
    expect(tier.id).toBe('gemini-flash');
    expect(escalations).toBe(1);
  });

  it('estimateCost returns 0 for local models', () => {
    expect(estimateCost('tesseract', 1000)).toBe(0);
    expect(estimateCost('ollama-llama3', 5000)).toBe(0);
    expect(estimateCost('whisper-local', 0, 5)).toBe(0);
  });

  it('estimateCost returns correct value for API models', () => {
    const cost = estimateCost('gemini-flash', 10000, 0);
    expect(cost).toBeCloseTo(0.00075, 5);
  });
});
