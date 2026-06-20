import { query, transaction } from '../../db/pool.js';
import { ApiError }           from '../../utils/apiResponse.js';

async function notify(userId, payload) {
  const { notifyUser } = await import('../notifications/notifications.service.js');
  return notifyUser(userId, payload);
}

// ── Book appointment ──────────────────────────────────────────────────────────
export async function bookAppointment(patientId, { doctorId, scheduledAt, durationMins, appointmentType, reason }) {
  // Verify doctor is active and verified
  const { rows: dpRows } = await query(
    `SELECT user_id FROM doctor_profiles
     WHERE  user_id = $1 AND license_verified = TRUE`,
    [doctorId]
  );
  if (!dpRows.length) throw new ApiError(400, 'Doctor is not available for booking');

  // Clash detection — 30-minute buffer around requested slot
  const { rows: clashRows } = await query(
    `SELECT id FROM appointments
     WHERE  doctor_id  = $1
       AND  status     IN ('pending','confirmed')
       AND  scheduled_at BETWEEN $2::timestamptz - INTERVAL '30 min'
                              AND $2::timestamptz + INTERVAL '30 min'`,
    [doctorId, scheduledAt]
  );
  if (clashRows.length) throw new ApiError(409, 'Doctor has a conflicting appointment at this time');

  return transaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO appointments
         (patient_id, doctor_id, scheduled_at, duration_mins, appointment_type, reason)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, status, scheduled_at, appointment_type`,
      [patientId, doctorId, scheduledAt, durationMins, appointmentType, reason]
    );
    const appt = rows[0];

    await notify(doctorId, {
      type:    'appointment_booked',
      title:   'New appointment request',
      body:    `New appointment scheduled for ${new Date(scheduledAt).toLocaleDateString()}.`,
      payload: { appointmentId: appt.id, patientId },
    });

    return appt;
  });
}

// ── Get single appointment ────────────────────────────────────────────────────
export async function getAppointment(userId, appointmentId) {
  const { rows } = await query(
    `SELECT a.id, a.patient_id, a.doctor_id, a.scheduled_at,
            a.duration_mins, a.status, a.appointment_type,
            a.reason, a.confirmed_at, a.cancelled_at,
            a.cancellation_reason, a.created_at,
            dp.specialization, dp.consultation_fee
     FROM   appointments a
     JOIN   doctor_profiles dp ON dp.user_id = a.doctor_id
     WHERE  a.id = $1
       AND  (a.patient_id = $2 OR a.doctor_id = $2)`,
    [appointmentId, userId]
  );
  if (!rows.length) throw new ApiError(404, 'Appointment not found');
  return rows[0];
}

// ── Update status (state machine) ─────────────────────────────────────────────
export async function updateStatus(userId, userRole, appointmentId, { status, cancellationReason }) {
  const { rows } = await query(
    'SELECT * FROM appointments WHERE id = $1', [appointmentId]
  );
  if (!rows.length) throw new ApiError(404, 'Appointment not found');
  const appt = rows[0];

  // Ownership
  if (userRole === 'patient' && appt.patient_id !== userId) throw new ApiError(403, 'Forbidden');
  if (userRole === 'doctor'  && appt.doctor_id  !== userId) throw new ApiError(403, 'Forbidden');

  // State machine — which transitions are allowed per role
  const transitions = {
    patient: { pending: ['cancelled'],                       confirmed: ['cancelled'] },
    doctor:  { pending: ['confirmed','cancelled'], confirmed: ['completed','no_show','cancelled'] },
  };

  const allowed = transitions[userRole]?.[appt.status] ?? [];
  if (!allowed.includes(status)) {
    throw new ApiError(400, `Cannot transition from "${appt.status}" to "${status}" as ${userRole}`);
  }

  const now = new Date().toISOString();
  const { rows: updated } = await query(
    `UPDATE appointments
     SET    status              = $1::appt_status,
            updated_at          = NOW(),
            confirmed_at        = CASE WHEN $1 = 'confirmed' THEN $3 ELSE confirmed_at END,
            cancelled_at        = CASE WHEN $1 = 'cancelled' THEN $3 ELSE cancelled_at END,
            cancelled_by        = CASE WHEN $1 = 'cancelled' THEN $4 ELSE cancelled_by END,
            cancellation_reason = CASE WHEN $1 = 'cancelled' THEN $5 ELSE cancellation_reason END
     WHERE  id = $2
     RETURNING *`,
    [status, appointmentId, now, userId, cancellationReason ?? null],
    { write: true }
  );

  const notifyId = userId === appt.patient_id ? appt.doctor_id : appt.patient_id;
  await notify(notifyId, {
    type:    'appointment_confirmed',
    title:   `Appointment ${status}`,
    body:    `Your appointment has been ${status}.`,
    payload: { appointmentId },
  });

  // If confirmed → auto-request access grant for doctor
  if (status === 'confirmed') {
    const { requestAccess } = await import('../access/access.service.js');
    try {
      await requestAccess(appt.doctor_id, {
        patientId:     appt.patient_id,
        reason:        'Appointment confirmed — requesting record access',
        appointmentId: appt.id,
      });
    } catch (grantErr) {
      // Grant request failing must never break appointment confirmation
    }
  }

  return updated[0];
}

// ── List appointments ─────────────────────────────────────────────────────────
export async function listAppointments(userId, userRole, { status, from, to, page }) {
  const col = userRole === 'doctor' ? 'a.doctor_id' : 'a.patient_id';

  const { rows } = await query(
    `SELECT a.id, a.status, a.scheduled_at, a.duration_mins,
            a.appointment_type, a.reason, a.created_at,
            dp.specialization, dp.consultation_fee
     FROM   appointments a
     JOIN   doctor_profiles dp ON dp.user_id = a.doctor_id
     WHERE  ${col}              = $1
       AND  ($2::text      IS NULL OR a.status      = $2::appt_status)
       AND  ($3::timestamptz IS NULL OR a.scheduled_at >= $3)
       AND  ($4::timestamptz IS NULL OR a.scheduled_at <= $4)
     ORDER  BY a.scheduled_at DESC
     LIMIT  20 OFFSET (($5::int - 1) * 20)`,
    [userId, status ?? null, from ?? null, to ?? null, page]
  );
  return rows;
}

// ── Cancel appointment ────────────────────────────────────────────────────────
export async function cancelAppointment(patientId, appointmentId) {
  return updateStatus(patientId, 'patient', appointmentId, {
    status: 'cancelled',
    cancellationReason: 'Cancelled by patient',
  });
}
