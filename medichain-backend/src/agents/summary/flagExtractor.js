/**
 * Clinical flag extractor.
 *
 * Runs deterministic rule-based checks on version data BEFORE calling
 * the LLM, so the model's attention is guided to known issues.
 * Also validates/enriches flags returned by the LLM.
 */

// ── Known dangerous drug combinations (simplified subset) ────
const DRUG_INTERACTIONS = [
  { drugs: ['warfarin',  'aspirin'],      severity: 'high',   description: 'Warfarin + Aspirin: significantly increased bleeding risk' },
  { drugs: ['metformin', 'contrast'],     severity: 'high',   description: 'Metformin + contrast media: risk of lactic acidosis' },
  { drugs: ['lisinopril','potassium'],    severity: 'medium', description: 'ACE inhibitor + potassium supplement: hyperkalaemia risk' },
  { drugs: ['ssri',      'tramadol'],     severity: 'high',   description: 'SSRI + Tramadol: serotonin syndrome risk' },
  { drugs: ['amiodarone','simvastatin'],  severity: 'medium', description: 'Amiodarone + Simvastatin: myopathy risk' },
  { drugs: ['ciprofloxacin','antacid'],   severity: 'low',    description: 'Fluoroquinolone + antacid: reduced drug absorption' },
];

/**
 * Extract deterministic flags from version history.
 *
 * @param {Array} versions  - All versions, sorted ascending
 * @returns {Array} flags array matching summary schema
 */
export function extractFlags(versions) {
  const flags = [];

  if (!versions.length) return flags;

  const latest   = versions[versions.length - 1];
  const allMeds  = getAllMedications(versions);
  const latestMeds = (latest.data?.medications ?? []).map((m) => m.name?.toLowerCase());

  // 1. Drug interaction check
  for (const interaction of DRUG_INTERACTIONS) {
    const present = interaction.drugs.filter((d) =>
      latestMeds.some((m) => m?.includes(d))
    );
    if (present.length === interaction.drugs.length) {
      flags.push({
        type:        'drug_interaction',
        description: interaction.description,
        severity:    interaction.severity,
        version:     latest.version_number,
      });
    }
  }

  // 2. Missed follow-up detection
  const followUpFlag = checkMissedFollowUp(versions);
  if (followUpFlag) flags.push(followUpFlag);

  // 3. Worsening vitals trend
  const bpFlag  = checkVitalsTrend(versions, 'bloodPressure');
  const hrFlag  = checkVitalsTrend(versions, 'heartRate');
  if (bpFlag) flags.push(bpFlag);
  if (hrFlag) flags.push(hrFlag);

  // 4. Abnormal latest vitals
  const vitalsFlags = checkAbnormalVitals(latest);
  flags.push(...vitalsFlags);

  // 5. Missing critical follow-up tests
  const testFlags = checkOverdueTests(versions);
  flags.push(...testFlags);

  return flags;
}

function getAllMedications(versions) {
  const meds = new Set();
  versions.forEach((v) => {
    (v.data?.medications ?? []).forEach((m) => {
      if (m.name) meds.add(m.name.toLowerCase());
    });
  });
  return meds;
}

function checkMissedFollowUp(versions) {
  if (versions.length < 2) return null;

  const secondLast = versions[versions.length - 2];
  const followUp   = secondLast.data?.followUpDate;
  if (!followUp) return null;

  const followUpDate = new Date(followUp);
  const lastVisit    = new Date(versions[versions.length - 1].created_at);
  const daysDiff     = (lastVisit - followUpDate) / (1000 * 60 * 60 * 24);

  if (daysDiff > 30) {
    return {
      type:        'missed_followup',
      description: `Follow-up was due on ${followUpDate.toLocaleDateString('en-IN')} but next visit was ${Math.round(daysDiff)} days late`,
      severity:    daysDiff > 90 ? 'high' : 'medium',
      version:     secondLast.version_number,
    };
  }
  return null;
}

function checkVitalsTrend(versions, vitalKey) {
  const values = versions
    .map((v) => parseFloat(
      vitalKey === 'bloodPressure'
        ? (v.data?.vitals?.bloodPressure ?? '').split('/')[0]
        : v.data?.vitals?.[vitalKey]
    ))
    .filter((n) => !isNaN(n));

  if (values.length < 3) return null;

  const last3 = values.slice(-3);
  const allIncreasing = last3[0] < last3[1] && last3[1] < last3[2];
  const allDecreasing = last3[0] > last3[1] && last3[1] > last3[2];

  const label     = { bloodPressure: 'Blood pressure (systolic)', heartRate: 'Heart rate' }[vitalKey] ?? vitalKey;
  const threshold = { bloodPressure: 10, heartRate: 15 }[vitalKey] ?? 10;
  const delta     = Math.abs(last3[2] - last3[0]);

  if ((allIncreasing || allDecreasing) && delta >= threshold) {
    const direction = allIncreasing ? 'rising' : 'falling';
    return {
      type:        'worsening_trend',
      description: `${label} ${direction} over last 3 visits: ${last3.join(' → ')}`,
      severity:    delta >= threshold * 2 ? 'high' : 'medium',
      version:     versions[versions.length - 1].version_number,
    };
  }
  return null;
}

function checkAbnormalVitals(version) {
  const flags  = [];
  const vitals = version.data?.vitals ?? {};

  const sys = parseInt((vitals.bloodPressure ?? '').split('/')[0]);
  if (sys >= 180) flags.push({ type: 'abnormal_vital', description: `Hypertensive crisis: BP ${vitals.bloodPressure}`, severity: 'high', version: version.version_number });
  else if (sys >= 160) flags.push({ type: 'abnormal_vital', description: `Stage 2 hypertension: BP ${vitals.bloodPressure}`, severity: 'medium', version: version.version_number });

  if (vitals.heartRate > 100) flags.push({ type: 'abnormal_vital', description: `Tachycardia: HR ${vitals.heartRate} bpm`, severity: 'medium', version: version.version_number });
  if (vitals.heartRate < 50)  flags.push({ type: 'abnormal_vital', description: `Bradycardia: HR ${vitals.heartRate} bpm`, severity: 'medium', version: version.version_number });
  if (vitals.oxygenSat < 92)  flags.push({ type: 'abnormal_vital', description: `Low SpO2: ${vitals.oxygenSat}%`, severity: 'high', version: version.version_number });

  return flags;
}

function checkOverdueTests(versions) {
  const flags  = [];
  const notes  = versions.map((v) => (v.data?.notes ?? '').toLowerCase()).join(' ');
  const now    = Date.now();
  const latest = versions[versions.length - 1];

  // Flag if HbA1c mentioned but no recent test in notes within 6 months
  if (notes.includes('hba1c') || notes.includes('diabetes')) {
    const lastHba1c = versions.findLast((v) =>
      /hba1c|blood sugar|sugar level/i.test(v.data?.notes ?? '')
    );
    if (!lastHba1c || (now - new Date(lastHba1c.created_at)) > 180 * 86400000) {
      flags.push({
        type:        'overdue_test',
        description: 'HbA1c test may be overdue (recommended every 3-6 months for diabetes)',
        severity:    'medium',
        version:     latest.version_number,
      });
    }
  }

  return flags;
}
