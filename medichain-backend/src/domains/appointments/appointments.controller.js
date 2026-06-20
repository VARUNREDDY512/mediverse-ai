// ═══════════════════════════════════════════════════════════════
// appointments.controller.js
// ═══════════════════════════════════════════════════════════════
import * as apptService from './appointments.service.js';
import { success }      from '../../utils/apiResponse.js';

export async function book(req, res, next) {
  try {
    const appt = await apptService.bookAppointment(req.user.id, req.body);
    success(res, appt, 201);
  } catch (err) { next(err); }
}

export async function getOne(req, res, next) {
  try {
    const appt = await apptService.getAppointment(req.user.id, req.params.id);
    success(res, appt);
  } catch (err) { next(err); }
}

export async function list(req, res, next) {
  try {
    const { status, from, to, page = 1 } = req.query;
    const appts = await apptService.listAppointments(
      req.user.id, req.user.role, { status, from, to, page: parseInt(page) }
    );
    success(res, appts);
  } catch (err) { next(err); }
}

export async function updateStatus(req, res, next) {
  try {
    const appt = await apptService.updateStatus(
      req.user.id, req.user.role, req.params.id, req.body
    );
    success(res, appt);
  } catch (err) { next(err); }
}

export async function cancel(req, res, next) {
  try {
    const appt = await apptService.cancelAppointment(req.user.id, req.params.id);
    success(res, appt);
  } catch (err) { next(err); }
}
